import logging
import pandas as pd
from flask import Blueprint, jsonify, request, Response
import sys
import os
import io
from datetime import datetime

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from models.database import db_manager

# Import utility functions
from utils.timeseries_utils import (
    get_time_series_data, 
    get_seasonal_analysis, 
    calculate_yoy_growth,
    get_full_export_data,
    get_complete_time_series_export
)
from utils.product_utils import (
    get_product_analysis, 
    get_detailed_product_analysis,
    get_seasonal_product_analysis,
    export_product_data,
    export_top_performers,
    export_underperformers,
    export_category_breakdown,
    export_tree_data
)
from utils.shop_utils import (
    get_shop_performance,
    get_shop_performers,
    get_shop_preferences,
    get_shop_insights,
    get_concept_analysis,
    get_shop_list,
    get_shop_export,
    get_outlet_performance_export,  # Add this import
    get_concept_export,            # Add this import
    get_shop_level_export          # Add this import
)
from utils.hourly_utils import (
    get_hourly_analysis,
    get_complete_hourly_analysis,
    export_hourly_data
)
# Add import for holiday utils
from utils.holiday_utils import get_holiday_analysis

logger = logging.getLogger(__name__)

# Create Blueprint
analysis_bp = Blueprint('analysis', __name__)


@analysis_bp.route('/data', methods=['GET'])
def get_analysis_data():
    """Get filtered analysis data with pagination and cascading support"""
    try:
        logger.info("Fetching filtered analysis data...")

        # --- Extract filters from query params ---
        concepts = request.args.getlist('concepts')
        shops = request.args.getlist('shops')
        categories = request.args.getlist('categories')
        products = request.args.getlist('products')
        start_date = request.args.get('start_date')
        end_date = request.args.get('end_date')

        # Pagination params
        page = int(request.args.get('page', 1))
        page_size = int(request.args.get('page_size', 100000))

        logger.info(f"Filters received → Concepts: {concepts}, Shops: {shops}, Categories: {categories}, Products: {products}")
        logger.info(f"Date Range: {start_date} to {end_date} | Page {page}, Page Size {page_size}")

        # --- Build filters dict dynamically ---
        filters = {}
        if concepts:
            filters['concepts'] = concepts
        if shops:
            filters['shops'] = shops
        if categories:
            filters['categories'] = categories
        if products:
            filters['products'] = products
        if start_date:
            filters['start_date'] = start_date
        if end_date:
            filters['end_date'] = end_date

        # --- Fetch data from DB manager ---
        df = db_manager.load_filtered_analysis_data(
            filters=filters if filters else None,
            page=page,
            page_size=page_size
        )

        if df.empty:
            logger.warning("No records found for given filters.")
            return jsonify({
                'data': [],
                'total_records': 0,
                'page': page,
                'page_size': page_size,
                'total_pages': 0,
                'has_next': False,
                'has_prev': False
            }), 200

        # --- Clean and format data ---
        if 'Full_Date' in df.columns:
            df['Full_Date'] = df['Full_Date'].astype(str)

        # --- Compute pagination info ---
        total_records = db_manager.get_filtered_row_count(filters if filters else None)
        total_pages = (total_records + page_size - 1) // page_size if page_size > 0 else 1

        # --- Prepare distinct values for cascading filters ---
        distinct_values = {
            'concepts': sorted(df['Concept_Name'].dropna().unique().tolist()) if 'Concept_Name' in df.columns else [],
            'shops': sorted(df['Store_No'].dropna().unique().tolist()) if 'Store_No' in df.columns else [],
            'categories': sorted(df['Item_Category_Code'].dropna().unique().tolist()) if 'Item_Category_Code' in df.columns else [],
            'products': sorted(df['Product_Group_Code'].dropna().unique().tolist()) if 'Product_Group_Code' in df.columns else [],
        }

        result = {
            'data': df.to_dict('records'),
            'distinct_values': distinct_values,
            'total_records': total_records,
            'page': page,
            'page_size': page_size,
            'total_pages': total_pages,
            'has_next': page < total_pages,
            'has_prev': page > 1
        }

        logger.info(f"Returned {len(df)} rows from page {page} of {total_records} total.")
        return jsonify(result), 200

    except Exception as e:
        logger.error(f"Error in /data: {e}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({
            'error': str(e),
            'data': [],
            'total_records': 0,
            'page': 1,
            'page_size': 100000,
            'total_pages': 0
        }), 500


@analysis_bp.route('/filters', methods=['GET'])
def get_filter_options():
    """Get available filter options - cached and optimized"""
    try:
        logger.info("Loading filter options from database...")
        
        filter_options = db_manager.get_filter_options()
        
        logger.info(f"Filter options loaded - concepts: {len(filter_options['concepts'])}, "
                   f"shops: {len(filter_options['shops'])}, "
                   f"categories: {len(filter_options['categories'])}")
        
        return jsonify(filter_options), 200
        
    except Exception as e:
        logger.error(f"Error getting filter options: {str(e)}")
        return jsonify({
            'concepts': [], 
            'shops': [], 
            'categories': [], 
            'date_range': {}
        }), 500


@analysis_bp.route('/kpi', methods=['POST'])
def calculate_kpis():
    """Calculate KPIs using database aggregation - extremely fast"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        logger.info("Calculating KPIs with database aggregation...")
        
        # Use database-level aggregation for performance
        kpis = db_manager.calculate_kpis(filters if filters else None)
        
        if kpis is None:
            return jsonify({'error': 'No data available for KPI calculation'}), 404
        
        # Calculate YoY growth
        yoy_growth = calculate_yoy_growth(db_manager, filters)
        kpis['yoy_growth'] = yoy_growth
        
        logger.info("KPIs calculated successfully")
        return jsonify(kpis), 200
        
    except Exception as e:
        logger.error(f"Error calculating KPIs: {str(e)}")
        return jsonify({'error': str(e)}), 500
    



# ==================== TIME SERIES ROUTES ====================

@analysis_bp.route('/time-series', methods=['POST'])
def time_series_analysis():
    """Perform time-series analysis with database aggregation - normalized schema"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = get_time_series_data(db_manager, filters)
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error in time-series analysis: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({
            'error': str(e), 
            'daily_sales': [], 
            'monthly_sales': [], 
            'weekly_pattern': [], 
            'weekday_weekend': [],
            'seasonal_revenue': [],
            'quarterly_revenue': []
        }), 500


@analysis_bp.route('/time-series/export', methods=['POST'])
def export_time_series_data():
    """Export complete time series data as CSV"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        export_type = data.get('export_type', 'all')  # Optional, but included for frontend compatibility
        
        # Fetch the raw DataFrame using the utility function
        df = get_complete_time_series_export(db_manager, filters)
        
        if df.empty:
            return jsonify({'error': 'No data available for export'}), 404
        
        # Generate CSV in memory
        output = io.StringIO()
        df.to_csv(output, index=False, encoding='utf-8')
        csv_content = output.getvalue()
        output.close()
        
        # Generate filename matching frontend expectation
        filename = f"complete_time_series_dataset_{datetime.now().strftime('%Y-%m-%d')}.csv"
        
        return Response(
            csv_content,
            mimetype='text/csv',
            headers={
                'Content-Type': 'text/csv; charset=utf-8',
                'Content-Disposition': f'attachment; filename={filename}'
            }
        )
        
    except Exception as e:
        logger.error(f"Error exporting time series data: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500

@analysis_bp.route('/seasonal', methods=['POST'])
def seasonal_analysis():
    """Perform seasonal analysis using database aggregation"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = get_seasonal_analysis(db_manager, filters)
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error in seasonal analysis: {str(e)}")
        return jsonify({'error': str(e)}), 500


# ==================== PRODUCT ROUTES ====================

@analysis_bp.route('/products', methods=['POST'])
def product_analysis():
    """Perform product-level analysis using database aggregation"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = get_product_analysis(db_manager, filters)
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error in product analysis: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


@analysis_bp.route('/products/detailed', methods=['POST'])
def product_detailed_analysis():
    """Get detailed product analysis with performance metrics"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = get_detailed_product_analysis(db_manager, filters)
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error in detailed product analysis: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


@analysis_bp.route('/products/seasonal', methods=['POST'])
def product_seasonal_analysis():
    """Analyze product performance by season"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = get_seasonal_product_analysis(db_manager, filters)
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error in seasonal product analysis: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


@analysis_bp.route('/products/export/top-performers', methods=['POST'])
def export_top_performers_route():
    """Export top performers data as CSV"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = export_top_performers(db_manager, filters)
        
        if result is None:
            return jsonify({'error': 'No data available for export'}), 404
        
        output = io.StringIO()
        output.write(result['csv'])
        csv_content = output.getvalue()
        output.close()
        
        return Response(
            csv_content,
            mimetype='text/csv',
            headers={
                'Content-Type': 'text/csv; charset=utf-8',
                'Content-Disposition': f'attachment; filename=top_performers_export_{datetime.now().strftime("%Y-%m-%d")}.csv'
            }
        )
        
    except Exception as e:
        logger.error(f"Error exporting top performers: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


@analysis_bp.route('/products/export/underperformers', methods=['POST'])
def export_underperformers_route():
    """Export underperformers data as CSV"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = export_underperformers(db_manager, filters)
        
        if result is None:
            return jsonify({'error': 'No data available for export'}), 404
        
        output = io.StringIO()
        output.write(result['csv'])
        csv_content = output.getvalue()
        output.close()
        
        return Response(
            csv_content,
            mimetype='text/csv',
            headers={
                'Content-Type': 'text/csv; charset=utf-8',
                'Content-Disposition': f'attachment; filename=underperformers_export_{datetime.now().strftime("%Y-%m-%d")}.csv'
            }
        )
        
    except Exception as e:
        logger.error(f"Error exporting underperformers: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


@analysis_bp.route('/products/export/category-breakdown', methods=['POST'])
def export_category_breakdown_route():
    """Export category breakdown data as CSV"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = export_category_breakdown(db_manager, filters)
        
        if result is None:
            return jsonify({'error': 'No data available for export'}), 404
        
        output = io.StringIO()
        output.write(result['csv'])
        csv_content = output.getvalue()
        output.close()
        
        return Response(
            csv_content,
            mimetype='text/csv',
            headers={
                'Content-Type': 'text/csv; charset=utf-8',
                'Content-Disposition': f'attachment; filename=category_breakdown_export_{datetime.now().strftime("%Y-%m-%d")}.csv'
            }
        )
        
    except Exception as e:
        logger.error(f"Error exporting category breakdown: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


@analysis_bp.route('/products/export/treemap', methods=['POST'])
def export_treemap_route():
    """Export treemap data as CSV"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = export_tree_data(db_manager, filters)
        
        if result is None:
            return jsonify({'error': 'No data available for export'}), 404
        
        output = io.StringIO()
        output.write(result['csv'])
        csv_content = output.getvalue()
        output.close()
        
        return Response(
            csv_content,
            mimetype='text/csv',
            headers={
                'Content-Type': 'text/csv; charset=utf-8',
                'Content-Disposition': f'attachment; filename=treemap_export_{datetime.now().strftime("%Y-%m-%d")}.csv'
            }
        )
        
    except Exception as e:
        logger.error(f"Error exporting treemap data: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


@analysis_bp.route('/products/export', methods=['POST'])
def export_product_data_route():
    """Export product data based on export type"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        export_type = data.get('export_type', 'all')
        category_ids = data.get('category_ids', [])
        level_filter = data.get('level_filter', None)
        
        result = None
        if export_type == 'top_performers':
            result = export_top_performers(db_manager, filters)
        elif export_type == 'underperformers':
            result = export_underperformers(db_manager, filters)
        elif export_type == 'category_breakdown':
            result = export_category_breakdown(db_manager, filters)
        elif export_type == 'tree':
            result = export_tree_data(db_manager, filters)
        else:
            result = export_product_data(db_manager, filters, export_type, category_ids, level_filter)
        
        if result is None:
            return jsonify({'error': 'No data available for export', 'record_count': 0}), 404
        
        result['filename'] = f"product_export_{export_type}_{pd.Timestamp.now().strftime('%Y%m%d_%H%M%S')}.csv"
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error exporting product data: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


# ==================== SHOP ROUTES ====================

@analysis_bp.route('/shops/performance', methods=['POST'])
def shop_performance():
    """Get outlet performance metrics with comprehensive statistics"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = get_shop_performance(db_manager, filters)
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error in shop performance: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


@analysis_bp.route('/shops/performers', methods=['POST'])
def shop_performers():
    """Identify high and low performing outlets with categorization"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = get_shop_performers(db_manager, filters)
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error analyzing shop performers: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


@analysis_bp.route('/shops/preferences', methods=['POST'])
def shop_preferences():
    """Analyze product preferences and mix by outlet"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = get_shop_preferences(db_manager, filters)
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error analyzing shop preferences: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


@analysis_bp.route('/shops/insights', methods=['POST'])
def shop_insights():
    """Get comprehensive shop insights with metrics and rankings"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = get_shop_insights(db_manager, filters)
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error generating shop insights: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


@analysis_bp.route('/shops/concept-analysis', methods=['POST'])
def concept_analysis():
    """Analyze performance by concept/brand"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = get_concept_analysis(db_manager, filters)
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error in concept analysis: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


@analysis_bp.route('/shops/list', methods=['GET'])
def get_shop_list_route():
    """Get list of all stores with basic info"""
    try:
        result = get_shop_list(db_manager)
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error fetching shop list: {str(e)}")
        return jsonify({'error': str(e)}), 500


@analysis_bp.route('/shops/export', methods=['POST'])
def export_shop_data_route():
    """Export shop transaction data"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        export_type = data.get('export_type', 'all')
        export_params = data.get('export_params', {})
        
        result = get_shop_export(db_manager, filters, export_type, export_params)
        
        if result is None or 'csv' not in result:
            return jsonify({'error': 'No data available for export', 'record_count': 0}), 404
        
        result['filename'] = f"shop_export_{export_type}_{pd.Timestamp.now().strftime('%Y%m%d_%H%M%S')}.csv"
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error exporting shop data: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


# ==================== MISSING SHOP EXPORT ROUTES ====================
# Added to resolve "Failed to fetch" for specific export endpoints in React

@analysis_bp.route('/shops/export/outlet-performance', methods=['POST'])
def export_outlet_performance_route():
    """Export outlet performance metrics as CSV"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = get_outlet_performance_export(db_manager, filters)
        
        if result is None or 'csv' not in result:
            return jsonify({'error': 'No data available for export', 'record_count': 0}), 404
        
        result['filename'] = f"outlet_performance_{pd.Timestamp.now().strftime('%Y%m%d_%H%M%S')}.csv"
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error exporting outlet performance: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


@analysis_bp.route('/shops/export/concept', methods=['POST'])
def export_concept_data_route():
    """Export concept-wise performance data as CSV"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = get_concept_export(db_manager, filters)
        
        if result is None or 'csv' not in result:
            return jsonify({'error': 'No data available for export', 'record_count': 0}), 404
        
        result['filename'] = f"concept_export_{pd.Timestamp.now().strftime('%Y%m%d_%H%M%S')}.csv"
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error exporting concept data: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


@analysis_bp.route('/shops/export/shop-level', methods=['POST'])
def export_shop_level_data_route():
    """Export shop-level transaction analysis data as CSV"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = get_shop_level_export(db_manager, filters)
        
        if result is None or 'csv' not in result:
            return jsonify({'error': 'No data available for export', 'record_count': 0}), 404
        
        result['filename'] = f"shop_level_export_{pd.Timestamp.now().strftime('%Y%m%d_%H%M%S')}.csv"
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error exporting shop-level data: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


# Note: shop export, comparison, and trend analysis routes remain in original file
# as they have complex logic that's better kept in routes


# ==================== HOURLY ROUTES ====================

@analysis_bp.route('/hourly', methods=['POST'])
def hourly_analysis():
    """Perform hourly/time-of-day analysis"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = get_hourly_analysis(db_manager, filters)
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error in hourly analysis: {str(e)}")
        return jsonify({'error': str(e)}), 500


@analysis_bp.route('/hourly/complete', methods=['POST'])
def complete_hourly_analysis():
    """Complete hourly analysis with all statistics"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = get_complete_hourly_analysis(db_manager, filters)
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error in complete hourly analysis: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


@analysis_bp.route('/hourly/export', methods=['POST'])
def export_hourly_data_route():
    """Export hourly transaction data based on shared query"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = export_hourly_data(db_manager, filters)
        
        if result is None:
            return jsonify({'error': 'No data available for export'}), 404
        
        result['filename'] = f"{result['filename']}_{pd.Timestamp.now().strftime('%Y%m%d_%H%M%S')}.csv"
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error exporting hourly data: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


# ==================== HOLIDAY ROUTES ====================

@analysis_bp.route('/holiday', methods=['POST'])
def holiday_analysis():
    """Perform comprehensive holiday analysis"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        result = get_holiday_analysis(db_manager, filters)
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error in holiday analysis: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


# ==================== ADDITIONAL ROUTES ====================

@analysis_bp.route('/export', methods=['POST'])
def export_data():
    """Export filtered data as CSV - now with pagination awareness"""
    try:
        data = request.get_json()
        filters = data.get('filters', {}) if data else {}
        
        logger.info("Exporting data...")
        
        # Use same logic as /data but fetch all pages up to 50k total
        total_records = db_manager.get_filtered_row_count(filters if filters else None)
        max_export = min(total_records, 50000)
        page_size = 10000  # Chunk size
        all_data = []
        
        for page in range(1, (max_export // page_size) + 2):
            df_chunk = db_manager.load_filtered_analysis_data(
                filters=filters if filters else None,
                page=page,
                page_size=page_size
            )
            if df_chunk.empty:
                break
            all_data.append(df_chunk)
            if len(pd.concat(all_data)) >= max_export:
                break
        
        df = pd.concat(all_data, ignore_index=True) if all_data else pd.DataFrame()
        
        if df.empty:
            return jsonify({'error': 'No data to export'}), 404
        
        # Convert dates
        if 'Full_Date' in df.columns:
            df['Full_Date'] = df['Full_Date'].astype(str)
        
        csv_data = df.to_csv(index=False)
        
        result = {
            'csv': csv_data,
            'filename': f"export_{pd.Timestamp.now().strftime('%Y%m%d_%H%M%S')}.csv",
            'record_count': len(df)
        }
        
        if total_records > max_export:
            result['warning'] = f'Data truncated to {max_export} records for performance. Total available: {total_records}'
        
        logger.info(f"Exported {len(df)} records")
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error exporting data: {str(e)}")
        return jsonify({'error': str(e)}), 500


@analysis_bp.route('/full-export', methods=['POST'])
def full_export():
    """
    Endpoint to export full transaction dataset as CSV.
    Expects JSON payload with 'filters' and 'export_type'.
    Returns CSV response for client-side download.
    """
    try:
        data = request.get_json()
        if not data:
            return jsonify({'error': 'No JSON data provided'}), 400
        
        filters = data.get('filters', {})
        export_type = data.get('export_type', 'all')
        
        # Call the backend function to get the DataFrame
        df = get_full_export_data(db_manager, filters, export_type)
        
        if df.empty:
            return jsonify({'error': 'No data available for export'}), 404
        
        # Generate CSV in memory
        output = io.StringIO()
        df.to_csv(output, index=False, encoding='utf-8')
        csv_content = output.getvalue()
        output.close()
        
        # Return CSV as text response
        return Response(
            csv_content,
            mimetype='text/csv',
            headers={
                'Content-Type': 'text/csv; charset=utf-8',
                'Content-Disposition': f'attachment; filename=full_transaction_export_{datetime.now().strftime("%Y-%m-%d")}.csv'
            }
        )
        
    except Exception as e:
        logger.error(f"Full export error: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': f'Export failed: {str(e)}'}), 500


@analysis_bp.route('/database/inspect', methods=['GET'])
def inspect_database():
    """Inspect database structure and statistics"""
    try:
        logger.info("Inspecting database structure...")
        
        structure = db_manager.check_database_structure()
        indexes = db_manager.get_index_info()
        total_records = db_manager.get_total_records()
        
        result = {
            'tables': structure,
            'indexes': indexes.to_dict('records') if not indexes.empty else [],
            'total_records': total_records
        }
        
        logger.info("Database inspection completed")
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error inspecting database: {str(e)}")
        return jsonify({'error': str(e)}), 500