import logging
import pandas as pd
from datetime import datetime

logger = logging.getLogger(__name__)


def get_time_series_data(db_manager, filters=None):
    """Perform time-series analysis with database aggregation - UPDATED for month consistency and YoY integration"""
    try:
        logger.info("Performing time-series analysis...")
        
        conditions = []
        params = {}
        
        join_stores = False
        join_products = False
        
        if filters and filters.get('concepts') and len(filters['concepts']) > 0:
            join_stores = True
            placeholders = ','.join([f':concept_{i}' for i in range(len(filters['concepts']))])
            conditions.append(f"s.concept IN ({placeholders})")
            for i, concept in enumerate(filters['concepts']):
                params[f'concept_{i}'] = concept
        
        if filters and filters.get('shops') and len(filters['shops']) > 0:
            join_stores = True
            # UPDATED: Use DatabaseManager-style shop extraction in conditions
            shop_conditions = []
            for i, shop in enumerate(filters['shops']):
                shop_conditions.append(f"(s.store_name = :shop_exact_{i} OR s.store_name = :shop_prefixed_{i})")
                params[f'shop_exact_{i}'] = str(shop)
                params[f'shop_prefixed_{i}'] = f"Shop {shop}"
            conditions.append(f"({' OR '.join(shop_conditions)})")
        
        if filters and filters.get('categories') and len(filters['categories']) > 0:
            join_products = True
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
        
        where_clause = " WHERE " + " AND ".join(conditions) if conditions else ""
        
        # Common FROM clause parts
        stores_join = " INNER JOIN stores s ON t.store_id = s.store_id" if join_stores else ""
        products_join = " JOIN products p ON t.product_id = p.product_id JOIN categories c ON p.category_id = c.category_id" if join_products else ""
        
        # Daily sales
        daily_from = f"FROM transactions t{stores_join}{products_join}"
        daily_base = f"""
            SELECT 
                DATE_FORMAT(t.transaction_date, '%d-%m-%Y') AS date,
                ABS(SUM(t.net_amount)) AS total_revenue
            {daily_from}
        """
        daily_query = daily_base + where_clause
        daily_query += " GROUP BY t.transaction_date ORDER BY t.transaction_date"
        daily_df = db_manager.execute_query(daily_query, params)
        
        if not daily_df.empty:
            daily_df['date'] = daily_df['date'].astype(str)
        
        # Monthly sales - UPDATED: Monthly Revenue by year with year included in SELECT
        monthly_from = f"FROM transactions t{stores_join}{products_join}"
        monthly_base = f"""
            SELECT 
                YEAR(t.transaction_date) AS year,
                MONTHNAME(t.transaction_date) AS month_name,
                MONTH(t.transaction_date) AS monthnumber,
                ABS(SUM(t.net_amount)) AS total_revenue
            {monthly_from}
        """
        monthly_query = monthly_base + where_clause
        monthly_query += " GROUP BY YEAR(t.transaction_date), MONTH(t.transaction_date) ORDER BY YEAR(t.transaction_date), monthnumber"
        monthly_df = db_manager.execute_query(monthly_query, params)
        
        # UPDATED: Weekly pattern - Added MIN(t.transaction_date) AS min_date and MAX(t.transaction_date) AS max_date for recent date + range in tooltip
        weekly_from = f"FROM transactions t{stores_join}{products_join}"
        weekly_base = f"""
            SELECT 
                DAYNAME(t.transaction_date) AS weekday,
                ABS(SUM(t.net_amount)) AS total_revenue,
                MIN(t.transaction_date) AS min_date,  -- Earliest date for this weekday
                MAX(t.transaction_date) AS max_date   -- Latest/recent date for this weekday
            {weekly_from}
        """
        weekly_query = weekly_base + where_clause
        weekly_query += """
            GROUP BY DAYOFWEEK(t.transaction_date) 
            ORDER BY 
                CASE 
                    WHEN DAYNAME(t.transaction_date) = 'Sunday' THEN 1
                    WHEN DAYNAME(t.transaction_date) = 'Monday' THEN 2
                    WHEN DAYNAME(t.transaction_date) = 'Tuesday' THEN 3
                    WHEN DAYNAME(t.transaction_date) = 'Wednesday' THEN 4
                    WHEN DAYNAME(t.transaction_date) = 'Thursday' THEN 5
                    WHEN DAYNAME(t.transaction_date) = 'Friday' THEN 6
                    WHEN DAYNAME(t.transaction_date) = 'Saturday' THEN 7
                END
        """
        weekly_df = db_manager.execute_query(weekly_query, params)
        
        if not weekly_df.empty:
            weekly_df['weekday'] = weekly_df['weekday'].str.strip()
            weekly_df['day_type'] = weekly_df['weekday'].apply(
                lambda x: 'Weekend' if x in ['Saturday', 'Sunday'] else 'Weekday'
            )
            # Ensure dates are strings for frontend
            weekly_df['min_date'] = weekly_df['min_date'].astype(str)
            weekly_df['max_date'] = weekly_df['max_date'].astype(str)
        
        # Best day
        best_day_from = f"FROM transactions t{stores_join}{products_join}"
        best_day_base = f"""
            SELECT 
                CONCAT(
                    UPPER(DAYNAME(t.transaction_date)), 
                    ' - ', 
                    FORMAT(ABS(SUM(t.net_amount)), 0)
                ) AS highest_revenue_day
            {best_day_from}
        """
        best_day_query = best_day_base + where_clause
        best_day_query += " GROUP BY DAYNAME(t.transaction_date) ORDER BY ABS(SUM(t.net_amount)) DESC LIMIT 1"
        best_day_df = db_manager.execute_query(best_day_query, params)
        
        # Weakest day
        weakest_day_from = f"FROM transactions t{stores_join}{products_join}"
        weakest_day_base = f"""
            SELECT 
                CONCAT(
                    UPPER(DAYNAME(t.transaction_date)), 
                    ' - ', 
                    FORMAT(ABS(SUM(t.net_amount)), 0)
                ) AS lowest_revenue_day
            {weakest_day_from}
        """
        weakest_day_query = weakest_day_base + where_clause
        weakest_day_query += " GROUP BY DAYNAME(t.transaction_date) ORDER BY ABS(SUM(t.net_amount)) ASC LIMIT 1"
        weakest_day_df = db_manager.execute_query(weakest_day_query, params)
        
        # Weekday vs Weekend comparison
        total_rev_from = f"FROM transactions t{stores_join}{products_join}"
        total_rev_query = f"SELECT ABS(SUM(t.net_amount)) AS total {total_rev_from} {where_clause}"
        total_rev_df = db_manager.execute_query(total_rev_query, params)
        total_rev = float(total_rev_df['total'].iloc[0]) if not total_rev_df.empty and len(total_rev_df) > 0 else 0
        
        ww_from = f"FROM transactions t{stores_join}{products_join}"
        weekday_weekend_base = f"""
            SELECT 
                CASE 
                    WHEN DAYNAME(t.transaction_date) IN ('Saturday', 'Sunday') THEN 'WEEKEND'
                    ELSE 'WEEKDAY'
                END AS day_type,
                ABS(SUM(t.net_amount)) AS total_revenue
            {ww_from}
        """
        weekday_weekend_query = weekday_weekend_base + where_clause
        weekday_weekend_query += """
            GROUP BY 
                CASE 
                    WHEN DAYNAME(t.transaction_date) IN ('Saturday', 'Sunday') THEN 'WEEKEND'
                    ELSE 'WEEKDAY'
                END
            ORDER BY total_revenue DESC
        """
        weekday_weekend_df = db_manager.execute_query(weekday_weekend_query, params)
        
        if not weekday_weekend_df.empty and total_rev > 0:
            weekday_weekend_df['percentage'] = round((weekday_weekend_df['total_revenue'] / total_rev * 100), 2)
        else:
            weekday_weekend_df['percentage'] = 0
        
        # Seasonal revenue
        seasonal_from = f"FROM transactions t{stores_join}{products_join}"
        seasonal_base = f"""
            SELECT 
                t.season,
                ABS(SUM(t.net_amount)) AS total_revenue
            {seasonal_from}
        """
        seasonal_query = seasonal_base + where_clause
        if ' WHERE ' not in seasonal_query:
            seasonal_query += ' WHERE t.season IS NOT NULL'
        else:
            seasonal_query += ' AND t.season IS NOT NULL'
        seasonal_query += """
            GROUP BY t.season
            ORDER BY 
                CASE t.season
                    WHEN 'Spring' THEN 1
                    WHEN 'Summer' THEN 2
                    WHEN 'Rainy' THEN 3
                    WHEN 'Autumn' THEN 4
                    WHEN 'Winter' THEN 5
                    ELSE 6
                END
        """
        seasonal_df = db_manager.execute_query(seasonal_query, params)
        
        # Best season
        best_season_base = f"""
            SELECT 
                t.season,
                ABS(SUM(t.net_amount)) AS total_revenue
            {seasonal_from}
        """
        best_season_query = best_season_base + where_clause
        if ' WHERE ' not in best_season_query:
            best_season_query += ' WHERE t.season IS NOT NULL'
        else:
            best_season_query += ' AND t.season IS NOT NULL'
        best_season_query += " GROUP BY t.season ORDER BY total_revenue DESC LIMIT 1"
        best_season_df = db_manager.execute_query(best_season_query, params)
        
        # Weakest season
        weakest_season_base = f"""
            SELECT 
                t.season,
                ABS(SUM(t.net_amount)) AS total_revenue
            {seasonal_from}
        """
        weakest_season_query = weakest_season_base + where_clause
        if ' WHERE ' not in weakest_season_query:
            weakest_season_query += ' WHERE t.season IS NOT NULL'
        else:
            weakest_season_query += ' AND t.season IS NOT NULL'
        weakest_season_query += " GROUP BY t.season ORDER BY total_revenue ASC LIMIT 1"
        weakest_season_df = db_manager.execute_query(weakest_season_query, params)
        
        # Avg seasonal revenue
        avg_seasonal_base = f"""
            SELECT 
                ROUND(ABS(SUM(t.net_amount)) / COUNT(DISTINCT t.season), 2) AS average_revenue_per_season
            {seasonal_from}
        """
        avg_seasonal_query = avg_seasonal_base + where_clause
        if ' WHERE ' not in avg_seasonal_query:
            avg_seasonal_query += ' WHERE t.season IS NOT NULL'
        else:
            avg_seasonal_query += ' AND t.season IS NOT NULL'
        avg_seasonal_df = db_manager.execute_query(avg_seasonal_query, params)
        
        # Holiday revenue
        holiday_stores_join = " INNER JOIN stores s ON t.store_id = s.store_id" if join_stores else ""
        holiday_products_join = " JOIN products p ON t.product_id = p.product_id JOIN categories c ON p.category_id = c.category_id" if join_products else ""
        holiday_from = f"FROM holidays h JOIN transactions t ON h.holiday_date = t.transaction_date{holiday_stores_join}{holiday_products_join}"
        holiday_base = f"""
            SELECT 
                h.holiday_date AS date,
                h.holiday_name,
                ABS(SUM(t.net_amount)) AS total_revenue
            {holiday_from}
        """
        holiday_query = holiday_base + where_clause
        holiday_query += " GROUP BY h.holiday_date, h.holiday_name ORDER BY total_revenue"
        holiday_df = db_manager.execute_query(holiday_query, params)
        
        # Quarterly revenue
        quarterly_from = f"FROM transactions t{stores_join}{products_join}"
        quarterly_base = f"""
            SELECT 
                QUARTER(t.transaction_date) AS quarter,
                ABS(SUM(t.net_amount)) AS total_revenue
            {quarterly_from}
        """
        quarterly_query = quarterly_base + where_clause
        quarterly_query += " GROUP BY QUARTER(t.transaction_date), YEAR(t.transaction_date) ORDER BY YEAR(t.transaction_date), quarter"
        quarterly_df = db_manager.execute_query(quarterly_query, params)

        # YoY Growth - Now always called
        yoy_growth = calculate_yoy_growth(db_manager, filters)
        
        result = {
            'daily_sales': daily_df.to_dict('records') if not daily_df.empty else [],
            'monthly_sales': monthly_df.to_dict('records') if not monthly_df.empty else [],
            'weekly_pattern': weekly_df.to_dict('records') if not weekly_df.empty else [],
            'best_day': best_day_df.to_dict('records') if not best_day_df.empty else [],
            'weakest_day': weakest_day_df.to_dict('records') if not weakest_day_df.empty else [],
            'weekday_weekend': weekday_weekend_df.to_dict('records') if not weekday_weekend_df.empty else [],
            'seasonal_revenue': seasonal_df.to_dict('records') if not seasonal_df.empty else [],
            'best_season': best_season_df.to_dict('records') if not best_season_df.empty else [],
            'weakest_season': weakest_season_df.to_dict('records') if not weakest_season_df.empty else [],
            'avg_seasonal_revenue': avg_seasonal_df.to_dict('records') if not avg_seasonal_df.empty else [],
            'holiday_revenue': holiday_df.to_dict('records') if not holiday_df.empty else [],
            'quarterly_revenue': quarterly_df.to_dict('records') if not quarterly_df.empty else [],
            'yoy_growth': yoy_growth
        }
        
        logger.info("Time-series analysis completed")
        return result
        
    except Exception as e:
        logger.error(f"Error in time-series analysis: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise

def get_seasonal_analysis(db_manager, filters=None):
    """Perform seasonal analysis using database aggregation - UPDATED for consistency"""
    try:
        logger.info("Performing seasonal analysis...")
        
        conditions = []
        params = {}
        
        join_stores = False
        join_products = False
        
        if filters and filters.get('concepts') and len(filters['concepts']) > 0:
            join_stores = True
            placeholders = ','.join([f':concept_{i}' for i in range(len(filters['concepts']))])
            conditions.append(f"s.concept IN ({placeholders})")
            for i, concept in enumerate(filters['concepts']):
                params[f'concept_{i}'] = concept
        
        if filters and filters.get('shops') and len(filters['shops']) > 0:
            join_stores = True
            shop_conditions = []
            for i, shop in enumerate(filters['shops']):
                shop_conditions.append(f"(s.store_name = :shop_exact_{i} OR s.store_name = :shop_prefixed_{i})")
                params[f'shop_exact_{i}'] = str(shop)
                params[f'shop_prefixed_{i}'] = f"Shop {shop}"
            conditions.append(f"({' OR '.join(shop_conditions)})")
        
        if filters and filters.get('categories') and len(filters['categories']) > 0:
            join_products = True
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
        
        where_clause = " WHERE " + " AND ".join(conditions) if conditions else ""
        
        stores_join = " INNER JOIN stores s ON t.store_id = s.store_id" if join_stores else ""
        products_join = " INNER JOIN products p ON t.product_id = p.product_id INNER JOIN categories c ON p.category_id = c.category_id" if join_products else ""
        
        base_query = f"""
            SELECT 
                t.season,
                YEAR(t.transaction_date) as year,
                ABS(SUM(t.net_amount)) as total_revenue,
                AVG(ABS(t.net_amount)) as avg_revenue,
                COUNT(*) as transactions,
                COUNT(DISTINCT DATE(t.transaction_date)) as active_days
            FROM transactions t{stores_join}{products_join}
        """
        
        query = base_query + where_clause
        if ' WHERE ' not in query:
            query += ' WHERE t.season IS NOT NULL'
        else:
            query += ' AND t.season IS NOT NULL'
        query += " GROUP BY t.season, YEAR(t.transaction_date) ORDER BY year, t.season"
        
        df = db_manager.execute_query(query, params)
        
        result = {
            'seasonal_stats': df.to_dict('records') if not df.empty else []
        }
        
        logger.info("Seasonal analysis completed")
        return result
        
    except Exception as e:
        logger.error(f"Error in seasonal analysis: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise


def calculate_yoy_growth(db_manager, filters=None):
    """Calculate year-over-year growth - UPDATED for shop filtering consistency"""
    try:
        conditions = []
        params = {}
        
        join_stores = False
        join_products = False
        
        if filters and filters.get('concepts') and len(filters['concepts']) > 0:
            join_stores = True
            placeholders = ','.join([f':concept_{i}' for i in range(len(filters['concepts']))])
            conditions.append(f"s.concept IN ({placeholders})")
            for i, concept in enumerate(filters['concepts']):
                params[f'concept_{i}'] = concept
        
        if filters and filters.get('shops') and len(filters['shops']) > 0:
            join_stores = True
            shop_conditions = []
            for i, shop in enumerate(filters['shops']):
                shop_conditions.append(f"(s.store_name = :shop_exact_{i} OR s.store_name = :shop_prefixed_{i})")
                params[f'shop_exact_{i}'] = str(shop)
                params[f'shop_prefixed_{i}'] = f"Shop {shop}"
            conditions.append(f"({' OR '.join(shop_conditions)})")
        
        if filters and filters.get('categories') and len(filters['categories']) > 0:
            join_products = True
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
        
        where_clause = " WHERE " + " AND ".join(conditions) if conditions else ""
        
        stores_join = " INNER JOIN stores s ON t.store_id = s.store_id" if join_stores else ""
        products_join = " JOIN products p ON t.product_id = p.product_id JOIN categories c ON p.category_id = c.category_id" if join_products else ""
        
        base_query = f"""
            SELECT 
                YEAR(t.transaction_date) as year,
                ABS(SUM(t.net_amount)) as revenue
            FROM transactions t{stores_join}{products_join}
        """
        
        query = base_query + where_clause
        query += " GROUP BY YEAR(t.transaction_date) ORDER BY year DESC LIMIT 2"
        
        df = db_manager.execute_query(query, params)
        
        if len(df) < 2:
            return {'has_data': False, 'message': 'Insufficient data for YoY calculation'}
        
        current_year_revenue = float(df.iloc[0]['revenue'])
        previous_year_revenue = float(df.iloc[1]['revenue'])
        
        if previous_year_revenue > 0:
            growth = ((current_year_revenue - previous_year_revenue) / previous_year_revenue * 100)
            return {
                'has_data': True,
                'growth': float(growth),
                'current_year': int(df.iloc[0]['year']),
                'previous_year': int(df.iloc[1]['year']),
                'current_revenue': current_year_revenue,
                'previous_revenue': previous_year_revenue
            }
        
        return {'has_data': False, 'message': 'Previous year revenue is zero'}
        
    except Exception as e:
        logger.error(f"Error calculating YoY growth: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return {'has_data': False, 'error': str(e)}


def get_full_export_data(db_manager, filters=None, export_type='all'):
    """
    Fetch full transaction-level export data joined with stores, products, and categories.
    Columns include all key transaction details and metadata. - UPDATED for shop extraction
    """

    try:
        logger.info(f"Fetching full export data (joined tables) for type: {export_type}")

        conditions = []
        params = {}

        # --- Apply filters ---
        if filters and filters.get('concepts'):
            placeholders = ','.join([f':concept_{i}' for i in range(len(filters['concepts']))])
            conditions.append(f"s.concept IN ({placeholders})")
            for i, concept in enumerate(filters['concepts']):
                params[f'concept_{i}'] = concept

        if filters and filters.get('shops'):
            shop_conditions = []
            for i, shop in enumerate(filters['shops']):
                shop_conditions.append(f"(s.store_name = :shop_exact_{i} OR s.store_name = :shop_prefixed_{i})")
                params[f'shop_exact_{i}'] = str(shop)
                params[f'shop_prefixed_{i}'] = f"Shop {shop}"
            conditions.append(f"({' OR '.join(shop_conditions)})")

        if filters and filters.get('categories'):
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

        where_clause = " WHERE " + " AND ".join(conditions) if conditions else ""

        # --- Always join all key tables ---
        base_query = f"""
            SELECT 
                t.*,
                CASE 
                    WHEN s.store_name LIKE 'Shop %' THEN TRIM(SUBSTRING(s.store_name FROM 6))
                    ELSE s.store_name 
                END AS store_identifier,
                s.concept,
                p.product_name,
                c.category_name
            FROM 
                transactions t
            JOIN 
                stores s ON t.store_id = s.store_id
            JOIN 
                products p ON t.product_id = p.product_id
            JOIN 
                categories c ON p.category_id = c.category_id
        """

        query = base_query + where_clause

        # --- Handle export_type filtering ---
        additional_where = []
        if export_type == 'weekends_only':
            additional_where.append("DAYNAME(t.transaction_date) IN ('Saturday', 'Sunday')")
        elif export_type == 'weekdays_only':
            additional_where.append("DAYNAME(t.transaction_date) NOT IN ('Saturday', 'Sunday')")
        elif export_type == 'holiday_days_only':
            query = query.replace(
                "FROM transactions t",
                "FROM transactions t JOIN holidays h ON DATE(t.transaction_date) = h.holiday_date"
            )
            additional_where.append("h.holiday_name IS NOT NULL")
        elif export_type == 'non_holiday_days':
            query = query.replace(
                "FROM transactions t",
                "FROM transactions t LEFT JOIN holidays h ON DATE(t.transaction_date) = h.holiday_date"
            )
            additional_where.append("h.holiday_name IS NULL")

        if additional_where:
            query += (' AND ' if 'WHERE' in query else ' WHERE ') + ' AND '.join(additional_where)

        query += " ORDER BY t.transaction_date ASC"

        # --- Execute ---
        df = db_manager.execute_query(query, params)

        if not df.empty:
            # Convert dates to strings for JSON serialization if needed
            if 'transaction_date' in df.columns:
                df['transaction_date'] = df['transaction_date'].astype(str)

        logger.info(f"Full export data fetched: {len(df)} rows with all joins.")
        return df

    except Exception as e:
        logger.error(f"Error fetching export data: {e}")
        import traceback
        logger.error(traceback.format_exc())
        raise




def get_complete_time_series_export(db_manager, filters=None):
    """
    Fetch complete time series transaction data with joins for export. - UPDATED for shop extraction
    """
    try:
        logger.info("Fetching complete time series export data")
        
        conditions = []
        params = {}
        
        # Apply filters
        if filters and filters.get('concepts'):
            placeholders = ','.join([f':concept_{i}' for i in range(len(filters['concepts']))])
            conditions.append(f"s.concept IN ({placeholders})")
            for i, concept in enumerate(filters['concepts']):
                params[f'concept_{i}'] = concept
                
        if filters and filters.get('shops'):
            shop_conditions = []
            for i, shop in enumerate(filters['shops']):
                shop_conditions.append(f"(s.store_name = :shop_exact_{i} OR s.store_name = :shop_prefixed_{i})")
                params[f'shop_exact_{i}'] = str(shop)
                params[f'shop_prefixed_{i}'] = f"Shop {shop}"
            conditions.append(f"({' OR '.join(shop_conditions)})")
                
        if filters and filters.get('categories'):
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
        
        where_clause = " WHERE " + " AND ".join(conditions) if conditions else ""
        
        query = f"""
        SELECT 
            t.*,
            s.store_name,
            s.concept,
            p.product_name,
            c.category_name
        FROM 
            transactions t
        JOIN 
            stores s ON t.store_id = s.store_id
        JOIN 
            products p ON t.product_id = p.product_id
        JOIN 
            categories c ON p.category_id = c.category_id
        {where_clause}
        ORDER BY 
            t.transaction_date DESC, 
            t.transaction_time DESC
        """
        
        df = db_manager.execute_query(query, params)
        
        if not df.empty:
            df['transaction_date'] = df['transaction_date'].astype(str)
            df['transaction_time'] = df['transaction_time'].astype(str)
        
        logger.info(f"Complete time series export fetched: {len(df)} rows")
        return df
        
    except Exception as e:
        logger.error(f"Error in complete time series export: {e}")
        import traceback
        logger.error(traceback.format_exc())
        raise