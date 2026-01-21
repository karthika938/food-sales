import logging
import pandas as pd
from datetime import datetime
import io

logger = logging.getLogger(__name__)


def get_shop_performance(db_manager, filters=None):
    """Get outlet performance metrics with comprehensive statistics"""
    try:
        logger.info("Fetching shop performance data...")
        
        base_query = """
            SELECT 
                s.store_id,
                s.store_name as store_no,
                s.concept,
                SUM(t.net_amount) as total_revenue,
                COUNT(DISTINCT t.transaction_no) as transactions,
                COUNT(DISTINCT t.transaction_date) as active_days
            FROM transactions t
            INNER JOIN stores s ON t.store_id = s.store_id
        """
        
        conditions = []
        params = {}
        
        if filters and filters.get('concepts') and len(filters['concepts']) > 0:
            placeholders = ','.join([f':concept_{i}' for i in range(len(filters['concepts']))])
            conditions.append(f"s.concept IN ({placeholders})")
            for i, concept in enumerate(filters['concepts']):
                params[f'concept_{i}'] = concept
        
        if filters and filters.get('shops') and len(filters['shops']) > 0:
            placeholders = ','.join([f':shop_{i}' for i in range(len(filters['shops']))])
            conditions.append(f"s.store_name IN ({placeholders})")
            for i, shop in enumerate(filters['shops']):
                params[f'shop_{i}'] = shop
        
        if filters and filters.get('categories') and len(filters['categories']) > 0:
            base_query = base_query.replace('FROM transactions t', 
                'FROM transactions t JOIN products p ON t.product_id = p.product_id JOIN categories c ON p.category_id = c.category_id')
            placeholders = ','.join([f':category_{i}' for i in range(len(filters['categories']))])
            conditions.append(f"c.category_name IN ({placeholders})")
            for i, category in enumerate(filters['categories']):
                params[f'category_{i}'] = category
        
        if filters and filters.get('start_date'):
            conditions.append("t.transaction_date >= :start_date")
            params['start_date'] = filters['start_date']
        
        if filters and filters.get('end_date'):
            conditions.append("t.transaction_date <= :end_date")
            params['end_date'] = filters['end_date']
        
        if conditions:
            query = base_query + " WHERE " + " AND ".join(conditions)
        else:
            query = base_query
        
        query += " GROUP BY s.store_id, s.store_name, s.concept"
        
        df = db_manager.execute_query(query, params)
        
        if df.empty:
            return {'branch_performance': []}
        
        # Convert negative values to positive for revenue metrics
        df['total_revenue'] = df['total_revenue'].abs()
        df['daily_average'] = df['total_revenue'] / df['active_days'].replace(0, 1)  # Avoid div by zero
        df['revenue_per_transaction'] = df['total_revenue'] / df['transactions'].replace(0, 1)
        
        # Sort by total_revenue descending after abs
        df = df.sort_values('total_revenue', ascending=False)
        
        result = {
            'branch_performance': df[['store_id', 'store_no', 'concept', 'total_revenue', 'transactions', 'daily_average', 'revenue_per_transaction']].to_dict('records'),
            'summary': {
                'total_stores': len(df),
                'total_revenue': float(df['total_revenue'].sum()),
                'avg_store_revenue': float(df['total_revenue'].mean()),
                'total_transactions': int(df['transactions'].sum())
            }
        }
        
        logger.info(f"Shop performance data retrieved for {len(df)} stores")
        return result
        
    except Exception as e:
        logger.error(f"Error in shop performance: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise


def get_shop_performers(db_manager, filters=None):
    """Identify high and low performing outlets with categorization"""
    try:
        logger.info("Analyzing shop performers...")
        
        # Updated query using provided Store Performance Distribution CTE
        base_query = """
            WITH StoreRevenue AS (
                SELECT 
                    s.store_id,
                    s.store_name as store_no,
                    s.concept,
                    ABS(SUM(t.net_amount)) AS total_revenue,
                    COUNT(DISTINCT t.transaction_no) as transactions
                FROM transactions t
                INNER JOIN stores s ON t.store_id = s.store_id
            """
        
        conditions = []
        params = {}
        
        if filters and filters.get('concepts') and len(filters['concepts']) > 0:
            placeholders = ','.join([f':concept_{i}' for i in range(len(filters['concepts']))])
            conditions.append(f"s.concept IN ({placeholders})")
            for i, concept in enumerate(filters['concepts']):
                params[f'concept_{i}'] = concept
        
        if filters and filters.get('shops') and len(filters['shops']) > 0:
            placeholders = ','.join([f':shop_{i}' for i in range(len(filters['shops']))])
            conditions.append(f"s.store_name IN ({placeholders})")
            for i, shop in enumerate(filters['shops']):
                params[f'shop_{i}'] = shop
        
        if filters and filters.get('categories') and len(filters['categories']) > 0:
            base_query = base_query.replace('FROM transactions t', 
                'FROM transactions t JOIN products p ON t.product_id = p.product_id JOIN categories c ON p.category_id = c.category_id')
            placeholders = ','.join([f':category_{i}' for i in range(len(filters['categories']))])
            conditions.append(f"c.category_name IN ({placeholders})")
            for i, category in enumerate(filters['categories']):
                params[f'category_{i}'] = category
        
        if filters and filters.get('start_date'):
            conditions.append("t.transaction_date >= :start_date")
            params['start_date'] = filters['start_date']
        
        if filters and filters.get('end_date'):
            conditions.append("t.transaction_date <= :end_date")
            params['end_date'] = filters['end_date']
        
        if conditions:
            base_query += " WHERE " + " AND ".join(conditions)
        
        base_query += """
                GROUP BY s.store_id, s.store_name, s.concept
            ),
            AverageRevenue AS (
                SELECT AVG(total_revenue) AS avg_revenue
                FROM StoreRevenue
            )
            SELECT 
                sr.store_id,
                sr.store_no,
                sr.concept,
                sr.total_revenue,
                sr.transactions,
                CASE 
                    WHEN sr.total_revenue > ar.avg_revenue THEN 'High Performer'
                    WHEN sr.total_revenue >= ar.avg_revenue * 0.8 AND sr.total_revenue <= ar.avg_revenue * 1.2 THEN 'Average Performer'
                    ELSE 'Needs Attention'
                END AS performance_category
            FROM StoreRevenue sr
            CROSS JOIN AverageRevenue ar
            ORDER BY sr.total_revenue DESC
        """
        
        df = db_manager.execute_query(base_query, params)
        
        if df.empty:
            return {
                'high_performers': [],
                'low_performers': [],
                'average_performers': [],
                'performance_distribution': {}
            }
        
        high_performers = df[df['performance_category'] == 'High Performer'].sort_values('total_revenue', ascending=False)
        low_performers = df[df['performance_category'] == 'Needs Attention'].sort_values('total_revenue', ascending=True)
        avg_performers = df[df['performance_category'] == 'Average Performer']
        
        distribution = df['performance_category'].value_counts().to_dict()
        
        result = {
            'high_performers': high_performers[['store_id', 'store_no', 'concept', 'total_revenue', 'transactions']].to_dict('records'),
            'low_performers': low_performers[['store_id', 'store_no', 'concept', 'total_revenue', 'transactions']].to_dict('records'),
            'average_performers': avg_performers[['store_id', 'store_no', 'concept', 'total_revenue', 'transactions']].to_dict('records'),
            'performance_distribution': distribution,
            'best_store': {
                'store_no': high_performers.iloc[0]['store_no'] if not high_performers.empty else None,
                'revenue': float(high_performers.iloc[0]['total_revenue']) if not high_performers.empty else 0
            },
            'needs_attention': {
                'store_no': low_performers.iloc[0]['store_no'] if not low_performers.empty else None,
                'revenue': float(low_performers.iloc[0]['total_revenue']) if not low_performers.empty else 0
            }
        }
        
        logger.info("Shop performers analysis completed")
        return result
        
    except Exception as e:
        logger.error(f"Error analyzing shop performers: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise


def get_shop_preferences(db_manager, filters=None):
    """Analyze product preferences and mix by outlet"""
    try:
        logger.info("Analyzing shop preferences...")
        
        # Store Product Variety - supports all filters
        variety_base = """
            SELECT 
                s.store_name AS Outlets,
                COUNT(DISTINCT p.product_id) AS Product_Variety
            FROM transactions t
            JOIN products p ON t.product_id = p.product_id
            JOIN stores s ON t.store_id = s.store_id
        """
        
        var_conditions = []
        var_params = {}
        
        if filters and filters.get('concepts') and len(filters['concepts']) > 0:
            placeholders = ','.join([f':concept_{i}' for i in range(len(filters['concepts']))])
            var_conditions.append(f"s.concept IN ({placeholders})")
            for i, concept in enumerate(filters['concepts']):
                var_params[f'concept_{i}'] = concept
        
        if filters and filters.get('shops') and len(filters['shops']) > 0:
            placeholders = ','.join([f':shop_{i}' for i in range(len(filters['shops']))])
            var_conditions.append(f"s.store_name IN ({placeholders})")
            for i, shop in enumerate(filters['shops']):
                var_params[f'shop_{i}'] = shop
        
        if filters and filters.get('categories') and len(filters['categories']) > 0:
            variety_base += " JOIN categories c ON p.category_id = c.category_id"
            placeholders = ','.join([f':category_{i}' for i in range(len(filters['categories']))])
            var_conditions.append(f"c.category_name IN ({placeholders})")
            for i, category in enumerate(filters['categories']):
                var_params[f'category_{i}'] = category
        
        if filters and filters.get('start_date'):
            var_conditions.append("t.transaction_date >= :start_date")
            var_params['start_date'] = filters['start_date']
        
        if filters and filters.get('end_date'):
            var_conditions.append("t.transaction_date <= :end_date")
            var_params['end_date'] = filters['end_date']
        
        if var_conditions:
            variety_query = variety_base + " WHERE " + " AND ".join(var_conditions)
        else:
            variety_query = variety_base
        
        variety_query += " GROUP BY s.store_id, s.store_name ORDER BY Product_Variety DESC LIMIT 50;"
        variety_df = db_manager.execute_query(variety_query, var_params)
        
        # Updated Product Specialization across Outlets - now by product instead of category
        specialization_base = """
            SELECT
                p.product_name AS Product_Name,
                COUNT(DISTINCT s.store_id) AS Stores_Specialized
            FROM products p
            JOIN transactions t ON p.product_id = t.product_id
            JOIN stores s ON t.store_id = s.store_id
        """
        
        spec_conditions = []
        spec_params = {}
        
        if filters and filters.get('concepts') and len(filters['concepts']) > 0:
            placeholders = ','.join([f':concept_{i}' for i in range(len(filters['concepts']))])
            spec_conditions.append(f"s.concept IN ({placeholders})")
            for i, concept in enumerate(filters['concepts']):
                spec_params[f'concept_{i}'] = concept
        
        if filters and filters.get('shops') and len(filters['shops']) > 0:
            placeholders = ','.join([f':shop_{i}' for i in range(len(filters['shops']))])
            spec_conditions.append(f"s.store_name IN ({placeholders})")
            for i, shop in enumerate(filters['shops']):
                spec_params[f'shop_{i}'] = shop
        
        if filters and filters.get('categories') and len(filters['categories']) > 0:
            specialization_base += " JOIN categories c ON p.category_id = c.category_id"
            placeholders = ','.join([f':category_{i}' for i in range(len(filters['categories']))])
            spec_conditions.append(f"c.category_name IN ({placeholders})")
            for i, category in enumerate(filters['categories']):
                spec_params[f'category_{i}'] = category
        
        if filters and filters.get('start_date'):
            spec_conditions.append("t.transaction_date >= :start_date")
            spec_params['start_date'] = filters['start_date']
        
        if filters and filters.get('end_date'):
            spec_conditions.append("t.transaction_date <= :end_date")
            spec_params['end_date'] = filters['end_date']
        
        if spec_conditions:
            specialization_query = specialization_base + " WHERE " + " AND ".join(spec_conditions)
        else:
            specialization_query = specialization_base
        
        specialization_query += " GROUP BY p.product_id, p.product_name ORDER BY Stores_Specialized DESC LIMIT 20;"
        specialization_df = db_manager.execute_query(specialization_query, spec_params)
        
        # Store Top Product with CTE - supports all filters
        top_product_base = """
            WITH RankedProducts AS (
                SELECT
                    s.store_id,
                    s.store_name,
                    p.product_name,
                    ABS(SUM(t.net_amount)) AS revenue,
                    ROW_NUMBER() OVER(PARTITION BY s.store_name ORDER BY ABS(SUM(t.net_amount)) DESC) AS rn
                FROM stores s
                JOIN transactions t ON s.store_id = t.store_id
                JOIN products p ON t.product_id = p.product_id
        """
        
        top_conditions = []
        top_params = {}
        
        if filters and filters.get('concepts') and len(filters['concepts']) > 0:
            placeholders = ','.join([f':concept_{i}' for i in range(len(filters['concepts']))])
            top_conditions.append(f"s.concept IN ({placeholders})")
            for i, concept in enumerate(filters['concepts']):
                top_params[f'concept_{i}'] = concept
        
        if filters and filters.get('shops') and len(filters['shops']) > 0:
            placeholders = ','.join([f':shop_{i}' for i in range(len(filters['shops']))])
            top_conditions.append(f"s.store_name IN ({placeholders})")
            for i, shop in enumerate(filters['shops']):
                top_params[f'shop_{i}'] = shop
        
        if filters and filters.get('categories') and len(filters['categories']) > 0:
            top_product_base += " JOIN categories c ON p.category_id = c.category_id"
            placeholders = ','.join([f':category_{i}' for i in range(len(filters['categories']))])
            top_conditions.append(f"c.category_name IN ({placeholders})")
            for i, category in enumerate(filters['categories']):
                top_params[f'category_{i}'] = category
        
        if filters and filters.get('start_date'):
            top_conditions.append("t.transaction_date >= :start_date")
            top_params['start_date'] = filters['start_date']
        
        if filters and filters.get('end_date'):
            top_conditions.append("t.transaction_date <= :end_date")
            top_params['end_date'] = filters['end_date']
        
        if top_conditions:
            top_product_base += " WHERE " + " AND ".join(top_conditions)
        
        top_product_base += """
                GROUP BY
                    s.store_id,
                    s.store_name,
                    p.product_id,
                    p.product_name
            )
            SELECT 
                store_id AS Store_No,
                store_name AS Store_Name,
                product_name AS Top_Product,
                revenue AS Top_Product_Revenue
            FROM RankedProducts
            WHERE rn = 1
            ORDER BY store_id;
        """
        top_product_df = db_manager.execute_query(top_product_base, top_params)
        
        # Safe summary calcs
        summary = {}
        if not variety_df.empty:
            summary['stores_analyzed'] = len(variety_df)
            summary['avg_product_variety'] = float(variety_df['Product_Variety'].mean())
            summary['max_product_variety'] = int(variety_df['Product_Variety'].max())
            summary['min_product_variety'] = int(variety_df['Product_Variety'].min())
        else:
            summary = {'stores_analyzed': 0, 'avg_product_variety': 0, 'max_product_variety': 0, 'min_product_variety': 0}
        
        result = {
            'product_variety_by_store': variety_df.to_dict('records') if not variety_df.empty else [],
            'stores_specialized_by_category': specialization_df.to_dict('records') if not specialization_df.empty else [],  # Now by product
            'top_product_by_store': top_product_df.to_dict('records') if not top_product_df.empty else [],
            'summary': summary
        }
        
        logger.info("Shop preferences analysis completed")
        return result
        
    except Exception as e:
        logger.error(f"Error analyzing shop preferences: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise


def get_shop_insights(db_manager, filters=None):
    """Get comprehensive shop insights with metrics and rankings"""
    try:
        logger.info("Generating shop insights...")
        
        # Updated All Outlet Metrics query
        base_query = """
            SELECT 
                s.store_id,
                s.store_name as store_no,
                s.concept,
                ABS(SUM(t.net_amount)) as total_revenue,
                COUNT(DISTINCT t.transaction_no) as transactions,
                COUNT(DISTINCT t.transaction_date) as active_days,
                COUNT(DISTINCT EXTRACT(HOUR FROM t.transaction_date)) as active_hours,
                COUNT(DISTINCT p.product_id) as product_variety,
                AVG(ABS(t.net_amount)) as avg_revenue,
                STDDEV(ABS(t.net_amount)) as revenue_std
            FROM stores s 
            JOIN transactions t ON s.store_id = t.store_id 
            JOIN products p ON t.product_id = p.product_id
        """
        
        conditions = []
        params = {}
        
        if filters and filters.get('concepts') and len(filters['concepts']) > 0:
            placeholders = ','.join([f':concept_{i}' for i in range(len(filters['concepts']))])
            conditions.append(f"s.concept IN ({placeholders})")
            for i, concept in enumerate(filters['concepts']):
                params[f'concept_{i}'] = concept
        
        if filters and filters.get('shops') and len(filters['shops']) > 0:
            placeholders = ','.join([f':shop_{i}' for i in range(len(filters['shops']))])
            conditions.append(f"s.store_name IN ({placeholders})")
            for i, shop in enumerate(filters['shops']):
                params[f'shop_{i}'] = shop
        
        if filters and filters.get('categories') and len(filters['categories']) > 0:
            base_query += " JOIN categories c ON p.category_id = c.category_id"
            placeholders = ','.join([f':category_{i}' for i in range(len(filters['categories']))])
            conditions.append(f"c.category_name IN ({placeholders})")
            for i, category in enumerate(filters['categories']):
                params[f'category_{i}'] = category
        
        if filters and filters.get('start_date'):
            conditions.append("t.transaction_date >= :start_date")
            params['start_date'] = filters['start_date']
        
        if filters and filters.get('end_date'):
            conditions.append("t.transaction_date <= :end_date")
            params['end_date'] = filters['end_date']
        
        if conditions:
            query = base_query + " WHERE " + " AND ".join(conditions)
        else:
            query = base_query
        
        query += " GROUP BY s.store_id, s.store_name, s.concept ORDER BY total_revenue DESC LIMIT 50;"
        
        df = db_manager.execute_query(query, params)
        
        if df.empty:
            return {'store_metrics': [], 'key_insights': {}, 'summary': {}}
        
        df['revenue_per_day'] = df['total_revenue'] / df['active_days'].replace(0, 1)
        df['revenue_per_transaction'] = df['total_revenue'] / df['transactions'].replace(0, 1)
        
        df['consistency_score'] = df.apply(
            lambda row: 1 / (1 + (row['revenue_std'] / row['avg_revenue'])) 
            if row['avg_revenue'] > 0 and pd.notna(row['revenue_std']) else 0,
            axis=1
        )
        
        # KPI Cards Queries - Integrated for branch insights tab
        
        # Highest Revenue (Max single transaction per store)
        highest_rev_base = """
            SELECT 
                s.store_name,
                s.concept,
                MAX(t.net_amount) AS maximum_transaction_amount
            FROM stores s 
            JOIN transactions t ON s.store_id = t.store_id
        """
        highest_rev_conditions = []
        highest_rev_params = {}
        
        if filters and filters.get('concepts') and len(filters['concepts']) > 0:
            placeholders = ','.join([f':concept_{i}' for i in range(len(filters['concepts']))])
            highest_rev_conditions.append(f"s.concept IN ({placeholders})")
            for i, concept in enumerate(filters['concepts']):
                highest_rev_params[f'concept_{i}'] = concept
        
        if filters and filters.get('shops') and len(filters['shops']) > 0:
            placeholders = ','.join([f':shop_{i}' for i in range(len(filters['shops']))])
            highest_rev_conditions.append(f"s.store_name IN ({placeholders})")
            for i, shop in enumerate(filters['shops']):
                highest_rev_params[f'shop_{i}'] = shop
        
        if filters and filters.get('categories') and len(filters['categories']) > 0:
            highest_rev_base += " JOIN products p ON t.product_id = p.product_id JOIN categories c ON p.category_id = c.category_id"
            placeholders = ','.join([f':category_{i}' for i in range(len(filters['categories']))])
            highest_rev_conditions.append(f"c.category_name IN ({placeholders})")
            for i, category in enumerate(filters['categories']):
                highest_rev_params[f'category_{i}'] = category
        
        if filters and filters.get('start_date'):
            highest_rev_conditions.append("t.transaction_date >= :start_date")
            highest_rev_params['start_date'] = filters['start_date']
        
        if filters and filters.get('end_date'):
            highest_rev_conditions.append("t.transaction_date <= :end_date")
            highest_rev_params['end_date'] = filters['end_date']
        
        if highest_rev_conditions:
            highest_rev_query = highest_rev_base + " WHERE " + " AND ".join(highest_rev_conditions)
        else:
            highest_rev_query = highest_rev_base
        
        highest_rev_query += """
            GROUP BY s.store_id, s.store_name, s.concept 
            ORDER BY maximum_transaction_amount DESC 
            LIMIT 1
        """
        highest_rev_df = db_manager.execute_query(highest_rev_query, highest_rev_params)
        
        # Most Variety
        most_variety_base = """
            SELECT 
                s.store_name,
                s.concept,
                COUNT(DISTINCT p.product_id) AS product_variety_count
            FROM stores s 
            JOIN transactions t ON s.store_id = t.store_id 
            JOIN products p ON t.product_id = p.product_id
        """
        most_variety_conditions = []
        most_variety_params = {}
        
        if filters and filters.get('concepts') and len(filters['concepts']) > 0:
            placeholders = ','.join([f':concept_{i}' for i in range(len(filters['concepts']))])
            most_variety_conditions.append(f"s.concept IN ({placeholders})")
            for i, concept in enumerate(filters['concepts']):
                most_variety_params[f'concept_{i}'] = concept
        
        if filters and filters.get('shops') and len(filters['shops']) > 0:
            placeholders = ','.join([f':shop_{i}' for i in range(len(filters['shops']))])
            most_variety_conditions.append(f"s.store_name IN ({placeholders})")
            for i, shop in enumerate(filters['shops']):
                most_variety_params[f'shop_{i}'] = shop
        
        if filters and filters.get('categories') and len(filters['categories']) > 0:
            most_variety_base += " JOIN categories c ON p.category_id = c.category_id"
            placeholders = ','.join([f':category_{i}' for i in range(len(filters['categories']))])
            most_variety_conditions.append(f"c.category_name IN ({placeholders})")
            for i, category in enumerate(filters['categories']):
                most_variety_params[f'category_{i}'] = category
        
        if filters and filters.get('start_date'):
            most_variety_conditions.append("t.transaction_date >= :start_date")
            most_variety_params['start_date'] = filters['start_date']
        
        if filters and filters.get('end_date'):
            most_variety_conditions.append("t.transaction_date <= :end_date")
            most_variety_params['end_date'] = filters['end_date']
        
        if most_variety_conditions:
            most_variety_query = most_variety_base + " WHERE " + " AND ".join(most_variety_conditions)
        else:
            most_variety_query = most_variety_base
        
        most_variety_query += """
            GROUP BY s.store_id, s.store_name, s.concept 
            ORDER BY product_variety_count DESC 
            LIMIT 1
        """
        most_variety_df = db_manager.execute_query(most_variety_query, most_variety_params)
        
        # Updated Best Single Day Revenue: Top store on the overall best day (adapted from provided query)
        # First, find the best day within filters
        best_day_base = """
            SELECT 
                t.transaction_date
            FROM transactions t
        """
        best_day_conditions = []
        best_day_params = {}
        
        # Add JOIN for stores if concepts or shops filter
        stores_joined = False
        if filters and filters.get('concepts') and len(filters['concepts']) > 0:
            if not stores_joined:
                best_day_base += " JOIN stores s ON t.store_id = s.store_id"
                stores_joined = True
            placeholders = ','.join([f':concept_{i}' for i in range(len(filters['concepts']))])
            best_day_conditions.append(f"s.concept IN ({placeholders})")
            for i, concept in enumerate(filters['concepts']):
                best_day_params[f'concept_{i}'] = concept
        
        if filters and filters.get('shops') and len(filters['shops']) > 0:
            if not stores_joined:
                best_day_base += " JOIN stores s ON t.store_id = s.store_id"
                stores_joined = True
            placeholders = ','.join([f':shop_{i}' for i in range(len(filters['shops']))])
            best_day_conditions.append(f"s.store_name IN ({placeholders})")
            for i, shop in enumerate(filters['shops']):
                best_day_params[f'shop_{i}'] = shop
        
        if filters and filters.get('categories') and len(filters['categories']) > 0:
            best_day_base += " JOIN products p ON t.product_id = p.product_id JOIN categories c ON p.category_id = c.category_id"
            placeholders = ','.join([f':category_{i}' for i in range(len(filters['categories']))])
            best_day_conditions.append(f"c.category_name IN ({placeholders})")
            for i, category in enumerate(filters['categories']):
                best_day_params[f'category_{i}'] = category
        
        if filters and filters.get('start_date'):
            best_day_conditions.append("t.transaction_date >= :start_date")
            best_day_params['start_date'] = filters['start_date']
        
        if filters and filters.get('end_date'):
            best_day_conditions.append("t.transaction_date <= :end_date")
            best_day_params['end_date'] = filters['end_date']
        
        best_day_where = " WHERE " + " AND ".join(best_day_conditions) if best_day_conditions else ""
        best_day_query = best_day_base + best_day_where + """
            GROUP BY t.transaction_date
            ORDER BY SUM(t.net_amount) DESC
            LIMIT 1
        """
        
        best_day_df = db_manager.execute_query(best_day_query, best_day_params)
        
        if best_day_df.empty:
            best_daily_df = pd.DataFrame()
        else:
            best_date = best_day_df.iloc[0]['transaction_date']
            
            # Now, get top store on that best day
            best_daily_base = """
                SELECT 
                    s.store_name,
                    s.concept,
                    :best_date AS transaction_date,
                    ABS(SUM(t.net_amount)) AS daily_revenue
                FROM transactions t
                JOIN stores s ON t.store_id = s.store_id
                WHERE t.transaction_date = :best_date
            """
            
            daily_conditions = []
            daily_params = {'best_date': best_date}
            
            # Reuse filters (concepts, shops, categories)
            if filters and filters.get('concepts') and len(filters['concepts']) > 0:
                placeholders = ','.join([f':concept_{i}' for i in range(len(filters['concepts']))])
                daily_conditions.append(f"s.concept IN ({placeholders})")
                for i, concept in enumerate(filters['concepts']):
                    daily_params[f'concept_{i}'] = concept
            
            if filters and filters.get('shops') and len(filters['shops']) > 0:
                placeholders = ','.join([f':shop_{i}' for i in range(len(filters['shops']))])
                daily_conditions.append(f"s.store_name IN ({placeholders})")
                for i, shop in enumerate(filters['shops']):
                    daily_params[f'shop_{i}'] = shop
            
            if filters and filters.get('categories') and len(filters['categories']) > 0:
                best_daily_base += " JOIN products p ON t.product_id = p.product_id JOIN categories c ON p.category_id = c.category_id"
                placeholders = ','.join([f':category_{i}' for i in range(len(filters['categories']))])
                daily_conditions.append(f"c.category_name IN ({placeholders})")
                for i, category in enumerate(filters['categories']):
                    daily_params[f'category_{i}'] = category
            
            # Date filters already applied via best_date
            daily_where = " AND " + " AND ".join(daily_conditions) if daily_conditions else ""
            best_daily_query = best_daily_base + daily_where + """
                GROUP BY t.transaction_date, s.store_id, s.store_name, s.concept
                ORDER BY daily_revenue DESC
                LIMIT 1
            """
            
            best_daily_df = db_manager.execute_query(best_daily_query, daily_params)
        
        # Safe idxmax for empty/NaN
        best_revenue_idx = df['total_revenue'].idxmax()
        most_consistent_idx = df['consistency_score'].idxmax()
        highest_variety_idx = df['product_variety'].idxmax()
        best_daily_idx = df['revenue_per_day'].idxmax()
        
        best_revenue = df.loc[best_revenue_idx] if pd.notna(best_revenue_idx) else pd.Series()
        most_consistent = df.loc[most_consistent_idx] if pd.notna(most_consistent_idx) else pd.Series()
        highest_variety = df.loc[highest_variety_idx] if pd.notna(highest_variety_idx) else pd.Series()
        best_daily = df.loc[best_daily_idx] if pd.notna(best_daily_idx) else pd.Series()
        
        df_normalized = df.copy()
        metrics_to_normalize = ['total_revenue', 'revenue_per_day', 'revenue_per_transaction', 
                               'product_variety', 'consistency_score', 'active_hours']
        
        for metric in metrics_to_normalize:
            max_val = df[metric].max()
            if max_val > 0:
                df_normalized[f'{metric}_normalized'] = (df[metric] / max_val) * 100
            else:
                df_normalized[f'{metric}_normalized'] = 0
        
        key_insights = {}
        if not best_revenue.empty:
            key_insights['highest_revenue'] = {
                'store_no': best_revenue['store_no'],
                'store_id': int(best_revenue['store_id']),
                'revenue': float(best_revenue['total_revenue']),
                'concept': best_revenue['concept']
            }
        # Similar for others...
        if not most_consistent.empty:
            key_insights['most_consistent'] = {
                'store_no': most_consistent['store_no'],
                'store_id': int(most_consistent['store_id']),
                'consistency_score': float(most_consistent['consistency_score']),
                'concept': most_consistent['concept']
            }
        if not highest_variety.empty:
            key_insights['most_variety'] = {
                'store_no': highest_variety['store_no'],
                'store_id': int(highest_variety['store_id']),
                'product_variety': int(highest_variety['product_variety']),
                'concept': highest_variety['concept']
            }
        if not best_daily.empty:
            key_insights['best_daily_avg'] = {
                'store_no': best_daily['store_no'],
                'store_id': int(best_daily['store_id']),
                'daily_average': float(best_daily['revenue_per_day']),
                'concept': best_daily['concept']
            }
        
        # Add KPI Cards to key_insights
        if not highest_rev_df.empty:
            highest_rev_row = highest_rev_df.iloc[0]
            key_insights['kpi_highest_revenue'] = {
                'store_name': highest_rev_row['store_name'],
                'concept': highest_rev_row['concept'],
                'maximum_transaction_amount': float(highest_rev_row['maximum_transaction_amount'])
            }
        
        if not most_variety_df.empty:
            most_variety_row = most_variety_df.iloc[0]
            key_insights['kpi_most_variety'] = {
                'store_name': most_variety_row['store_name'],
                'concept': most_variety_row['concept'],
                'product_variety_count': int(most_variety_row['product_variety_count'])
            }
        
        if not best_daily_df.empty:
            best_daily_row = best_daily_df.iloc[0]
            key_insights['kpi_best_daily'] = {
                'store_name': best_daily_row['store_name'],
                'concept': best_daily_row['concept'],
                'daily_revenue': float(best_daily_row['daily_revenue'])
            }
        
        result = {
            'store_metrics': df.to_dict('records'),
            'normalized_metrics': df_normalized.to_dict('records'),
            'key_insights': key_insights,
            'summary': {
                'total_stores': len(df),
                'avg_consistency': float(df['consistency_score'].mean()),
                'total_revenue': float(df['total_revenue'].sum()),
                'avg_product_variety': float(df['product_variety'].mean())
            }
        }
        
        logger.info("Shop insights generated successfully")
        return result
        
    except Exception as e:
        logger.error(f"Error generating shop insights: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise


def get_concept_analysis(db_manager, filters=None):
    """Analyze performance by concept/brand"""
    try:
        logger.info("Performing concept analysis...")
        
        # Updated Performance by Concept query
        base_query = """
            SELECT 
                s.concept AS Concept,
                COUNT(DISTINCT s.store_id) as store_count,
                ABS(SUM(t.net_amount)) as total_revenue,
                AVG(ABS(t.net_amount)) as avg_transaction_value,
                COUNT(DISTINCT t.transaction_no) as total_transactions,
                SUM(t.quantity) as total_quantity,
                COUNT(DISTINCT t.transaction_date) as active_days
            FROM stores s 
            JOIN transactions t ON s.store_id = t.store_id
        """
        
        conditions = []
        params = {}
        
        if filters and filters.get('shops') and len(filters['shops']) > 0:
            placeholders = ','.join([f':shop_{i}' for i in range(len(filters['shops']))])
            conditions.append(f"s.store_name IN ({placeholders})")
            for i, shop in enumerate(filters['shops']):
                params[f'shop_{i}'] = shop
        
        if filters and filters.get('categories') and len(filters['categories']) > 0:
            base_query += " JOIN products p ON t.product_id = p.product_id JOIN categories c ON p.category_id = c.category_id"
            placeholders = ','.join([f':category_{i}' for i in range(len(filters['categories']))])
            conditions.append(f"c.category_name IN ({placeholders})")
            for i, category in enumerate(filters['categories']):
                params[f'category_{i}'] = category
        
        if filters and filters.get('start_date'):
            conditions.append("t.transaction_date >= :start_date")
            params['start_date'] = filters['start_date']
        
        if filters and filters.get('end_date'):
            conditions.append("t.transaction_date <= :end_date")
            params['end_date'] = filters['end_date']
        
        if conditions:
            query = base_query + " WHERE " + " AND ".join(conditions)
        else:
            query = base_query
        
        query += " GROUP BY s.concept ORDER BY total_revenue DESC"
        
        df = db_manager.execute_query(query, params)
        
        if df.empty:
            return {'concept_performance': []}
        
        df['avg_revenue_per_store'] = df['total_revenue'] / df['store_count'].replace(0, 1)
        df['avg_transactions_per_store'] = df['total_transactions'] / df['store_count'].replace(0, 1)
        
        total_revenue = df['total_revenue'].sum()
        df['revenue_share'] = (df['total_revenue'] / total_revenue * 100) if total_revenue > 0 else 0
        
        summary = {
            'total_concepts': len(df),
            'total_revenue': float(total_revenue)
        }
        if not df.empty:
            summary['best_concept'] = df.loc[df['total_revenue'].idxmax(), 'Concept']
            summary['most_stores'] = df.loc[df['store_count'].idxmax(), 'Concept']
        
        result = {
            'concept_performance': df.to_dict('records'),
            'summary': summary
        }
        
        logger.info("Concept analysis completed")
        return result
        
    except Exception as e:
        logger.error(f"Error in concept analysis: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise


def get_shop_list(db_manager):
    """Get list of all stores with basic info"""
    try:
        logger.info("Fetching shop list...")
        
        query = """
            SELECT 
                s.store_id,
                s.store_name,
                s.concept,
                COUNT(DISTINCT t.transaction_date) as active_days,
                ABS(COALESCE(SUM(t.net_amount), 0)) as total_revenue
            FROM stores s
            LEFT JOIN transactions t ON s.store_id = t.store_id
            GROUP BY s.store_id, s.store_name, s.concept
            ORDER BY total_revenue DESC
        """
        
        df = db_manager.execute_query(query, {})
        
        result = {
            'stores': df.to_dict('records') if not df.empty else [],
            'total_stores': len(df)
        }
        
        logger.info(f"Retrieved {len(df)} stores")
        return result
        
    except Exception as e:
        logger.error(f"Error fetching shop list: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise

def get_shop_export(db_manager, filters=None, export_type='all', export_params=None):
    """Export shop transaction data based on export type and filters"""
    try:
        logger.info(f"Exporting shop transaction data: type={export_type}")
        
        if export_params is None:
            export_params = {}
        
        relevant_store_ids = []
        
        # Determine relevant store_ids based on export_type
        if export_type == 'specific_store':
            store_id = export_params.get('store_id')
            if store_id:
                relevant_store_ids = [int(store_id)]
        
        elif export_type in ['top_performers', 'low_performers', 'average_performers']:
            performers_result = get_shop_performers(db_manager, filters)
            if export_type == 'top_performers':
                relevant_store_ids = [int(p['store_id']) for p in performers_result.get('high_performers', [])]
            elif export_type == 'low_performers':
                relevant_store_ids = [int(p['store_id']) for p in performers_result.get('low_performers', [])]
            elif export_type == 'average_performers':
                relevant_store_ids = [int(p['store_id']) for p in performers_result.get('average_performers', [])]
        
        elif export_type == 'high_variety':
            # Build variety query to get top 10 stores by product variety
            var_base = """
                SELECT 
                    s.store_id,
                    COUNT(DISTINCT p.product_id) AS Product_Variety
                FROM transactions t
                JOIN products p ON t.product_id = p.product_id
                JOIN stores s ON t.store_id = s.store_id
                LEFT JOIN categories c ON p.category_id = c.category_id
            """
            
            var_conditions = []
            var_params = {}
            
            # Apply filters similar to get_shop_preferences
            if filters and filters.get('concepts') and len(filters['concepts']) > 0:
                placeholders = ','.join([f':concept_{i}' for i in range(len(filters['concepts']))])
                var_conditions.append(f"s.concept IN ({placeholders})")
                for i, concept in enumerate(filters['concepts']):
                    var_params[f'concept_{i}'] = concept
            
            if filters and filters.get('shops') and len(filters['shops']) > 0:
                placeholders = ','.join([f':shop_{i}' for i in range(len(filters['shops']))])
                var_conditions.append(f"s.store_name IN ({placeholders})")
                for i, shop in enumerate(filters['shops']):
                    var_params[f'shop_{i}'] = shop
            
            if filters and filters.get('categories') and len(filters['categories']) > 0:
                placeholders = ','.join([f':category_{i}' for i in range(len(filters['categories']))])
                var_conditions.append(f"c.category_name IN ({placeholders})")
                for i, category in enumerate(filters['categories']):
                    var_params[f'category_{i}'] = category
            
            if filters and filters.get('start_date'):
                var_conditions.append("t.transaction_date >= :start_date")
                var_params['start_date'] = filters['start_date']
            
            if filters and filters.get('end_date'):
                var_conditions.append("t.transaction_date <= :end_date")
                var_params['end_date'] = filters['end_date']
            
            if var_conditions:
                var_query = var_base + " WHERE " + " AND ".join(var_conditions)
            else:
                var_query = var_base
            
            var_query += " GROUP BY s.store_id ORDER BY Product_Variety DESC LIMIT 10"
            
            var_df = db_manager.execute_query(var_query, var_params)
            relevant_store_ids = var_df['store_id'].tolist() if not var_df.empty else []
        
        elif export_type == 'all':
            performance_result = get_shop_performance(db_manager, filters)
            relevant_store_ids = [int(p['store_id']) for p in performance_result.get('branch_performance', [])]
        
        # Now query transactions for relevant stores, applying remaining filters
        trans_base = """
            SELECT 
                t.transaction_date,
                t.transaction_no,
                s.store_name,
                s.concept,
                p.product_name,
                COALESCE(c.category_name, 'Unknown') AS category_name,
                t.quantity,
                t.net_amount
            FROM transactions t
            INNER JOIN stores s ON t.store_id = s.store_id
            LEFT JOIN products p ON t.product_id = p.product_id
            LEFT JOIN categories c ON p.category_id = c.category_id
        """
        
        conditions = []
        params = {}
        
        # Apply date and category filters
        if filters and filters.get('start_date'):
            conditions.append("t.transaction_date >= :start_date")
            params['start_date'] = filters['start_date']
        
        if filters and filters.get('end_date'):
            conditions.append("t.transaction_date <= :end_date")
            params['end_date'] = filters['end_date']
        
        if filters and filters.get('categories') and len(filters['categories']) > 0:
            placeholders = ','.join([f':category_{i}' for i in range(len(filters['categories']))])
            conditions.append(f"c.category_name IN ({placeholders})")
            for i, category in enumerate(filters['categories']):
                params[f'category_{i}'] = category
        
        # Apply store_id filter
        if relevant_store_ids:
            placeholders = ','.join([f':store_{i}' for i in range(len(relevant_store_ids))])
            conditions.append(f"t.store_id IN ({placeholders})")
            for i, sid in enumerate(relevant_store_ids):
                params[f'store_{i}'] = sid
        
        where_clause = " WHERE " + " AND ".join(conditions) if conditions else ""
        query = trans_base + where_clause + " ORDER BY t.transaction_date DESC, s.store_name, t.transaction_no"
        
        df = db_manager.execute_query(query, params)
        
        if df.empty:
            csv_content = "No data available for export.\n"
        else:
            # Ensure date column is properly formatted if needed
            if 'transaction_date' in df.columns:
                df['transaction_date'] = pd.to_datetime(df['transaction_date']).dt.strftime('%Y-%m-%d %H:%M:%S')
            
            csv_buffer = io.StringIO()
            df.to_csv(csv_buffer, index=False)
            csv_content = csv_buffer.getvalue()
        
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        filename = f"shop_transactions_{export_type}_{timestamp}.csv"
        
        logger.info(f"Shop export completed: {len(relevant_store_ids)} stores, {len(df)} transactions")
        return {
            'csv': csv_content,
            'filename': filename
        }
        
    except Exception as e:
        logger.error(f"Error in shop export: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise

def get_outlet_performance_export(db_manager, filters=None):
    """Export all outlet performance metrics with formatted values for download"""
    try:
        logger.info("Exporting all outlet performance metrics...")
        
        base_query = """
            SELECT 
                s.store_name AS "Store",
                s.concept AS "Concept",
                CONCAT(FORMAT(ABS(SUM(t.net_amount)) / 1000000, 1), 'M') AS "Total Revenue",
                FORMAT(COUNT(DISTINCT t.transaction_no), 0) AS "Transactions",
                COUNT(DISTINCT t.transaction_date) AS "Active Days",
                COUNT(DISTINCT p.product_id) AS "Product Variety",
                CONCAT(FORMAT(ABS(SUM(t.net_amount)) / COUNT(DISTINCT t.transaction_date) / 1000, 1), 'K') AS "Daily Avg",
                CONCAT(FORMAT(ABS(SUM(t.net_amount)) / COUNT(DISTINCT t.transaction_no), 0), '') AS "Per Transaction"
            FROM stores s 
            JOIN transactions t ON s.store_id = t.store_id 
            JOIN products p ON t.product_id = p.product_id
        """
        
        conditions = []
        params = {}
        
        if filters and filters.get('concepts') and len(filters['concepts']) > 0:
            placeholders = ','.join([f':concept_{i}' for i in range(len(filters['concepts']))])
            conditions.append(f"s.concept IN ({placeholders})")
            for i, concept in enumerate(filters['concepts']):
                params[f'concept_{i}'] = concept
        
        if filters and filters.get('shops') and len(filters['shops']) > 0:
            placeholders = ','.join([f':shop_{i}' for i in range(len(filters['shops']))])
            conditions.append(f"s.store_name IN ({placeholders})")
            for i, shop in enumerate(filters['shops']):
                params[f'shop_{i}'] = shop
        
        if filters and filters.get('categories') and len(filters['categories']) > 0:
            base_query += " JOIN categories c ON p.category_id = c.category_id"
            placeholders = ','.join([f':category_{i}' for i in range(len(filters['categories']))])
            conditions.append(f"c.category_name IN ({placeholders})")
            for i, category in enumerate(filters['categories']):
                params[f'category_{i}'] = category
        
        if filters and filters.get('start_date'):
            conditions.append("t.transaction_date >= :start_date")
            params['start_date'] = filters['start_date']
        
        if filters and filters.get('end_date'):
            conditions.append("t.transaction_date <= :end_date")
            params['end_date'] = filters['end_date']
        
        if conditions:
            query = base_query + " WHERE " + " AND ".join(conditions)
        else:
            query = base_query
        
        query += " GROUP BY s.store_id, s.store_name, s.concept ORDER BY ABS(SUM(t.net_amount)) DESC"
        
        df = db_manager.execute_query(query, params)
        
        if df.empty:
            csv_content = "No data available for export.\n"
        else:
            csv_buffer = io.StringIO()
            df.to_csv(csv_buffer, index=False)
            csv_content = csv_buffer.getvalue()
        
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        filename = f"outlet_performance_{timestamp}.csv"
        
        logger.info(f"Outlet performance export completed: {len(df)} outlets")
        return {
            'csv': csv_content,
            'filename': filename
        }
        
    except Exception as e:
        logger.error(f"Error in outlet performance export: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise

def get_concept_export(db_manager, filters=None):
    """Export concept-wise performance metrics by category and product"""
    try:
        logger.info("Exporting concept performance metrics by category and product...")
        
        base_query = """
            SELECT 
                s.concept AS "Concept",
                c.category_name AS "Category",
                p.product_name AS "Product",
                CONCAT(FORMAT(ABS(SUM(t.net_amount)) / 1000000, 1), 'M') AS "Total Revenue"
            FROM stores s 
            JOIN transactions t ON s.store_id = t.store_id 
            JOIN products p ON t.product_id = p.product_id
            JOIN categories c ON p.category_id = c.category_id
        """
        
        conditions = []
        params = {}
        
        if filters and filters.get('concepts') and len(filters['concepts']) > 0:
            placeholders = ','.join([f':concept_{i}' for i in range(len(filters['concepts']))])
            conditions.append(f"s.concept IN ({placeholders})")
            for i, concept in enumerate(filters['concepts']):
                params[f'concept_{i}'] = concept
        
        if filters and filters.get('categories') and len(filters['categories']) > 0:
            placeholders = ','.join([f':category_{i}' for i in range(len(filters['categories']))])
            conditions.append(f"c.category_name IN ({placeholders})")
            for i, category in enumerate(filters['categories']):
                params[f'category_{i}'] = category
        
        if filters and filters.get('start_date'):
            conditions.append("t.transaction_date >= :start_date")
            params['start_date'] = filters['start_date']
        
        if filters and filters.get('end_date'):
            conditions.append("t.transaction_date <= :end_date")
            params['end_date'] = filters['end_date']
        
        if conditions:
            query = base_query + " WHERE " + " AND ".join(conditions)
        else:
            query = base_query
        
        query += " GROUP BY s.concept, c.category_id, c.category_name, p.product_id, p.product_name ORDER BY ABS(SUM(t.net_amount)) DESC"
        
        df = db_manager.execute_query(query, params)
        
        if df.empty:
            csv_content = "No data available for export.\n"
        else:
            csv_buffer = io.StringIO()
            df.to_csv(csv_buffer, index=False)
            csv_content = csv_buffer.getvalue()
        
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        filename = f"concept_performance_{timestamp}.csv"
        
        logger.info(f"Concept export completed: {len(df)} rows")
        return {
            'csv': csv_content,
            'filename': filename
        }
        
    except Exception as e:
        logger.error(f"Error in concept export: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise

def get_shop_level_export(db_manager, filters=None):
    """Export shop level analysis transaction details"""
    try:
        logger.info("Exporting shop level analysis data...")
        
        base_query = """
            SELECT
                t.transaction_date AS "date",
                s.concept,
                s.store_name AS "store",
                c.category_name,
                p.product_name,
                t.quantity AS "qty",
                t.net_amount
            FROM
                transactions t
            JOIN
                stores s ON t.store_id = s.store_id
            JOIN
                products p ON t.product_id = p.product_id
            JOIN
                categories c ON p.category_id = c.category_id
        """
        
        conditions = []
        params = {}
        
        if filters and filters.get('concepts') and len(filters['concepts']) > 0:
            placeholders = ','.join([f':concept_{i}' for i in range(len(filters['concepts']))])
            conditions.append(f"s.concept IN ({placeholders})")
            for i, concept in enumerate(filters['concepts']):
                params[f'concept_{i}'] = concept
        
        if filters and filters.get('shops') and len(filters['shops']) > 0:
            placeholders = ','.join([f':shop_{i}' for i in range(len(filters['shops']))])
            conditions.append(f"s.store_name IN ({placeholders})")
            for i, shop in enumerate(filters['shops']):
                params[f'shop_{i}'] = shop
        
        if filters and filters.get('categories') and len(filters['categories']) > 0:
            placeholders = ','.join([f':category_{i}' for i in range(len(filters['categories']))])
            conditions.append(f"c.category_name IN ({placeholders})")
            for i, category in enumerate(filters['categories']):
                params[f'category_{i}'] = category
        
        if filters and filters.get('start_date'):
            conditions.append("t.transaction_date >= :start_date")
            params['start_date'] = filters['start_date']
        
        if filters and filters.get('end_date'):
            conditions.append("t.transaction_date <= :end_date")
            params['end_date'] = filters['end_date']
        
        if conditions:
            query = base_query + " WHERE " + " AND ".join(conditions)
        else:
            query = base_query
        
        query += " ORDER BY t.transaction_date DESC, t.net_amount DESC"
        
        df = db_manager.execute_query(query, params)
        
        if df.empty:
            csv_content = "No data available for export.\n"
        else:
            # Format date column
            if 'date' in df.columns:
                df['date'] = pd.to_datetime(df['date']).dt.strftime('%Y-%m-%d %H:%M:%S')
            
            csv_buffer = io.StringIO()
            df.to_csv(csv_buffer, index=False)
            csv_content = csv_buffer.getvalue()
        
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        filename = f"shop_level_analysis_{timestamp}.csv"
        
        logger.info(f"Shop level export completed: {len(df)} rows")
        return {
            'csv': csv_content,
            'filename': filename
        }
        
    except Exception as e:
        logger.error(f"Error in shop level export: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise