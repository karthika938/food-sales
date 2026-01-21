from flask import Blueprint, jsonify, request
import pandas as pd
import numpy as np
import logging
from datetime import datetime
from prophet import Prophet
import plotly.graph_objects as go
import warnings
import sys
import os

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from models.database import db_manager

logger = logging.getLogger(__name__)
warnings.filterwarnings('ignore')

# Create Blueprint
forecasting_bp = Blueprint('forecasting', __name__)


def create_holiday_dataframe(years):
    """Create dataframe with holiday information for Prophet model"""
    holidays = []
    for year in years:
        holidays.append({
            'holiday': 'new_year',
            'ds': pd.Timestamp(f'{year}-01-01'),
            'lower_window': -1,
            'upper_window': 1
        })
        holidays.append({
            'holiday': 'christmas',
            'ds': pd.Timestamp(f'{year}-12-25'),
            'lower_window': -5,
            'upper_window': 2
        })
        
        # Easter calculation
        a = year % 19
        b = year // 100
        c = year % 100
        d = (19 * a + b - b // 4 - ((b - (b + 8) // 25 + 1) // 3) + 15) % 30
        e = (32 + 2 * (b % 4) + 2 * (c // 4) - d - (c % 4)) % 7
        f = d + e - 7 * ((a + 11 * d + 22 * e) // 451) + 114
        month = f // 31
        day = f % 31 + 1
        
        holidays.append({
            'holiday': 'easter',
            'ds': pd.Timestamp(f'{year}-{month:02d}-{day:02d}'),
            'lower_window': -2,
            'upper_window': 1
        })
    
    return pd.DataFrame(holidays)


def get_historical_sales_comparison(historical_data, forecast_dates):
    """Get historical sales data for comparison with forecasts"""
    try:
        historical_data['ds'] = pd.to_datetime(historical_data['ds'])
        forecast_dates = pd.to_datetime(forecast_dates)
        comparison_data = []
        
        for forecast_date in forecast_dates:
            historical_sales = []
            
            # Look at same period in previous years
            for year_back in [1, 2]:
                historical_date = forecast_date - pd.DateOffset(years=year_back)
                mask = (
                    (historical_data['ds'] >= (historical_date - pd.DateOffset(days=7))) &
                    (historical_data['ds'] <= (historical_date + pd.DateOffset(days=7)))
                )
                period_sales = historical_data.loc[mask, 'y'].mean()
                
                if not pd.isna(period_sales):
                    historical_sales.append(period_sales)
            
            avg_historical = np.mean(historical_sales) if historical_sales else np.nan
            comparison_data.append({
                'Date': forecast_date,
                'Historical_Sales': avg_historical
            })
        
        return pd.DataFrame(comparison_data)
    except Exception as e:
        logger.error(f"Error getting historical comparison: {str(e)}")
        return pd.DataFrame(columns=['Date', 'Historical_Sales'])


@forecasting_bp.route('/filters', methods=['GET'])
def get_filters():
    """Get available filter options for forecasting"""
    try:
        logger.info("Loading forecast filters...")
        
        query = """
            SELECT 
                CASE 
                    WHEN s.store_name LIKE 'Shop %' THEN TRIM(SUBSTRING(s.store_name, 6))
                    ELSE s.store_name 
                END AS Store_No,
                cat.category_name AS Item_Category_Code,
                p.product_name AS Product_Group_Code
            FROM transactions t
            INNER JOIN stores s ON t.store_id = s.store_id
            INNER JOIN products p ON t.product_id = p.product_id
            INNER JOIN categories cat ON p.category_id = cat.category_id
            GROUP BY s.store_name, cat.category_name, p.product_name
        """
        
        df = db_manager.execute_query(query)
        
        if df.empty:
            logger.warning("No data found for filters")
            return jsonify({
                'stores': [],
                'categories': ['All Categories'],
                'all_products': ['All Products'],
                'products_by_category': {}
            }), 200
        
        # Remove any rows with invalid store numbers
        df = df[df['Store_No'].notna()]
        
        # Get unique values for filters
        stores = sorted(df['Store_No'].unique().tolist())
        categories = sorted(df['Item_Category_Code'].unique().tolist())
        products = sorted(df['Product_Group_Code'].unique().tolist())
        
        # Group products by category
        products_by_category = {}
        for category in categories:
            category_products = df[df['Item_Category_Code'] == category]['Product_Group_Code'].unique().tolist()
            products_by_category[category] = sorted(category_products)
        
        logger.info(f"Loaded filters: {len(stores)} stores, {len(categories)} categories, {len(products)} products")
        
        return jsonify({
            'stores': stores,
            'categories': ['All Categories'] + categories,
            'all_products': ['All Products'] + products,
            'products_by_category': products_by_category
        }), 200
        
    except Exception as e:
        logger.error(f"Error loading filters: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({
            'error': f'Failed to load filters: {str(e)}',
            'stores': [],
            'categories': ['All Categories'],
            'all_products': ['All Products'],
            'products_by_category': {}
        }), 500


@forecasting_bp.route('/data', methods=['GET'])
def get_forecast_data():
    """Load forecast data from database"""
    try:
        logger.info("Loading forecast data from database...")
        
        query = """
            SELECT 
                t.transaction_date AS Date,
                cat.category_name AS Item_Category_Code,
                p.product_name AS Product_Group_Code,
                CASE 
                    WHEN s.store_name LIKE 'Shop %' THEN TRIM(SUBSTRING(s.store_name, 6))
                    ELSE s.store_name 
                END AS Store_No,
                SUM(t.quantity) AS Quantity
            FROM transactions t
            INNER JOIN stores s ON t.store_id = s.store_id
            INNER JOIN products p ON t.product_id = p.product_id
            INNER JOIN categories cat ON p.category_id = cat.category_id
            GROUP BY t.transaction_date, cat.category_name, p.product_name, s.store_name
            ORDER BY t.transaction_date
        """
        
        df = db_manager.execute_query(query)
        
        if df.empty:
            logger.warning("No forecast data found in database")
            return jsonify({
                'error': 'No data available in database',
                'stores': [],
                'categories': ['All Categories'],
                'products': ['All Products'],
                'products_by_category': {},
                'data_points': 0
            }), 404
        
        # Data cleaning
        df['Date'] = pd.to_datetime(df['Date'], errors='coerce')
        df['Quantity'] = pd.to_numeric(df['Quantity'], errors='coerce')
        df = df.dropna(subset=['Date', 'Quantity'])
        
        # Remove any rows with invalid store numbers
        df = df[df['Store_No'].notna()]
        
        logger.info(f"Loaded {len(df)} records from database")
        logger.info(f"Unique stores: {df['Store_No'].unique()}")
        logger.info(f"Unique categories: {df['Item_Category_Code'].nunique()}")
        logger.info(f"Unique products: {df['Product_Group_Code'].nunique()}")
        
        # Get unique values for filters
        stores = sorted(df['Store_No'].unique().tolist())
        categories = sorted(df['Item_Category_Code'].unique().tolist())
        products = sorted(df['Product_Group_Code'].unique().tolist())
        
        # Group products by category
        products_by_category = {}
        for category in categories:
            category_products = df[df['Item_Category_Code'] == category]['Product_Group_Code'].unique().tolist()
            products_by_category[category] = sorted(category_products)
        
        result = {
            'data_points': len(df),
            'date_range': {
                'min': df['Date'].min().strftime('%Y-%m-%d'),
                'max': df['Date'].max().strftime('%Y-%m-%d')
            },
            'stores': stores,
            'categories': ['All Categories'] + categories,
            'products': ['All Products'] + products,
            'products_by_category': products_by_category
        }
        
        logger.info(f"Successfully prepared forecast data: {len(stores)} stores, {len(categories)} categories")
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error loading forecast data: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({
            'error': f'Failed to load forecast data: {str(e)}',
            'stores': [],
            'categories': ['All Categories'],
            'products': ['All Products']
        }), 500


@forecasting_bp.route('/generate', methods=['POST'])
def generate_forecast():
    """Generate forecast based on filters and parameters"""
    try:
        data = request.get_json()
        logger.info(f"Received forecast request: {data}")
        
        # Extract parameters
        selected_store = data.get('store')
        selected_cat = data.get('category')
        selected_product = data.get('product')
        months = int(data.get('months', 3))
        include_holidays = data.get('include_holidays', True)
        seasonality_mode = data.get('seasonality_mode', 'multiplicative')
        confidence_interval = float(data.get('confidence_interval', 0.95))
        changepoint_prior = float(data.get('changepoint_prior', 0.05))
        include_historical = data.get('include_historical', False)
        
        if not selected_store:
            return jsonify({'error': 'Store selection is required'}), 400
        
        logger.info(f"Generating forecast - Store: {selected_store}, Category: {selected_cat}, "
                   f"Product: {selected_product}, Months: {months}")
        
        # Load data from database
        query = """
            SELECT 
                t.transaction_date AS Date,
                cat.category_name AS Item_Category_Code,
                p.product_name AS Product_Group_Code,
                CASE 
                    WHEN s.store_name LIKE 'Shop %' THEN TRIM(SUBSTRING(s.store_name, 6))
                    ELSE s.store_name 
                END AS Store_No,
                SUM(t.quantity) AS Quantity
            FROM transactions t
            INNER JOIN stores s ON t.store_id = s.store_id
            INNER JOIN products p ON t.product_id = p.product_id
            INNER JOIN categories cat ON p.category_id = cat.category_id
            GROUP BY t.transaction_date, cat.category_name, p.product_name, s.store_name
            ORDER BY t.transaction_date
        """
        
        df = db_manager.execute_query(query)
        
        if df.empty:
            return jsonify({'error': 'No data available in database'}), 404
        
        # Data cleaning
        df['Date'] = pd.to_datetime(df['Date'], errors='coerce')
        df['Quantity'] = pd.to_numeric(df['Quantity'], errors='coerce')
        df = df.dropna(subset=['Date', 'Quantity'])
        
        logger.info(f"Loaded {len(df)} records for forecasting")
        logger.info(f"Filtering for store: {selected_store}")
        
        # Apply filters
        all_categories_option = "All Categories"
        all_products_option = "All Products"
        
        # Convert store to string for comparison
        selected_store_str = str(selected_store)
        df['Store_No'] = df['Store_No'].astype(str)
        
        if selected_cat == all_categories_option and selected_product == all_products_option:
            filtered = df[df["Store_No"] == selected_store_str]
        elif selected_cat == all_categories_option:
            filtered = df[(df["Store_No"] == selected_store_str) & 
                         (df["Product_Group_Code"] == selected_product)]
        elif selected_product == all_products_option:
            filtered = df[(df["Store_No"] == selected_store_str) & 
                         (df["Item_Category_Code"] == selected_cat)]
        else:
            filtered = df[(df["Store_No"] == selected_store_str) & 
                         (df["Item_Category_Code"] == selected_cat) & 
                         (df["Product_Group_Code"] == selected_product)]
        
        logger.info(f"Filtered data: {len(filtered)} records")
        
        if filtered.empty:
            logger.warning(f"No data found for store {selected_store_str}")
            logger.info(f"Available stores in data: {df['Store_No'].unique()}")
            return jsonify({
                'error': f'No data available for store {selected_store}. Available stores: {df["Store_No"].unique().tolist()}'
            }), 404
        
        # Prepare data for Prophet
        daily = filtered.groupby("Date")["Quantity"].sum().reset_index()
        daily = daily.rename(columns={"Date": "ds", "Quantity": "y"})
        daily['y'] = daily['y'].clip(lower=0)
        daily['ds'] = pd.to_datetime(daily['ds'])
        daily = daily.sort_values('ds')
        
        logger.info(f"Prepared {len(daily)} daily data points for Prophet")
        logger.info(f"Date range: {daily['ds'].min()} to {daily['ds'].max()}")
        
        if len(daily) < 10:
            return jsonify({
                'error': f'Insufficient data. Only {len(daily)} data points available. Need at least 10 days of data.'
            }), 400
        
        # Create Prophet model
        holidays_df = None
        if include_holidays:
            years = list(range(daily["ds"].dt.year.min(), datetime.today().year + 2))
            holidays_df = create_holiday_dataframe(years)
            logger.info(f"Created holiday dataframe for years {years}")
        
        logger.info("Initializing Prophet model...")
        model = Prophet(
            daily_seasonality=True,
            weekly_seasonality=True,
            yearly_seasonality=True,
            holidays=holidays_df,
            seasonality_mode=seasonality_mode,
            interval_width=confidence_interval,
            changepoint_prior_scale=changepoint_prior
        )
        
        # Fit model and make predictions
        logger.info("Fitting Prophet model...")
        model.fit(daily)
        
        days = months * 30
        logger.info(f"Generating forecast for {days} days ({months} months)...")
        future = model.make_future_dataframe(periods=days)
        forecast = model.predict(future)
        
        logger.info("Creating visualization...")
        # Create plot
        fig = go.Figure()
        
        # Historical data
        fig.add_trace(go.Scatter(
            x=daily['ds'],
            y=daily['y'],
            mode='lines',
            name='Historical Sales',
            line=dict(color='#1976d2', width=2),
            hovertemplate='<b>Date:</b> %{x}<br><b>Sales:</b> %{y:.0f}<extra></extra>'
        ))
        
        # Forecast line
        future_forecast = forecast[forecast['ds'] > daily['ds'].max()]
        fig.add_trace(go.Scatter(
            x=future_forecast['ds'],
            y=future_forecast['yhat'],
            mode='lines',
            name='Forecast',
            line=dict(color='#f44336', width=2, dash='dash'),
            hovertemplate='<b>Date:</b> %{x}<br><b>Forecast:</b> %{y:.0f}<extra></extra>'
        ))
        
        # Confidence interval
        fig.add_trace(go.Scatter(
            x=future_forecast['ds'].tolist() + future_forecast['ds'].tolist()[::-1],
            y=future_forecast['yhat_upper'].tolist() + future_forecast['yhat_lower'].tolist()[::-1],
            fill='toself',
            fillcolor='rgba(244, 67, 54, 0.2)',
            line=dict(color='rgba(255,255,255,0)'),
            name=f'{int(confidence_interval*100)}% Confidence Interval',
            hoverinfo='skip'
        ))
        
        fig.update_layout(
            title={
                'text': f'<b style="font-size:20px">Sales Forecast - Store {selected_store}</b><br><span style="font-size:14px; color:#999">{selected_cat} | {selected_product}</span>',
                'x': 0.5,
                'xanchor': 'center',
                'y': 0.96,
                'yanchor': 'top'
            },
            xaxis_title='<b>Date</b>',
            yaxis_title='<b>Quantity Sold</b>',
            hovermode='x unified',
            template='plotly_white',
            height=600,
            margin=dict(t=120, b=80, l=80, r=80),
            showlegend=True,
            legend=dict(
                orientation="h",
                yanchor="bottom",
                y=1.08,
                xanchor="center",
                x=0.5,
                font=dict(size=13, color='#333'),
                bgcolor='rgba(255,255,255,0.95)',
                bordercolor='#1976d2',
                borderwidth=2
            ),
            plot_bgcolor='white',
            paper_bgcolor='white',
            xaxis=dict(
                showgrid=True,
                gridcolor='#e0e0e0',
                gridwidth=1,
                title_font=dict(size=14, color='#333')
            ),
            yaxis=dict(
                showgrid=True,
                gridcolor='#e0e0e0',
                gridwidth=1,
                title_font=dict(size=14, color='#333')
            )
        )
        
        plot_json = fig.to_json()
        
        # Calculate metrics
        last_period = daily.tail(30)['y'].mean() if len(daily) >= 30 else daily['y'].mean()
        growth = ((future_forecast['yhat'].mean() - last_period) / last_period * 100) if last_period > 0 else 0
        
        summary_metrics = {
            "data_points": len(daily),
            "date_range": f"{daily['ds'].min().strftime('%Y-%m-%d')} to {daily['ds'].max().strftime('%Y-%m-%d')}",
            "avg_daily_sales": f"{daily['y'].mean():.1f}",
            "total_sales": f"{daily['y'].sum():.0f}",
            "total_forecast": f"{future_forecast['yhat'].sum():.0f}",
            "avg_daily_forecast": f"{future_forecast['yhat'].mean():.1f}",
            "growth_vs_last_period": f"{growth:+.1f}%",
            "confidence_level": f"{confidence_interval*100:.0f}%"
        }
        
        # Prepare forecast table
        forecast_table = future_forecast[['ds', 'yhat', 'yhat_lower', 'yhat_upper']].copy()
        forecast_table.columns = ['Date', 'Forecast', 'Lower_Bound', 'Upper_Bound']
        forecast_table[['Forecast', 'Lower_Bound', 'Upper_Bound']] = \
            forecast_table[['Forecast', 'Lower_Bound', 'Upper_Bound']].clip(lower=0).round(0)
        
        # Add historical comparison if requested
        if include_historical:
            historical_comparison = get_historical_sales_comparison(daily, forecast_table['Date'])
            if not historical_comparison.empty:
                forecast_table = forecast_table.merge(historical_comparison, on='Date', how='left')
                forecast_table['Historical_Sales'] = forecast_table['Historical_Sales'].fillna(0).round(0)
                cols = ['Date', 'Historical_Sales'] + \
                       [col for col in forecast_table.columns if col not in ['Date', 'Historical_Sales']]
                forecast_table = forecast_table[cols]
        
        forecast_table['Date'] = forecast_table['Date'].dt.strftime('%Y-%m-%d')
        table_json = forecast_table.to_dict(orient='records')
        
        result = {
            "plot_json": plot_json,
            "summary_metrics": summary_metrics,
            "forecast_table": table_json,
            "model_info": {
                "store": selected_store,
                "category": selected_cat,
                "product": selected_product,
                "forecast_horizon": f"{months} months ({days} days)",
                "seasonality_mode": seasonality_mode,
                "confidence_interval": f"{confidence_interval*100:.0f}%"
            }
        }
        
        logger.info("Forecast generated successfully")
        return jsonify(result), 200
        
    except Exception as e:
        logger.error(f"Error generating forecast: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': f'Forecast generation failed: {str(e)}'}), 500


@forecasting_bp.route('/inspect', methods=['GET'])
def inspect_database():
    """Inspect database structure for forecasting"""
    try:
        logger.info("Inspecting database for forecasting data...")
        
        inspection_results = []
        
        # Check transactions table
        tables_to_inspect = ['transactions', 'stores', 'products', 'categories']
        
        for table_name in tables_to_inspect:
            if not db_manager.table_exists(table_name):
                logger.warning(f"Table {table_name} does not exist")
                continue
            
            table_info = {
                "name": table_name,
                "columns": [],
                "sample_data": [],
                "row_count": 0
            }
            
            # Get row count
            count_query = f"SELECT COUNT(*) as count FROM {table_name}"
            count_df = db_manager.execute_query(count_query)
            table_info["row_count"] = int(count_df['count'].iloc[0]) if not count_df.empty else 0
            
            # Get columns
            columns = db_manager.get_table_columns(table_name)
            table_info["columns"] = [{"name": col, "type": "varchar"} for col in columns]
            
            # Get sample data
            query = f"SELECT * FROM {table_name} LIMIT 5"
            sample_df = db_manager.execute_query(query)
            
            if not sample_df.empty:
                # Convert datetime columns to strings
                for col in sample_df.select_dtypes(include=['datetime', 'datetime64']).columns:
                    sample_df[col] = sample_df[col].astype(str)
                
                table_info["sample_data"] = sample_df.to_dict(orient='records')
                table_info["sample_headers"] = columns
            
            inspection_results.append(table_info)
        
        logger.info(f"Inspected {len(inspection_results)} tables")
        return jsonify(inspection_results), 200
        
    except Exception as e:
        logger.error(f"Error inspecting database: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({'error': str(e)}), 500