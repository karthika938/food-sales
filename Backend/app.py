# app.py (updated with authentication)
from flask import Flask, jsonify, request, session
from flask_cors import CORS
from dotenv import load_dotenv
from datetime import timedelta
import os
import logging

# Load environment variables
load_dotenv()

# Import configuration
from config import config

# Import database manager
from models.database import db_manager

# Import routes
from routes.analysis import analysis_bp
from routes.forecasting import forecasting_bp
from routes.auth import auth_bp  # Authentication blueprint

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


def create_app(config_name=None):
    """Application factory pattern"""
    
    if config_name is None:
        config_name = os.getenv('FLASK_ENV', 'development')
    
    app = Flask(__name__)
    app.config.from_object(config[config_name])
    
    # Session configuration
    app.config['SECRET_KEY'] = app.config.get('SECRET_KEY', os.urandom(24))
    app.config['SESSION_COOKIE_NAME'] = 'sales_dashboard_session'
    app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
    app.config['SESSION_COOKIE_SECURE'] = False  # Set True in production with HTTPS
    app.config['SESSION_COOKIE_HTTPONLY'] = True
    app.config['PERMANENT_SESSION_LIFETIME'] = timedelta(days=7)
    
    # Initialize CORS - Updated to include /auth routes
    CORS(app, resources={
        r"/api/*": {
            "origins": app.config['CORS_ORIGINS'],
            "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
            "allow_headers": ["Content-Type", "Authorization"],
            "supports_credentials": True
        },
        r"/auth/*": {
            "origins": app.config['CORS_ORIGINS'],
            "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
            "allow_headers": ["Content-Type", "Authorization"],
            "supports_credentials": True
        }
    })
    
    # Initialize database
    try:
        db_manager.init_app(app)
        logger.info("✅ Database initialized successfully")
    except Exception as e:
        logger.error(f"❌ Database initialization failed: {str(e)}")
    
    # Register blueprints
    app.register_blueprint(auth_bp, url_prefix='/auth')  # Auth routes at /auth/*
    app.register_blueprint(analysis_bp, url_prefix='/api/analysis')
    app.register_blueprint(forecasting_bp, url_prefix='/api/forecasting')
    
    logger.info("✅ Blueprints registered:")
    logger.info("   - /auth/* (authentication)")
    logger.info("   - /api/analysis/* (sales analysis)")
    logger.info("   - /api/forecasting/* (forecasting)")
    
    # Optional: Protect API routes (uncomment if you want authentication required for API)
    # @app.before_request
    # def require_login():
    #     """Require authentication for API routes"""
    #     if request.path.startswith('/api/') and not request.path.startswith('/api/health'):
    #         if 'username' not in session:
    #             return jsonify({'error': 'Authentication required'}), 401
    
    # Health check endpoint (public)
    @app.route('/api/health', methods=['GET'])
    def health_check():
        """Health check endpoint"""
        try:
            tables = db_manager.get_table_names()
            db_status = 'connected' if tables else 'no_tables'
            
            return jsonify({
                'status': 'healthy',
                'database': db_status,
                'environment': config_name,
                'tables': len(tables) if tables else 0
            }), 200
        except Exception as e:
            logger.error(f"Database health check failed: {str(e)}")
            return jsonify({
                'status': 'unhealthy',
                'database': 'error',
                'environment': config_name,
                'error': str(e)
            }), 500
    
    # Home endpoint
    @app.route('/', methods=['GET'])
    def home():
        """Home endpoint"""
        return jsonify({
            'status': 'running',
            'message': 'Sales Analysis & Forecasting API',
            'version': '2.0',
            'endpoints': {
                'health': '/api/health',
                'authentication': '/auth/*',
                'analysis': '/api/analysis/*',
                'forecasting': '/api/forecasting/*'
            }
        }), 200
    
    # Error handlers
    @app.errorhandler(404)
    def not_found(error):
        return jsonify({'error': 'Not found'}), 404
    
    @app.errorhandler(500)
    def internal_error(error):
        logger.error(f"Internal server error: {str(error)}")
        return jsonify({'error': 'Internal server error'}), 500
    
    @app.errorhandler(401)
    def unauthorized(error):
        return jsonify({'error': 'Unauthorized'}), 401
    
    @app.errorhandler(403)
    def forbidden(error):
        return jsonify({'error': 'Forbidden'}), 403
    
    @app.errorhandler(Exception)
    def handle_exception(error):
        logger.error(f"Unhandled exception: {str(error)}")
        return jsonify({'error': str(error)}), 500
    
    # Request logging
    @app.before_request
    def log_request():
        """Log all requests"""
        logger.info(f"{request.method} {request.path} - {request.remote_addr}")
    
    # Security headers
    @app.after_request
    def after_request(response):
        """Add security headers"""
        response.headers['X-Content-Type-Options'] = 'nosniff'
        response.headers['X-Frame-Options'] = 'DENY'
        response.headers['X-XSS-Protection'] = '1; mode=block'
        return response
    
    logger.info(f"✅ Application created with {config_name} configuration")
    
    return app


if __name__ == '__main__':
    app = create_app()
    port = int(os.getenv('PORT', 5000))
    debug = app.config.get('DEBUG', True)
    
    logger.info("=" * 70)
    logger.info("🚀 Starting Sales Analysis & Forecasting Platform")
    logger.info("=" * 70)
    logger.info(f"📍 Server: http://localhost:{port}")
    logger.info(f"🔧 Debug Mode: {debug}")
    logger.info(f"🌍 Environment: {os.getenv('FLASK_ENV', 'development')}")
    logger.info("=" * 70)
    logger.info("📚 Available endpoints:")
    logger.info(f"   • Health Check:    http://localhost:{port}/api/health")
    logger.info(f"   • Login:           http://localhost:{port}/auth/login")
    logger.info(f"   • Register:        http://localhost:{port}/auth/register")
    logger.info(f"   • Current User:    http://localhost:{port}/auth/me")
    logger.info(f"   • Analysis API:    http://localhost:{port}/api/analysis/*")
    logger.info(f"   • Forecasting API: http://localhost:{port}/api/forecasting/*")
    logger.info("=" * 70)
    
    app.run(host='0.0.0.0', port=port, debug=debug, threaded=True)