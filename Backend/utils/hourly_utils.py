import logging
import pandas as pd

logger = logging.getLogger(__name__)

def get_hourly_analysis(db_manager, filters=None):
    """Perform hourly/time-of-day analysis using normalized schema"""
    try:
        logger.info("Performing hourly analysis...")

        base_query = """
            SELECT 
                t.hour,
                ABS(SUM(t.net_amount)) as total_revenue,
                AVG(t.net_amount) as avg_revenue,
                COUNT(DISTINCT t.transaction_no) as transactions
            FROM transactions t
            INNER JOIN stores s ON t.store_id = s.store_id
            INNER JOIN products p ON t.product_id = p.product_id
            INNER JOIN categories cat ON p.category_id = cat.category_id
        """

        # Use DatabaseManager's build_filter_query to construct WHERE clause
        query, params = db_manager.build_filter_query(base_query, filters if filters else {})
        query += " GROUP BY t.hour ORDER BY t.hour"

        df = db_manager.execute_query(query, params)

        result = {
            'hourly_stats': df.to_dict('records') if not df.empty else []
        }

        logger.info("Hourly analysis completed")
        return result

    except Exception as e:
        logger.error(f"Error in hourly analysis: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise


def get_complete_hourly_analysis(db_manager, filters=None):
    """Complete hourly analysis with all statistics"""
    try:
        logger.info("Performing complete hourly analysis...")

        base_query = """
            SELECT 
                t.hour,
                COUNT(DISTINCT t.transaction_no) as transactions,
                SUM(t.quantity) as total_quantity,
                AVG(t.quantity) as avg_quantity,
                ABS(SUM(t.net_amount)) as total_revenue,
                AVG(ABS(t.net_amount)) as avg_revenue,
                ABS(MIN(t.net_amount)) as min_revenue,
                MAX(ABS(t.net_amount)) as max_revenue,
                STDDEV(ABS(t.net_amount)) as revenue_stddev,
                t.timeofday as time_period
            FROM transactions t
            INNER JOIN stores s ON t.store_id = s.store_id
            INNER JOIN products p ON t.product_id = p.product_id
            INNER JOIN categories cat ON p.category_id = cat.category_id
        """

        # Use DatabaseManager's build_filter_query
        query, params = db_manager.build_filter_query(base_query, filters if filters else {})
        query += " GROUP BY t.hour, t.timeofday ORDER BY t.hour"

        hourly_stats = db_manager.execute_query(query, params)

        if hourly_stats.empty:
            return {
                'hourly_stats': [],
                'time_period_stats': [],
                'peak_hours_info': {},
                'off_hours_info': {},
                'summary': {},
                'message': 'No data available'
            }

        total_revenue = float(hourly_stats['total_revenue'].sum())
        hourly_stats['revenue_per_transaction'] = hourly_stats['total_revenue'] / hourly_stats['transactions'].replace(0, 1)
        hourly_stats['revenue_per_unit'] = (hourly_stats['total_revenue'] / hourly_stats['total_quantity']).replace([float('inf'), 0], 0).fillna(0)
        hourly_stats['revenue_share'] = (hourly_stats['total_revenue'] / total_revenue * 100)
        hourly_stats['hour_display'] = hourly_stats['hour'].apply(lambda x: f"{int(x):02d}:00")

        # Time period stats (aggregate by timeofday)
        time_period_query = """
            SELECT 
                t.timeofday as time_period,
                COUNT(DISTINCT t.transaction_no) as transactions,
                ABS(SUM(t.net_amount)) as total_revenue,
                ROUND(ABS(SUM(t.net_amount)) / COUNT(DISTINCT t.transaction_no), 2) as revenue_per_transaction
            FROM transactions t
            INNER JOIN stores s ON t.store_id = s.store_id
            INNER JOIN products p ON t.product_id = p.product_id
            INNER JOIN categories cat ON p.category_id = cat.category_id
        """
        time_period_query, time_period_params = db_manager.build_filter_query(time_period_query, filters if filters else {})
        time_period_query += " GROUP BY t.timeofday ORDER BY t.timeofday"

        period_stats = db_manager.execute_query(time_period_query, time_period_params)

        if not period_stats.empty:
            period_stats['revenue_share'] = (period_stats['total_revenue'] / total_revenue * 100).round(2)

        revenue_75th = hourly_stats['total_revenue'].quantile(0.75)
        revenue_median = hourly_stats['total_revenue'].median()

        peak_hours_df = hourly_stats[hourly_stats['total_revenue'] >= revenue_75th]
        off_hours_df = hourly_stats[hourly_stats['total_revenue'] < revenue_median]

        # Safe idxmax
        peak_revenue_idx = hourly_stats['total_revenue'].idxmax()
        peak_txn_idx = hourly_stats['transactions'].idxmax()
        best_efficiency_idx = hourly_stats['revenue_per_transaction'].idxmax()

        peak_revenue_hour = hourly_stats.loc[peak_revenue_idx] if pd.notna(peak_revenue_idx) else pd.Series()
        peak_txn_hour = hourly_stats.loc[peak_txn_idx] if pd.notna(peak_txn_idx) else pd.Series()
        best_efficiency_hour = hourly_stats.loc[best_efficiency_idx] if pd.notna(best_efficiency_idx) else pd.Series()

        peak_info = {
            'peak_revenue_hour': int(peak_revenue_hour['hour']) if not peak_revenue_hour.empty else None,
            'peak_revenue_amount': float(peak_revenue_hour['total_revenue']) if not peak_revenue_hour.empty else 0,
            'peak_transaction_hour': int(peak_txn_hour['hour']) if not peak_txn_hour.empty else None,
            'peak_transaction_count': int(peak_txn_hour['transactions']) if not peak_txn_hour.empty else 0,
            'best_efficiency_hour': int(best_efficiency_hour['hour']) if not best_efficiency_hour.empty else None,
            'best_efficiency_value': float(best_efficiency_hour['revenue_per_transaction']) if not best_efficiency_hour.empty else 0,
            'peak_hours_list': [int(h) for h in peak_hours_df['hour'].tolist()],
            'top_5_hours': [int(h) for h in hourly_stats.nlargest(5, 'total_revenue')['hour'].tolist()]
        }

        off_hours_info = {}
        if not off_hours_df.empty:
            lowest_idx = off_hours_df['total_revenue'].idxmin()
            lowest_hour = off_hours_df.loc[lowest_idx]
            off_hours_info = {
                'lowest_revenue_hour': int(lowest_hour['hour']),
                'lowest_revenue_amount': float(lowest_hour['total_revenue']),
                'off_hours_count': len(off_hours_df),
                'off_hours_list': [int(h) for h in off_hours_df['hour'].tolist()],
                'bottom_5_hours': [int(h) for h in hourly_stats.nsmallest(5, 'total_revenue')['hour'].tolist()],
                'bottom_10_hours_count': len(hourly_stats.nsmallest(10, 'total_revenue'))
            }
        else:
            off_hours_info = {
                'lowest_revenue_hour': None,
                'lowest_revenue_amount': 0,
                'off_hours_count': 0,
                'off_hours_list': [],
                'bottom_5_hours': [],
                'bottom_10_hours_count': 0
            }

        # Active hours query
        active_hours_query = """
            SELECT COUNT(DISTINCT t.hour) AS total_distinct_active_hours
            FROM transactions t
            INNER JOIN stores s ON t.store_id = s.store_id
            INNER JOIN products p ON t.product_id = p.product_id
            INNER JOIN categories cat ON p.category_id = cat.category_id
        """
        active_hours_query, active_hours_params = db_manager.build_filter_query(active_hours_query, filters if filters else {})
        active_hours_result = db_manager.execute_query(active_hours_query, active_hours_params)
        total_active_hours = int(active_hours_result['total_distinct_active_hours'].iloc[0]) if not active_hours_result.empty else 0

        result = {
            'hourly_stats': hourly_stats.to_dict('records'),
            'time_period_stats': period_stats.to_dict('records') if not period_stats.empty else [],
            'peak_hours_info': peak_info,
            'off_hours_info': off_hours_info,
            'summary': {
                'active_hours': total_active_hours,
                'total_revenue': float(total_revenue),
                'avg_hourly_revenue': float(hourly_stats['total_revenue'].mean()),
                'total_transactions': int(hourly_stats['transactions'].sum()),
                'max_transaction': float(hourly_stats['max_revenue'].max()) if 'max_revenue' in hourly_stats else 0
            }
        }

        logger.info("Complete hourly analysis finished")
        return result

    except Exception as e:
        logger.error(f"Error in complete hourly analysis: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise


def export_hourly_data(db_manager, filters=None):
    """Export hourly transaction data filtered by time period"""
    try:
        logger.info("=" * 50)
        logger.info("EXPORT FUNCTION CALLED")
        logger.info(f"Received filters: {filters}")
        logger.info("=" * 50)

        # Base query
        base_query = """
            SELECT 
                s.concept,
                CASE 
                    WHEN s.store_name LIKE 'Shop %' THEN TRIM(SUBSTRING(s.store_name FROM 6))
                    ELSE s.store_name 
                END AS store_name,
                t.hour,
                t.timeofday,
                SUM(t.net_amount) AS total_revenue,
                COUNT(t.transaction_no) AS transaction_count,
                ROUND(SUM(t.net_amount) / COUNT(t.transaction_no), 2) AS revenue_per_transaction
            FROM transactions t
            INNER JOIN stores s ON t.store_id = s.store_id
            INNER JOIN products p ON t.product_id = p.product_id
            INNER JOIN categories cat ON p.category_id = cat.category_id
        """

        # Use DatabaseManager's build_filter_query
        query, params = db_manager.build_filter_query(base_query, filters if filters else {})

        # Add timeofday filter if provided
        if filters and filters.get('period_name'):
            query += " AND t.timeofday = :period_name"
            params['period_name'] = filters['period_name']
            logger.info(f"✓ APPLYING TIME PERIOD FILTER: {filters['period_name']}")
            logger.info(f"✓ SQL Condition: t.timeofday = '{filters['period_name']}'")
        else:
            logger.warning("⚠ NO TIME PERIOD FILTER FOUND IN FILTERS!")

        query += """
            GROUP BY s.concept, s.store_name, t.hour, t.timeofday
            ORDER BY s.concept, s.store_name, t.hour
        """

        logger.info("=" * 50)
        logger.info("FINAL SQL QUERY:")
        logger.info(query)
        logger.info("=" * 50)
        logger.info("QUERY PARAMETERS:")
        logger.info(params)
        logger.info("=" * 50)

        df = db_manager.execute_query(query, params)

        if df.empty:
            logger.warning("⚠ NO DATA FOUND FOR EXPORT WITH GIVEN FILTERS")
            return None

        logger.info(f"✓ Retrieved {len(df)} records from database")

        # Log unique timeofday values in result
        if 'timeofday' in df.columns:
            unique_periods = df['timeofday'].unique()
            logger.info(f"✓ Unique time periods in result: {unique_periods}")

        # Ensure numeric columns are properly typed
        numeric_cols = ['total_revenue', 'transaction_count', 'revenue_per_transaction']
        for col in numeric_cols:
            if col in df.columns:
                df[col] = pd.to_numeric(df[col], errors='coerce')

        csv_data = df.to_csv(index=False)

        # Generate filename based on filter
        filename = 'hourly_concept_store_summary'
        if filters and filters.get('period_name'):
            period_name = filters['period_name'].replace(' ', '_').lower()
            filename = f'hourly_{period_name}_data'
            logger.info(f"✓ Generated filename: {filename}")

        result = {
            'csv': csv_data,
            'record_count': len(df),
            'export_type': 'filtered_by_period' if filters and filters.get('period_name') else 'all_data',
            'filename': filename
        }

        logger.info(f"✓ Successfully exported {len(df)} records")
        logger.info("=" * 50)
        return result

    except Exception as e:
        logger.error(f"❌ Error exporting hourly data: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise