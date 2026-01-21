# utils/holiday_utils.py
import logging
import pandas as pd

logger = logging.getLogger(__name__)


def get_holiday_analysis(db_manager, filters=None):
    """Perform holiday analysis - simplified to return only holiday name vs total revenue"""
    try:
        logger.info("Performing holiday analysis...")
        
        # Single query for holiday revenue by holiday name
        holiday_base = """
            SELECT 
                h.holiday_name,
                SUM(ABS(t.net_amount)) as total_revenue,
                COUNT(*) as transaction_count
            FROM transactions t
            INNER JOIN stores s ON t.store_id = s.store_id
            INNER JOIN products p ON t.product_id = p.product_id
            INNER JOIN categories cat ON p.category_id = cat.category_id
            INNER JOIN holidays h ON DATE(t.transaction_date) = h.holiday_date
        """
        
        if filters:
            holiday_query, params = db_manager.build_filter_query(holiday_base, filters)
        else:
            holiday_query = holiday_base
            params = {}
        
        holiday_query += """
            GROUP BY h.holiday_name
            ORDER BY total_revenue DESC
        """
        
        holiday_df = db_manager.execute_query(holiday_query, params)
        
        result = {
            'holiday_comparison': holiday_df.to_dict('records') if not holiday_df.empty else []
        }
        
        logger.info(f"Holiday analysis completed - {len(holiday_df)} holidays found")
        return result
        
    except Exception as e:
        logger.error(f"Error in holiday analysis: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        raise
