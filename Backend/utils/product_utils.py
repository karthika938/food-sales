import logging
import pandas as pd

logger = logging.getLogger(__name__)


def build_product_filter_query(base_query, filters, param_prefix=''):
    """
    Build filtered query matching database.py pattern exactly.
    Returns: (modified_query, params_dict)
    """
    conditions = []
    params = {}
    
    # Permanent filter - always applied
    conditions.append("(p.product_name NOT LIKE 'Raw%' AND p.product_name NOT LIKE 'P%')")
    
    # Determine if we need to add store join
    needs_stores = False
    if filters:
        if filters.get('concepts') and len(filters['concepts']) > 0:
            needs_stores = True
        if filters.get('shops') and len(filters['shops']) > 0:
            needs_stores = True
    
    # Add store join if needed and not already present
    if needs_stores and 'JOIN stores s' not in base_query and 'INNER JOIN stores s' not in base_query:
        # Find the FROM clause and add store join after it
        if 'FROM transactions t' in base_query:
            base_query = base_query.replace(
                'FROM transactions t',
                'FROM transactions t INNER JOIN stores s ON t.store_id = s.store_id'
            )
    
    # Concept filter
    if filters and filters.get('concepts') and len(filters['concepts']) > 0:
        placeholders = ','.join([f':{param_prefix}concept_{i}' for i in range(len(filters['concepts']))])
        conditions.append(f"s.concept IN ({placeholders})")
        for i, concept in enumerate(filters['concepts']):
            params[f'{param_prefix}concept_{i}'] = concept
    
    # Shop filter - matching database.py logic exactly
    if filters and filters.get('shops') and len(filters['shops']) > 0:
        shop_conditions = []
        for i, shop in enumerate(filters['shops']):
            shop_conditions.append(f"(s.store_name = :{param_prefix}shop_exact_{i} OR s.store_name = :{param_prefix}shop_prefixed_{i})")
            params[f'{param_prefix}shop_exact_{i}'] = str(shop)
            params[f'{param_prefix}shop_prefixed_{i}'] = f"Shop {shop}"
        conditions.append(f"({' OR '.join(shop_conditions)})")
    
    # Category filter
    if filters and filters.get('categories') and len(filters['categories']) > 0:
        # Ensure category join exists
        if 'JOIN categories cat' not in base_query and 'categories cat' not in base_query:
            if 'JOIN products p' in base_query:
                base_query = base_query.replace(
                    'JOIN products p ON t.product_id = p.product_id',
                    'JOIN products p ON t.product_id = p.product_id JOIN categories cat ON p.category_id = cat.category_id'
                )
        
        placeholders = ','.join([f':{param_prefix}category_{i}' for i in range(len(filters['categories']))])
        conditions.append(f"cat.category_name IN ({placeholders})")
        for i, category in enumerate(filters['categories']):
            params[f'{param_prefix}category_{i}'] = category
    
    # Product filter
    if filters and filters.get('products') and len(filters['products']) > 0:
        placeholders = ','.join([f':{param_prefix}prod_{i}' for i in range(len(filters['products']))])
        conditions.append(f"p.product_name IN ({placeholders})")
        for i, prod in enumerate(filters['products']):
            params[f'{param_prefix}prod_{i}'] = prod
    
    # Date filters
    if filters and filters.get('start_date'):
        conditions.append(f"t.transaction_date >= :{param_prefix}start_date")
        params[f'{param_prefix}start_date'] = filters['start_date']
    
    if filters and filters.get('end_date'):
        conditions.append(f"t.transaction_date <= :{param_prefix}end_date")
        params[f'{param_prefix}end_date'] = filters['end_date']
    
    # Build WHERE clause
    if conditions:
        where_clause = " WHERE " + " AND ".join(conditions)
        base_query += where_clause
    
    return base_query, params


def get_product_analysis(db_manager, filters=None):
    """Perform product-level analysis using database aggregation"""
    try:
        logger.info("Performing product analysis...")
        
        # 1. Calculate total_revenue with filters
        total_rev_base = """
            SELECT ABS(SUM(t.net_amount)) AS total_revenue 
            FROM transactions t 
            JOIN products p ON t.product_id = p.product_id
        """
        total_rev_query, total_rev_params = build_product_filter_query(total_rev_base, filters, 'total_')
        
        total_rev_df = db_manager.execute_query(total_rev_query, total_rev_params)
        total_revenue = float(total_rev_df['total_revenue'].iloc[0]) if not total_rev_df.empty and total_rev_df['total_revenue'].iloc[0] is not None else 0.0
        
        # 2. Total categories (all categories, even without transactions)
        total_cat_base = "SELECT COUNT(*) AS total_categories FROM categories cat"
        total_cat_conditions = []
        total_cat_params = {}
        
        if filters and filters.get('categories') and len(filters['categories']) > 0:
            placeholders = ','.join([f':total_cat_{i}' for i in range(len(filters['categories']))])
            total_cat_conditions.append(f"cat.category_name IN ({placeholders})")
            for i, category in enumerate(filters['categories']):
                total_cat_params[f'total_cat_{i}'] = category
        
        total_cat_query = total_cat_base
        if total_cat_conditions:
            total_cat_query += " WHERE " + " AND ".join(total_cat_conditions)
        
        total_cat_df = db_manager.execute_query(total_cat_query, total_cat_params)
        total_categories = int(total_cat_df['total_categories'].iloc[0]) if not total_cat_df.empty else 0
        
        # 3. Category count with data (categories that have transactions)
        cat_count_data_base = """
            SELECT COUNT(DISTINCT cat.category_id) AS category_count 
            FROM transactions t 
            JOIN products p ON t.product_id = p.product_id 
            JOIN categories cat ON p.category_id = cat.category_id
        """
        cat_count_data_query, cat_count_data_params = build_product_filter_query(cat_count_data_base, filters, 'catdata_')
        
        cat_count_data_df = db_manager.execute_query(cat_count_data_query, cat_count_data_params)
        category_count_with_data = int(cat_count_data_df['category_count'].iloc[0]) if not cat_count_data_df.empty else 0
        
        # 4. Category Breakdown with Hierarchy and Level
        category_breakdown_base = """
            WITH CategoryMetrics AS (
                SELECT 
                    COALESCE(parent.category_name, cat.category_name) AS main_category,
                    CASE WHEN parent.category_name IS NOT NULL THEN cat.category_name ELSE NULL END AS subcategory,
                    ABS(SUM(t.net_amount)) AS revenue,
                    SUM(t.quantity) AS total_quantity,
                    COUNT(*) AS transaction_count,
                    RANK() OVER (ORDER BY ABS(SUM(t.net_amount)) DESC) AS revenue_rank
                FROM transactions t
                JOIN products p ON t.product_id = p.product_id
                JOIN categories cat ON p.category_id = cat.category_id
                LEFT JOIN categories parent ON cat.parent_id = parent.category_id
        """
        
        # Build filter for CategoryMetrics CTE
        category_breakdown_query, category_params = build_product_filter_query(category_breakdown_base, filters, 'cat_')
        
        # Add GROUP BY and main SELECT
        category_breakdown_query += """
                GROUP BY main_category, subcategory
            ),
            RevenueShare AS (
                SELECT 
                    *,
                    revenue / :total_revenue * 100 AS revenue_share_percent
                FROM CategoryMetrics
                WHERE revenue > 0
            )
            SELECT 
                CASE 
                    WHEN subcategory IS NULL THEN main_category
                    ELSE CONCAT(main_category, ' - ', subcategory)
                END AS category_name,
                revenue,
                total_quantity,
                transaction_count,
                revenue_rank,
                revenue_share_percent,
                CASE 
                    WHEN revenue_rank <= 10 THEN 'Level1'
                    WHEN revenue_rank <= 20 THEN 'Level2'
                    ELSE 'Level3'
                END AS Level,
                CASE 
                    WHEN revenue_share_percent >= 10 THEN 'TOP CONTRIBUTOR'
                    WHEN revenue_share_percent >= 5 THEN 'MAJOR PRODUCT'
                    WHEN revenue_share_percent >= 2 THEN 'REGULAR ITEM'
                    WHEN revenue_share_percent >= 0.5 THEN 'NICHE PRODUCT'
                    ELSE 'LOW PERFORMER'
                END AS label
            FROM RevenueShare
            ORDER BY revenue DESC
            LIMIT 30
        """
        category_params['total_revenue'] = total_revenue
        category_df = db_manager.execute_query(category_breakdown_query, category_params)
        
        # 5. Max Share - top category percentage
        max_share = 0.0
        if not category_df.empty and total_revenue > 0:
            max_share = round(float(category_df.iloc[0]['revenue_share_percent']), 2)
        
        # 6. Avg Category Revenue
        avg_category_revenue = 0.0
        if category_count_with_data > 0 and total_revenue > 0:
            avg_category_revenue = round(total_revenue / category_count_with_data, 2)
        
        # 7. Top Revenue Products
        top_revenue_base = """
            SELECT 
                p.product_name, 
                cat.category_name, 
                ABS(SUM(t.net_amount)) AS total_revenue,
                SUM(t.quantity) AS total_quantity,
                COUNT(*) AS transaction_count
            FROM transactions t 
            JOIN products p ON t.product_id = p.product_id 
            JOIN categories cat ON p.category_id = cat.category_id
        """
        top_revenue_query, top_rev_params = build_product_filter_query(top_revenue_base, filters, 'toprev_')
        top_revenue_query += " GROUP BY p.product_id, p.product_name, cat.category_id, cat.category_name HAVING total_revenue > 100 ORDER BY total_revenue DESC LIMIT 10"
        
        top_revenue_df = db_manager.execute_query(top_revenue_query, top_rev_params)
        
        # Add percentage to top_revenue_df
        if not top_revenue_df.empty and total_revenue > 0:
            top_revenue_df['revenue_share_percent'] = round((top_revenue_df['total_revenue'] / total_revenue * 100), 2)
        
        # 8. Bottom Revenue Products
        bottom_revenue_query = top_revenue_query.replace('ORDER BY total_revenue DESC LIMIT 10', 'ORDER BY total_revenue ASC LIMIT 10')
        bottom_revenue_df = db_manager.execute_query(bottom_revenue_query, top_rev_params)
        
        # Add percentage to bottom_revenue_df
        if not bottom_revenue_df.empty and total_revenue > 0:
            bottom_revenue_df['revenue_share_percent'] = round((bottom_revenue_df['total_revenue'] / total_revenue * 100), 2)
        
        # 9. Top Quantity Products
        top_quantity_base = """
            SELECT 
                p.product_name,
                ABS(SUM(t.net_amount)) AS total_revenue,
                SUM(t.quantity) AS total_quantity,
                COUNT(*) AS transaction_count
            FROM transactions t
            JOIN products p ON t.product_id = p.product_id
        """
        top_quantity_query, top_qty_params = build_product_filter_query(top_quantity_base, filters, 'topqty_')
        top_quantity_query += " GROUP BY p.product_id, p.product_name ORDER BY total_quantity DESC LIMIT 10"
        
        top_quantity_df = db_manager.execute_query(top_quantity_query, top_qty_params)
        
        # 10. Bottom Quantity Products - with LEFT JOIN to include all products
        bottom_quantity_base = """
            SELECT 
                p.product_name,
                COALESCE(SUM(CASE WHEN 1=1
        """
        
        # Build CASE conditions for transaction filters
        case_conditions = []
        bottom_qty_params = {}
        
        if filters and filters.get('start_date'):
            case_conditions.append("t.transaction_date >= :bottom_start_date")
            bottom_qty_params['bottom_start_date'] = filters['start_date']
        
        if filters and filters.get('end_date'):
            case_conditions.append("t.transaction_date <= :bottom_end_date")
            bottom_qty_params['bottom_end_date'] = filters['end_date']
        
        # Add store-side filters to CASE
        if filters and filters.get('concepts') and len(filters['concepts']) > 0:
            placeholders = ','.join([f':bottom_concept_{i}' for i in range(len(filters['concepts']))])
            case_conditions.append(f"s.concept IN ({placeholders})")
            for i, concept in enumerate(filters['concepts']):
                bottom_qty_params[f'bottom_concept_{i}'] = concept
        
        if filters and filters.get('shops') and len(filters['shops']) > 0:
            shop_conditions = []
            for i, shop in enumerate(filters['shops']):
                shop_conditions.append(f"(s.store_name = :bottom_shop_exact_{i} OR s.store_name = :bottom_shop_prefixed_{i})")
                bottom_qty_params[f'bottom_shop_exact_{i}'] = str(shop)
                bottom_qty_params[f'bottom_shop_prefixed_{i}'] = f"Shop {shop}"
            case_conditions.append(f"({' OR '.join(shop_conditions)})")
        
        # Complete CASE WHEN
        case_when_str = " AND ".join(case_conditions) if case_conditions else "1=1"
        
        bottom_quantity_query = f"""
            SELECT 
                p.product_name,
                COALESCE(SUM(CASE 
                    WHEN {case_when_str}
                    THEN ABS(t.net_amount) 
                    ELSE 0 
                END), 0) AS total_revenue,
                COALESCE(SUM(CASE 
                    WHEN {case_when_str}
                    THEN t.quantity 
                    ELSE 0 
                END), 0) AS total_quantity,
                COALESCE(SUM(CASE 
                    WHEN {case_when_str}
                    THEN 1 
                    ELSE 0 
                END), 0) AS transaction_count
            FROM products p
            LEFT JOIN transactions t ON p.product_id = t.product_id
        """
        
        # Add store JOIN if needed
        needs_stores_bottom = (filters and filters.get('concepts')) or (filters and filters.get('shops'))
        if needs_stores_bottom:
            bottom_quantity_query += " LEFT JOIN stores s ON t.store_id = s.store_id"
        
        # Add category JOIN if needed for WHERE
        needs_categories_bottom = filters and filters.get('categories') and len(filters['categories']) > 0
        if needs_categories_bottom:
            bottom_quantity_query += " JOIN categories cat ON p.category_id = cat.category_id"
        
        # WHERE conditions for product-side filters only
        where_conditions = ["(p.product_name NOT LIKE 'Raw%' AND p.product_name NOT LIKE 'P%')"]
        
        if needs_categories_bottom:
            placeholders = ','.join([f':bottom_category_{i}' for i in range(len(filters['categories']))])
            where_conditions.append(f"cat.category_name IN ({placeholders})")
            for i, category in enumerate(filters['categories']):
                bottom_qty_params[f'bottom_category_{i}'] = category
        
        if filters and filters.get('products') and len(filters['products']) > 0:
            placeholders = ','.join([f':bottom_prod_{i}' for i in range(len(filters['products']))])
            where_conditions.append(f"p.product_name IN ({placeholders})")
            for i, prod in enumerate(filters['products']):
                bottom_qty_params[f'bottom_prod_{i}'] = prod
        
        bottom_quantity_query += " WHERE " + " AND ".join(where_conditions)
        bottom_quantity_query += " GROUP BY p.product_id, p.product_name ORDER BY total_quantity ASC LIMIT 10"
        
        bottom_quantity_df = db_manager.execute_query(bottom_quantity_query, bottom_qty_params)
        
        result = {
            'category_breakdown': category_df.to_dict('records') if not category_df.empty else [],
            'top_revenue_products': top_revenue_df.to_dict('records') if not top_revenue_df.empty else [],
            'bottom_revenue_products': bottom_revenue_df.to_dict('records') if not bottom_revenue_df.empty else [],
            'top_quantity_products': top_quantity_df.to_dict('records') if not top_quantity_df.empty else [],
            'bottom_quantity_products': bottom_quantity_df.to_dict('records') if not bottom_quantity_df.empty else [],
            'total_revenue': total_revenue,
            'total_categories': total_categories,
            'category_count_with_data': category_count_with_data,
            'max_share': max_share,
            'avg_category_revenue': avg_category_revenue
        }
        
        logger.info("Product analysis completed with exact database.py filter logic")
        return result
        
    except Exception as e:
        logger.error(f"Error in product analysis: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise


def get_detailed_product_analysis(db_manager, filters=None):
    """Get detailed product analysis with performance metrics"""
    try:
        logger.info("Performing detailed product analysis...")
        
        product_details_base = """
            SELECT 
                p.product_id,
                p.product_name AS Product,
                CASE 
                    WHEN parent.category_name IS NOT NULL THEN CONCAT(COALESCE(parent.category_name, cat.category_name), ' - ', cat.category_name)
                    ELSE cat.category_name
                END AS Category,
                ABS(SUM(t.net_amount)) AS Total_Revenue,
                SUM(t.quantity) AS Total_Quantity,
                COUNT(*) AS Transaction_Count
            FROM transactions t
            JOIN products p ON t.product_id = p.product_id
            JOIN categories cat ON p.category_id = cat.category_id
            LEFT JOIN categories parent ON cat.parent_id = parent.category_id
        """
        
        product_details_query, params = build_product_filter_query(product_details_base, filters, 'detail_')
        product_details_query += """
            GROUP BY p.product_id, p.product_name, cat.category_id, cat.category_name, parent.category_id, parent.category_name
            ORDER BY Total_Revenue DESC
        """
        
        df = db_manager.execute_query(product_details_query, params)
        
        if df.empty:
            return {'products': [], 'summary': {}}
        
        # Additional metrics
        df['revenue_per_unit'] = (df['Total_Revenue'] / df['Total_Quantity']).replace([float('inf'), -float('inf')], 0).fillna(0)
        df['revenue_per_transaction'] = (df['Total_Revenue'] / df['Transaction_Count']).replace([float('inf'), -float('inf')], 0).fillna(0)
        df['frequency_score'] = (df['Transaction_Count'] / df['Total_Quantity']).replace([float('inf'), -float('inf')], 0).fillna(0)
        
        # Categorize products
        revenue_median = df['Total_Revenue'].median()
        frequency_median = df['frequency_score'].median()
        
        def categorize_product(row):
            if row['Total_Revenue'] >= revenue_median and row['frequency_score'] >= frequency_median:
                return 'Star Products'
            elif row['Total_Revenue'] >= revenue_median and row['frequency_score'] < frequency_median:
                return 'Cash Cows'
            elif row['Total_Revenue'] < revenue_median and row['frequency_score'] >= frequency_median:
                return 'Potential Stars'
            else:
                return 'Review Needed'
        
        df['category_type'] = df.apply(categorize_product, axis=1)
        
        # Price segments
        if not df['revenue_per_unit'].empty and len(df) >= 3:
            low_cutoff = df['revenue_per_unit'].quantile(0.33)
            high_cutoff = df['revenue_per_unit'].quantile(0.66)
            
            def segment_product(unit_price):
                if unit_price >= high_cutoff:
                    return "High-End"
                elif unit_price >= low_cutoff:
                    return "Mid-Range"
                else:
                    return "Low-End"
            
            df['price_segment'] = df['revenue_per_unit'].apply(segment_product)
        else:
            df['price_segment'] = 'Insufficient Data'
        
        result = {
            'products': df.to_dict('records'),
            'summary': {
                'total_products': len(df),
                'total_revenue': float(df['Total_Revenue'].sum()),
                'avg_product_revenue': float(df['Total_Revenue'].mean()),
                'total_quantity': int(df['Total_Quantity'].sum()),
                'star_products': len(df[df['category_type'] == 'Star Products']),
                'cash_cows': len(df[df['category_type'] == 'Cash Cows']),
                'potential_stars': len(df[df['category_type'] == 'Potential Stars']),
                'needs_review': len(df[df['category_type'] == 'Review Needed'])
            }
        }
        
        logger.info("Detailed product analysis completed")
        return result
        
    except Exception as e:
        logger.error(f"Error in detailed product analysis: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise


def get_seasonal_product_analysis(db_manager, filters=None):
    """Analyze product performance by season"""
    try:
        logger.info("Performing seasonal product analysis...")
        
        seasonal_base = """
            WITH ProductRevenue AS (
                SELECT 
                    p.product_name AS product_name,
                    t.season AS season,
                    ABS(SUM(t.net_amount)) AS total_revenue,
                    SUM(t.quantity) AS total_quantity,
                    COUNT(*) AS transactions,
                    RANK() OVER (PARTITION BY t.season ORDER BY ABS(SUM(t.net_amount)) DESC) AS revenue_rank
                FROM transactions t
                INNER JOIN products p ON t.product_id = p.product_id
        """
        
        # Build query with filters
        seasonal_query, params = build_product_filter_query(seasonal_base, filters, 'seasonal_')
        
        # Add season filter and GROUP BY
        if ' WHERE ' in seasonal_query:
            seasonal_query += " AND t.season IS NOT NULL"
        else:
            seasonal_query += " WHERE t.season IS NOT NULL"
        
        seasonal_query += """
                GROUP BY p.product_id, p.product_name, t.season
            )
            SELECT 
                product_name,
                season,
                total_revenue,
                total_quantity,
                transactions,
                CASE 
                    WHEN revenue_rank BETWEEN 1 AND 10 THEN 'Level1'
                    WHEN revenue_rank BETWEEN 11 AND 20 THEN 'Level2'
                    WHEN revenue_rank BETWEEN 21 AND 30 THEN 'Level3'
                END AS level
            FROM ProductRevenue
            WHERE revenue_rank <= 30
            ORDER BY season, revenue_rank
        """
        
        df = db_manager.execute_query(seasonal_query, params)
        
        if df.empty:
            return {'seasonal_products': [], 'summary': {}}
        
        # Get top products per season
        top_per_season = df.groupby('season').apply(
            lambda x: x.nlargest(10, 'total_revenue')
        ).reset_index(drop=True)
        
        # Calculate season totals
        season_totals = df.groupby('season').agg({
            'total_revenue': 'sum',
            'total_quantity': 'sum',
            'transactions': 'sum'
        }).reset_index()
        
        result = {
            'seasonal_products': df.to_dict('records'),
            'top_per_season': top_per_season.to_dict('records'),
            'season_totals': season_totals.to_dict('records')
        }
        
        logger.info("Seasonal product analysis completed")
        return result
        
    except Exception as e:
        logger.error(f"Error in seasonal product analysis: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise


# Export functions remain the same but use build_product_filter_query helper
def export_product_data(db_manager, filters=None, export_type='all', category_ids=None, level_filter=None):
    """Export detailed product transaction data"""
    try:
        logger.info(f"Exporting product data - type: {export_type}, level_filter: {level_filter}")
        
        # Use the helper function for consistency
        base_query = """
            SELECT 
                t.transaction_id,
                t.transaction_no,
                t.transaction_date,
                p.product_name,
                cat.category_name,
                t.quantity,
                ABS(t.net_amount) AS net_amount
            FROM transactions t
            JOIN products p ON t.product_id = p.product_id
            JOIN categories cat ON p.category_id = cat.category_id
        """
        
        query, params = build_product_filter_query(base_query, filters, 'export_')
        query += " ORDER BY t.transaction_date DESC, t.transaction_time"
        
        df = db_manager.execute_query(query, params)
        
        if df.empty:
            return None
        
        csv_data = df.to_csv(index=False)
        
        return {
            'csv': csv_data,
            'record_count': len(df),
            'export_type': export_type
        }
        
    except Exception as e:
        logger.error(f"Error exporting category breakdown: {str(e)}")
        raise


def export_tree_data(db_manager, filters=None):
    """Export tree-structured category revenue data by season"""
    try:
        logger.info("Exporting tree data...")
        
        tree_base = """
            WITH CategoryRevenue AS (
                SELECT 
                    cat.category_name AS Category,
                    t.season AS Season,
                    ABS(SUM(t.net_amount)) AS Total_Revenue,
                    RANK() OVER (ORDER BY ABS(SUM(t.net_amount)) DESC) AS revenue_rank
                FROM transactions t 
                JOIN products p ON t.product_id = p.product_id 
                JOIN categories cat ON p.category_id = cat.category_id
        """
        
        tree_query, params = build_product_filter_query(tree_base, filters, 'tree_')
        
        # Add season filter
        if ' WHERE ' in tree_query:
            tree_query += " AND t.season IS NOT NULL"
        else:
            tree_query += " WHERE t.season IS NOT NULL"
        
        tree_query += """
                GROUP BY cat.category_id, cat.category_name, t.season
            )
            SELECT 
                Category,
                Season,
                Total_Revenue,
                CASE 
                    WHEN revenue_rank BETWEEN 1 AND 10 THEN 'Level 1'
                    WHEN revenue_rank BETWEEN 11 AND 20 THEN 'Level 2'
                    WHEN revenue_rank BETWEEN 21 AND 30 THEN 'Level 3'
                END AS Level_Group
            FROM CategoryRevenue
            WHERE revenue_rank <= 30
            ORDER BY revenue_rank, Season
        """
        
        df = db_manager.execute_query(tree_query, params)
        
        if df.empty:
            return None
        
        return {
            'csv': df.to_csv(index=False),
            'record_count': len(df),
            'export_type': 'tree'
        }
        
    except Exception as e:
        logger.error(f"Error exporting tree data: {str(e)}")
        raise 
        


def export_top_performers(db_manager, filters=None):
    """Export top performer transactions"""
    try:
        base_query = """
            SELECT 
                s.concept, 
                s.store_name, 
                cat.category_name, 
                p.product_name, 
                t.quantity, 
                ABS(t.net_amount) AS net_amount
            FROM transactions t 
            JOIN stores s ON t.store_id = s.store_id 
            JOIN products p ON t.product_id = p.product_id 
            JOIN categories cat ON p.category_id = cat.category_id
        """
        
        query, params = build_product_filter_query(base_query, filters, 'topperf_')
        query += " ORDER BY ABS(t.net_amount) DESC"
        
        df = db_manager.execute_query(query, params)
        
        if df.empty:
            return None
        
        return {
            'csv': df.to_csv(index=False),
            'record_count': len(df),
            'export_type': 'top_performers'
        }
        
    except Exception as e:
        logger.error(f"Error exporting top performers: {str(e)}")
        raise


def export_underperformers(db_manager, filters=None):
    """Export underperformer transactions"""
    try:
        base_query = """
            SELECT 
                s.concept, 
                s.store_name, 
                cat.category_name, 
                p.product_name, 
                t.quantity, 
                ABS(t.net_amount) AS net_amount
            FROM transactions t 
            JOIN stores s ON t.store_id = s.store_id 
            JOIN products p ON t.product_id = p.product_id 
            JOIN categories cat ON p.category_id = cat.category_id
        """
        
        query, params = build_product_filter_query(base_query, filters, 'underperf_')
        query += " ORDER BY ABS(t.net_amount) ASC"
        
        df = db_manager.execute_query(query, params)
        
        if df.empty:
            return None
        
        return {
            'csv': df.to_csv(index=False),
            'record_count': len(df),
            'export_type': 'underperformers'
        }
        
    except Exception as e:
        logger.error(f"Error exporting underperformers: {str(e)}")
        raise


def export_category_breakdown(db_manager, filters=None):
    """Export category breakdown"""
    try:
        logger.info("Exporting category breakdown...")
        
        # First, compute the grand total revenue for percentage calculation
        grand_total_base = """
            SELECT ABS(SUM(t.net_amount)) AS grand_total 
            FROM categories cat
            JOIN products p ON cat.category_id = p.category_id
            JOIN transactions t ON p.product_id = t.product_id
            JOIN stores s ON t.store_id = s.store_id
        """
        grand_total_query, grand_total_params = build_product_filter_query(grand_total_base, filters, 'grand_')
        
        grand_total_df = db_manager.execute_query(grand_total_query, grand_total_params)
        grand_total = float(grand_total_df['grand_total'].iloc[0]) if not grand_total_df.empty and grand_total_df['grand_total'].iloc[0] is not None else 0.0
        
        base_query = """
            SELECT
                t.transaction_date,
                s.concept,
                s.store_name,
                cat.category_name,
                ABS(SUM(t.net_amount)) AS total_revenue,
                COUNT(*) AS transaction_count
            FROM categories cat
            JOIN products p ON cat.category_id = p.category_id
            JOIN transactions t ON p.product_id = t.product_id
            JOIN stores s ON t.store_id = s.store_id
        """
        
        query, params = build_product_filter_query(base_query, filters, 'catbreak_')
        query += " GROUP BY cat.category_id, cat.category_name, s.concept, s.store_name, t.transaction_date ORDER BY t.transaction_date DESC, total_revenue DESC"
        
        df = db_manager.execute_query(query, params)
        
        if df.empty:
            return None
        
        # Add revenue_percentage column
        if grand_total > 0:
            df['revenue_percentage'] = round((df['total_revenue'] / grand_total) * 100, 2)
        else:
            df['revenue_percentage'] = 0.0
        
        csv_data = df.to_csv(index=False)
        
        return {
            'csv': csv_data,
            'record_count': len(df),
            'export_type': 'category_breakdown',
            'grand_total': grand_total
        }
        
    except Exception as e:
        logger.error(f"Error exporting category breakdown: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise