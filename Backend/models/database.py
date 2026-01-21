import pandas as pd
from sqlalchemy import create_engine, text, inspect
from sqlalchemy.pool import QueuePool
from flask import current_app
from werkzeug.security import generate_password_hash, check_password_hash
import logging
from datetime import datetime

logger = logging.getLogger(__name__)


class DatabaseManager:
    """Handles database connections and queries for AWS RDS with normalized lopera schema"""
    
    def __init__(self, app=None):
        self.engine = None
        if app:
            self.init_app(app)
    
    def init_app(self, app):
        """Initialize database connection with Flask app"""
        try:
            self.engine = create_engine(
                app.config['SQLALCHEMY_DATABASE_URI'],
                poolclass=QueuePool,
                **app.config['SQLALCHEMY_ENGINE_OPTIONS']
            )
            logger.info("Database connection established successfully")
            
            # Create users table if it doesn't exist
            self.create_users_table()
            
            # Create indexes on initialization for better performance
            self.create_indexes()
        except Exception as e:
            logger.error(f"Failed to connect to database: {str(e)}")
            raise
    
    def get_connection(self):
        """Get a database connection from the pool"""
        return self.engine.connect()
    
    def execute_query(self, query, params=None):
        """Execute a query and return results as DataFrame"""
        try:
            with self.get_connection() as conn:
                if params:
                    result = pd.read_sql_query(text(query), conn, params=params)
                else:
                    result = pd.read_sql_query(text(query), conn)
            return result
        except Exception as e:
            logger.error(f"Query execution failed: {str(e)}")
            raise
    
    def execute_non_query(self, query, params=None):
        """Execute a non-SELECT query (INSERT, UPDATE, DELETE, CREATE)"""
        try:
            with self.get_connection() as conn:
                trans = conn.begin()
                try:
                    if params:
                        conn.execute(text(query), params)
                    else:
                        conn.execute(text(query))
                    trans.commit()
                    return True
                except Exception as e:
                    trans.rollback()
                    raise e
        except Exception as e:
            logger.error(f"Non-query execution failed: {str(e)}")
            return False
    
    def create_users_table(self):
        """Create users table if it doesn't exist"""
        try:
            create_table_query = """
                CREATE TABLE IF NOT EXISTS users (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    username VARCHAR(50) UNIQUE NOT NULL,
                    email VARCHAR(100) UNIQUE NOT NULL,
                    password_hash VARCHAR(255) NOT NULL,
                    role VARCHAR(20) DEFAULT 'user',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            """
            self.execute_non_query(create_table_query)
            logger.info("Users table verified/created successfully")
            return True
        except Exception as e:
            logger.error(f"Failed to create users table: {str(e)}")
            return False
    
    def create_user(self, username, email, password, role='user'):
        """Create a new user with hashed password"""
        try:
            password_hash = generate_password_hash(password, method='pbkdf2:sha256', salt_length=16)
            
            query = """
                INSERT INTO users (username, email, password_hash, role, created_at)
                VALUES (:username, :email, :password_hash, :role, NOW())
            """
            params = {
                'username': username,
                'email': email,
                'password_hash': password_hash,
                'role': role
            }
            
            result = self.execute_non_query(query, params)
            if result:
                logger.info(f"User created successfully: {username}")
            return result
        except Exception as e:
            logger.error(f"Failed to create user: {str(e)}")
            return False
    
    def get_user_by_username(self, username):
        """Get user by username"""
        try:
            query = "SELECT * FROM users WHERE username = :username"
            result = self.execute_query(query, {'username': username})
            if not result.empty:
                return result.iloc[0].to_dict()
            return None
        except Exception as e:
            logger.error(f"Failed to get user: {str(e)}")
            return None
    
    def get_user_by_email(self, email):
        """Get user by email"""
        try:
            query = "SELECT * FROM users WHERE email = :email"
            result = self.execute_query(query, {'email': email})
            if not result.empty:
                return result.iloc[0].to_dict()
            return None
        except Exception as e:
            logger.error(f"Failed to get user by email: {str(e)}")
            return None
    
    def verify_password(self, username, password):
        """Verify password for a user"""
        try:
            user = self.get_user_by_username(username)
            if not user:
                logger.warning(f"User not found: {username}")
                return False
            
            stored_hash = user['password_hash']
            is_valid = check_password_hash(stored_hash, password)
            
            if is_valid:
                logger.info(f"Password verified for user: {username}")
            else:
                logger.warning(f"Invalid password attempt for user: {username}")
            
            return is_valid
        except Exception as e:
            logger.error(f"Error verifying password: {str(e)}")
            return False
    
    def user_exists(self, username, email=None):
        """Check if user exists by username or email"""
        try:
            if self.get_user_by_username(username):
                return True
            if email and self.get_user_by_email(email):
                return True
            return False
        except Exception as e:
            logger.error(f"Error checking user existence: {str(e)}")
            return False
    
    def update_user_role(self, username, new_role):
        """Update user role"""
        try:
            query = "UPDATE users SET role = :role, updated_at = NOW() WHERE username = :username"
            return self.execute_non_query(query, {'role': new_role, 'username': username})
        except Exception as e:
            logger.error(f"Failed to update user role: {str(e)}")
            return False
    
    def delete_user(self, username):
        """Delete a user"""
        try:
            query = "DELETE FROM users WHERE username = :username"
            return self.execute_non_query(query, {'username': username})
        except Exception as e:
            logger.error(f"Failed to delete user: {str(e)}")
            return False
    
    def get_all_users(self):
        """Get all users (excluding password hashes)"""
        try:
            query = """
                SELECT id, username, email, role, created_at, updated_at 
                FROM users 
                ORDER BY created_at DESC
            """
            result = self.execute_query(query)
            return result.to_dict('records') if not result.empty else []
        except Exception as e:
            logger.error(f"Failed to get all users: {str(e)}")
            return []
    
    def build_filter_query(self, base_query, filters):
        """Build SQL WHERE clause from filters for normalized tables"""
        conditions = []
        params = {}
        
        if filters.get('concepts') and len(filters['concepts']) > 0:
            placeholders = ','.join([f':concept_{i}' for i in range(len(filters['concepts']))])
            conditions.append(f"s.concept IN ({placeholders})")
            for i, concept in enumerate(filters['concepts']):
                params[f'concept_{i}'] = concept
        
        if filters.get('shops') and len(filters['shops']) > 0:
            shop_conditions = []
            for i, shop in enumerate(filters['shops']):
                shop_conditions.append(f"(s.store_name = :shop_exact_{i} OR s.store_name = :shop_prefixed_{i})")
                params[f'shop_exact_{i}'] = str(shop)
                params[f'shop_prefixed_{i}'] = f"Shop {shop}"
            conditions.append(f"({' OR '.join(shop_conditions)})")
        
        if filters.get('categories') and len(filters['categories']) > 0:
            placeholders = ','.join([f':cat_{i}' for i in range(len(filters['categories']))])
            conditions.append(f"cat.category_name IN ({placeholders})")
            for i, cat in enumerate(filters['categories']):
                params[f'cat_{i}'] = cat
        
        if filters.get('start_date'):
            conditions.append("t.transaction_date >= :start_date")
            params['start_date'] = filters['start_date']
        
        if filters.get('end_date'):
            conditions.append("t.transaction_date <= :end_date")
            params['end_date'] = filters['end_date']
        
        if conditions:
            where_clause = " WHERE " + " AND ".join(conditions)
            query = base_query + where_clause
        else:
            query = base_query
        
        return query, params
    
    # NEW: Dynamic filter options for cascading
    def get_unique_shops_by_concepts(self, concepts=None):
        """Get unique shop identifiers filtered by concepts"""
        try:
            base_query = """
                SELECT DISTINCT 
                    CASE 
                        WHEN store_name LIKE 'Shop %' THEN TRIM(SUBSTRING(store_name FROM 6))
                        ELSE store_name 
                    END as shop_identifier
                FROM stores
            """
            filters = {'concepts': concepts} if concepts else {}
            query, params = self.build_filter_query(base_query, filters)
            query += " ORDER BY shop_identifier"
            
            df = self.execute_query(query, params)
            return df['shop_identifier'].dropna().unique().tolist() if not df.empty else []
        except Exception as e:
            logger.error(f"Failed to get unique shops: {str(e)}")
            return []
    
    def get_unique_categories_by_filters(self, concepts=None, shops=None):
        """Get unique categories filtered by concepts and shops"""
        try:
            base_query = """
                SELECT DISTINCT cat.category_name
                FROM categories cat
                INNER JOIN products p ON cat.category_id = p.category_id
                INNER JOIN transactions t ON p.product_id = t.product_id
                INNER JOIN stores s ON t.store_id = s.store_id
            """
            filters = {}
            if concepts: filters['concepts'] = concepts
            if shops: filters['shops'] = shops
            query, params = self.build_filter_query(base_query, filters)
            query += " ORDER BY cat.category_name"
            
            df = self.execute_query(query, params)
            return df['category_name'].dropna().unique().tolist() if not df.empty else []
        except Exception as e:
            logger.error(f"Failed to get unique categories: {str(e)}")
            return []
    
    def get_unique_products_by_filters(self, concepts=None, shops=None, categories=None):
        """Get unique products filtered by concepts, shops, and categories"""
        try:
            base_query = """
                SELECT DISTINCT p.product_name
                FROM products p
                INNER JOIN transactions t ON p.product_id = t.product_id
                INNER JOIN stores s ON t.store_id = s.store_id
            """
            filters = {}
            if concepts: filters['concepts'] = concepts
            if shops: filters['shops'] = shops
            if categories: filters['categories'] = categories
            query, params = self.build_filter_query(base_query, filters)
            query += " ORDER BY p.product_name"
            
            df = self.execute_query(query, params)
            return df['product_name'].dropna().unique().tolist() if not df.empty else []
        except Exception as e:
            logger.error(f"Failed to get unique products: {str(e)}")
            return []
    
    def column_exists(self, table_name, column_name):
        """Check if a column exists in a table"""
        try:
            inspector = inspect(self.engine)
            if table_name not in inspector.get_table_names():
                return False
            columns = [col['name'] for col in inspector.get_columns(table_name)]
            return column_name in columns
        except Exception as e:
            logger.warning(f"Error checking column {column_name} in {table_name}: {str(e)}")
            return False
    
    def table_exists(self, table_name):
        """Check if a table exists"""
        try:
            inspector = inspect(self.engine)
            return table_name in inspector.get_table_names()
        except Exception as e:
            logger.warning(f"Error checking table {table_name}: {str(e)}")
            return False
    
    def create_indexes(self):
        """Create indexes on frequently queried columns - UPDATED for cascading"""
        try:
            def index_exists(table_name, index_name):
                try:
                    query = """
                        SELECT COUNT(*) as count 
                        FROM information_schema.statistics 
                        WHERE table_schema = DATABASE() 
                        AND table_name = :table_name 
                        AND index_name = :index_name
                    """
                    result = self.execute_query(query, {'table_name': table_name, 'index_name': index_name})
                    return result.iloc[0]['count'] > 0 if not result.empty else False
                except:
                    return False
            
            if self.table_exists('users'):
                users_indexes = [
                    ("idx_users_username", "CREATE INDEX idx_users_username ON users(username)"),
                    ("idx_users_email", "CREATE INDEX idx_users_email ON users(email)"),
                    ("idx_users_role", "CREATE INDEX idx_users_role ON users(role)"),
                ]
                for index_name, index_query in users_indexes:
                    try:
                        if not index_exists('users', index_name):
                            self.execute_non_query(index_query)
                            logger.info(f"Index created: {index_name}")
                    except Exception as e:
                        logger.debug(f"Index creation skipped for {index_name}: {str(e)}")
            
            if self.table_exists('transactions'):
                transactions_indexes = [
                    ("idx_transactions_date", "CREATE INDEX idx_transactions_date ON transactions(transaction_date)"),
                    ("idx_transactions_store_id", "CREATE INDEX idx_transactions_store_id ON transactions(store_id)"),
                    ("idx_transactions_product_id", "CREATE INDEX idx_transactions_product_id ON transactions(product_id)"),
                    # NEW for cascading
                    ("idx_transactions_date_range", "CREATE INDEX idx_transactions_date_range ON transactions(transaction_date)"),
                ]
                for index_name, index_query in transactions_indexes:
                    try:
                        if not index_exists('transactions', index_name):
                            self.execute_non_query(index_query)
                            logger.info(f"Index created: {index_name}")
                    except Exception as e:
                        logger.debug(f"Index creation skipped for {index_name}: {str(e)}")
            
            if self.table_exists('stores'):
                stores_indexes = [
                    ("idx_stores_name", "CREATE INDEX idx_stores_name ON stores(store_name)"),
                    ("idx_stores_concept", "CREATE INDEX idx_stores_concept ON stores(concept)"),
                    # NEW for cascading
                    ("idx_stores_concept_name", "CREATE INDEX idx_stores_concept_name ON stores(concept, store_name)"),
                ]
                for index_name, index_query in stores_indexes:
                    try:
                        if not index_exists('stores', index_name):
                            self.execute_non_query(index_query)
                            logger.info(f"Index created: {index_name}")
                    except Exception as e:
                        logger.debug(f"Index creation skipped for {index_name}: {str(e)}")
            
            if self.table_exists('categories'):
                categories_indexes = [
                    ("idx_categories_name", "CREATE INDEX idx_categories_name ON categories(category_name)"),
                    # NEW for cascading
                    ("idx_categories_name_prod", "CREATE INDEX idx_categories_name_prod ON categories(category_name) WHERE category_id IN (SELECT category_id FROM products)"),
                ]
                for index_name, index_query in categories_indexes:
                    try:
                        if not index_exists('categories', index_name):
                            self.execute_non_query(index_query)
                            logger.info(f"Index created: {index_name}")
                    except Exception as e:
                        logger.debug(f"Index creation skipped for {index_name}: {str(e)}")
            
            if self.table_exists('products'):
                products_indexes = [
                    ("idx_products_category_id", "CREATE INDEX idx_products_category_id ON products(category_id)"),
                    # NEW for cascading
                    ("idx_products_category_name", "CREATE INDEX idx_products_category_name ON products(category_id, product_name)"),
                ]
                for index_name, index_query in products_indexes:
                    try:
                        if not index_exists('products', index_name):
                            self.execute_non_query(index_query)
                            logger.info(f"Index created: {index_name}")
                    except Exception as e:
                        logger.debug(f"Index creation skipped for {index_name}: {str(e)}")
            
            logger.info("Database indexes setup completed")
            return True
        except Exception as e:
            logger.error(f"Error creating indexes: {str(e)}")
            return False
    
    def get_table_names(self):
        """Get all table names in the database"""
        try:
            inspector = inspect(self.engine)
            return inspector.get_table_names()
        except Exception as e:
            logger.error(f"Failed to get table names: {str(e)}")
            return []
    
    def get_table_columns(self, table_name):
        """Get column information for a specific table"""
        try:
            inspector = inspect(self.engine)
            columns = inspector.get_columns(table_name)
            return [col['name'] for col in columns]
        except Exception as e:
            logger.error(f"Failed to get columns for {table_name}: {str(e)}")
            return []
    
    def load_filtered_analysis_data(self, filters=None, page=1, page_size=10000):
        """Load analysis data with optional filters and pagination"""
        try:
            required_tables = ['transactions', 'stores', 'products', 'categories']
            for table in required_tables:
                if not self.table_exists(table):
                    logger.error(f"{table} table does not exist")
                    return pd.DataFrame()
            
            base_query = """
                SELECT
                    t.transaction_date AS "Full_Date",
                    cat.category_name AS "Item_Category_Code",
                    CASE 
                        WHEN s.store_name LIKE 'Shop %' THEN TRIM(SUBSTRING(s.store_name FROM 6))
                        ELSE s.store_name 
                    END AS "Store_No",
                    t.quantity AS "Quantity",
                    ABS(t.net_amount) AS "Net_Amount",
                    ABS(t.net_amount) AS "Total_Sales",
                    t.hour AS "Hour",
                    t.timeofday AS "TimeofDay",
                    t.season AS "Season",
                    p.product_name AS "Product_Group_Code",
                    t.transaction_no,
                    s.concept AS "Concept"
                FROM transactions t
                INNER JOIN stores s ON t.store_id = s.store_id
                INNER JOIN products p ON t.product_id = p.product_id
                INNER JOIN categories cat ON p.category_id = cat.category_id
            """
            
            if filters:
                query, params = self.build_filter_query(base_query, filters)
            else:
                query = base_query
                params = {}
            
            offset = (page - 1) * page_size
            query += f" ORDER BY t.transaction_date DESC LIMIT :limit OFFSET :offset"
            params['limit'] = page_size
            params['offset'] = offset
            
            df = self.execute_query(query, params)
            
            if not df.empty:
                df['Full_Date'] = pd.to_datetime(df['Full_Date'], errors='coerce')
                df.dropna(subset=['Full_Date'], inplace=True)
                df['Year'] = df['Full_Date'].dt.year
                df['Month_Name'] = df['Full_Date'].dt.strftime('%B')
                df['Weekday'] = df['Full_Date'].dt.day_name()
                df['Quarter'] = df['Full_Date'].dt.quarter
                
                for col in ['Net_Amount', 'Total_Sales']:
                    if col in df.columns:
                        df[col] = df[col].abs()
                
                str_cols = ['Store_No', 'Item_Category_Code', 'Season', 'Product_Group_Code', 'Concept']
                for col in str_cols:
                    if col in df.columns:
                        df[col] = df[col].astype(str)
            
            return df
            
        except Exception as e:
            logger.error(f"Failed to load filtered analysis data: {str(e)}")
            return pd.DataFrame()
    
    def get_filtered_row_count(self, filters=None):
        """Get total row count for filtered query"""
        try:
            base_query = """
                SELECT COUNT(*) as total 
                FROM transactions t
                INNER JOIN stores s ON t.store_id = s.store_id
                INNER JOIN products p ON t.product_id = p.product_id
                INNER JOIN categories cat ON p.category_id = cat.category_id
            """
            
            if filters:
                query, params = self.build_filter_query(base_query, filters)
            else:
                query = base_query
                params = {}
            
            result = self.execute_query(query, params)
            return int(result.iloc[0]['total']) if not result.empty else 0
            
        except Exception as e:
            logger.error(f"Failed to get row count: {str(e)}")
            return 0
    
    def get_filter_options(self):
        """Get unique values for filter dropdowns"""
        try:
            options = {
                'concepts': [],
                'shops': [],
                'categories': [],
                'date_range': {}
            }
            
            if self.table_exists('stores'):
                concepts_query = "SELECT DISTINCT concept FROM stores WHERE concept IS NOT NULL ORDER BY concept"
                concepts_df = self.execute_query(concepts_query)
                options['concepts'] = concepts_df['concept'].tolist() if not concepts_df.empty else []
            
            if self.table_exists('stores'):
                shops_query = """
                    SELECT DISTINCT 
                        CASE 
                            WHEN store_name LIKE 'Shop %' THEN TRIM(SUBSTRING(store_name FROM 6))
                            ELSE store_name 
                        END as shop_identifier
                    FROM stores 
                    WHERE store_name IS NOT NULL 
                    ORDER BY shop_identifier
                """
                shops_df = self.execute_query(shops_query)
                options['shops'] = shops_df['shop_identifier'].tolist() if not shops_df.empty else []
            
            if self.table_exists('categories'):
                categories_query = "SELECT DISTINCT category_name FROM categories WHERE category_name IS NOT NULL ORDER BY category_name"
                categories_df = self.execute_query(categories_query)
                options['categories'] = categories_df['category_name'].tolist() if not categories_df.empty else []
            
            if self.table_exists('transactions'):
                date_query = "SELECT MIN(transaction_date) as min_date, MAX(transaction_date) as max_date FROM transactions"
                dates_df = self.execute_query(date_query)
                
                if not dates_df.empty and dates_df.iloc[0]['min_date'] is not None:
                    min_val = dates_df.iloc[0]['min_date']
                    max_val = dates_df.iloc[0]['max_date']
                    
                    if isinstance(min_val, str):
                        min_date = min_val[:10]
                    else:
                        min_date = min_val.strftime('%Y-%m-%d')
                    
                    if isinstance(max_val, str):
                        max_date = max_val[:10]
                    else:
                        max_date = max_val.strftime('%Y-%m-%d')
                    
                    options['date_range'] = {'min': min_date, 'max': max_date}
            
            return options
            
        except Exception as e:
            logger.error(f"Failed to get filter options: {str(e)}")
            return {'concepts': [], 'shops': [], 'categories': [], 'date_range': {}}
    
    def calculate_kpis(self, filters=None):
        """Calculate KPIs using database aggregation"""
        try:
            base_query = """
                SELECT 
                    SUM(ABS(t.net_amount)) as total_revenue,
                    SUM(t.quantity) as total_quantity,
                    COUNT(DISTINCT cat.category_name) as total_products,
                    COUNT(DISTINCT s.store_name) as total_stores,
                    COUNT(DISTINCT t.transaction_no) as distinct_billed_value,
                    COUNT(DISTINCT t.transaction_date) as total_days,
                    COUNT(DISTINCT DATE_FORMAT(t.transaction_date, '%Y-%m')) as total_months
                FROM transactions t
                INNER JOIN stores s ON t.store_id = s.store_id
                INNER JOIN products p ON t.product_id = p.product_id
                INNER JOIN categories cat ON p.category_id = cat.category_id
            """
            
            if filters:
                query, params = self.build_filter_query(base_query, filters)
            else:
                query = base_query
                params = {}
            
            df = self.execute_query(query, params)
            
            if df.empty:
                return None
            
            row = df.iloc[0]
            total_revenue = float(row['total_revenue']) if row['total_revenue'] else 0
            total_days = int(row['total_days']) if row['total_days'] else 1
            total_months = int(row['total_months']) if row['total_months'] else 1
            distinct_billed_value = int(row['distinct_billed_value']) if row['distinct_billed_value'] else 1
            avg_transaction = total_revenue / distinct_billed_value if distinct_billed_value > 0 else 0
            
            return {
                'total_revenue': total_revenue,
                'total_quantity': int(row['total_quantity']) if row['total_quantity'] else 0,
                'distinct_billed_value': distinct_billed_value,
                'avg_transaction': avg_transaction,
                'total_products': int(row['total_products']) if row['total_products'] else 0,
                'total_stores': int(row['total_stores']) if row['total_stores'] else 0,
                'avg_daily_sales': total_revenue / total_days if total_days > 0 else 0,
                'avg_monthly_sales': total_revenue / total_months if total_months > 0 else 0,
                'total_days': total_days,
                'total_months': total_months
            }
            
        except Exception as e:
            logger.error(f"Failed to calculate KPIs: {str(e)}")
            return None
    
    def get_total_records(self):
        """Get total number of records from all tables"""
        try:
            tables = self.get_table_names()
            select_parts = []
            result_dict = {}
            
            for table in tables:
                if table in ['transactions', 'stores', 'products', 'categories', 'forecast', 'holidays', 'users']:
                    select_parts.append(f"(SELECT COUNT(*) FROM {table}) as {table}_count")
            
            if not select_parts:
                return {'total': 0}
            
            query = "SELECT " + ", ".join(select_parts)
            result = self.execute_query(query)
            
            if not result.empty:
                total = 0
                for table in tables:
                    if table in ['transactions', 'stores', 'products', 'categories', 'forecast', 'holidays', 'users']:
                        count_col = f'{table}_count'
                        if count_col in result.columns:
                            count = int(result.iloc[0][count_col])
                            result_dict[table] = count
                            total += count
                
                result_dict['total'] = total
                return result_dict
            
            return {'total': 0}
        except Exception as e:
            logger.error(f"Failed to get total records: {str(e)}")
            return {'total': 0}


# Initialize database manager
db_manager = DatabaseManager()