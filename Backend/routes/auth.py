# routes/auth.py
from flask import Blueprint, request, jsonify, session
from models.database import db_manager
from functools import wraps
import logging

logger = logging.getLogger(__name__)

auth_bp = Blueprint('auth', __name__)


def require_auth(f):
    """Decorator to require authentication"""
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'username' not in session:
            return jsonify({'error': 'Authentication required'}), 401
        return f(*args, **kwargs)
    return decorated_function


def require_admin(f):
    """Decorator to require admin role"""
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'username' not in session:
            return jsonify({'error': 'Authentication required'}), 401
        if session.get('role') != 'admin':
            return jsonify({'error': 'Admin access required'}), 403
        return f(*args, **kwargs)
    return decorated_function


@auth_bp.route('/register', methods=['POST'])
def register():
    """Register a new user"""
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        username = data.get('username')
        email = data.get('email')
        password = data.get('password')
        role = data.get('role', 'user')

        # Validation
        if not username or not email or not password:
            return jsonify({'error': 'Username, email, and password are required'}), 400
        
        if len(username) < 3:
            return jsonify({'error': 'Username must be at least 3 characters long'}), 400
        
        if len(password) < 6:
            return jsonify({'error': 'Password must be at least 6 characters long'}), 400
        
        # Check if user already exists
        if db_manager.user_exists(username, email):
            return jsonify({'error': 'Username or email already exists'}), 409

        # Create user
        if db_manager.create_user(username, email, password, role):
            logger.info(f"New user registered: {username}")
            return jsonify({
                'message': 'User registered successfully',
                'user': {
                    'username': username,
                    'email': email,
                    'role': role
                }
            }), 201
        else:
            return jsonify({'error': 'Registration failed. Please try again.'}), 500

    except Exception as e:
        logger.error(f"Registration error: {str(e)}")
        return jsonify({'error': 'Internal server error'}), 500


@auth_bp.route('/login', methods=['POST'])
def login():
    """Login a user"""
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        username = data.get('username')
        password = data.get('password')

        if not username or not password:
            return jsonify({'error': 'Username and password are required'}), 400

        # Verify credentials
        if db_manager.verify_password(username, password):
            user = db_manager.get_user_by_username(username)
            
            if not user:
                return jsonify({'error': 'User not found'}), 404
            
            # Set session
            session['username'] = username
            session['user_id'] = user['id']
            session['role'] = user['role']
            session.permanent = True
            
            logger.info(f"User logged in: {username}")
            
            return jsonify({
                'message': 'Login successful',
                'user': {
                    'username': username,
                    'email': user['email'],
                    'role': user['role']
                }
            }), 200
        else:
            logger.warning(f"Failed login attempt for username: {username}")
            return jsonify({'error': 'Invalid username or password'}), 401

    except Exception as e:
        logger.error(f"Login error: {str(e)}")
        return jsonify({'error': 'Internal server error'}), 500


@auth_bp.route('/logout', methods=['POST'])
def logout():
    """Logout a user"""
    try:
        username = session.get('username', 'Unknown')
        session.clear()
        logger.info(f"User logged out: {username}")
        return jsonify({'message': 'Logged out successfully'}), 200
    except Exception as e:
        logger.error(f"Logout error: {str(e)}")
        return jsonify({'error': 'Internal server error'}), 500


@auth_bp.route('/me', methods=['GET'])
def get_current_user():
    """Get current authenticated user info"""
    try:
        username = session.get('username')
        
        if not username:
            return jsonify({'error': 'Not authenticated'}), 401

        user = db_manager.get_user_by_username(username)
        
        if user:
            return jsonify({
                'user': {
                    'id': user['id'],
                    'username': username,
                    'email': user['email'],
                    'role': user['role'],
                    'created_at': user['created_at'].isoformat() if user.get('created_at') else None
                }
            }), 200
        else:
            session.clear()
            return jsonify({'error': 'User not found'}), 404

    except Exception as e:
        logger.error(f"Get current user error: {str(e)}")
        return jsonify({'error': 'Internal server error'}), 500


@auth_bp.route('/check', methods=['GET'])
def check_auth():
    """Quick check if user is authenticated"""
    try:
        if 'username' in session:
            return jsonify({
                'authenticated': True,
                'username': session.get('username'),
                'role': session.get('role')
            }), 200
        else:
            return jsonify({'authenticated': False}), 401
    except Exception as e:
        logger.error(f"Auth check error: {str(e)}")
        return jsonify({'error': 'Internal server error'}), 500


@auth_bp.route('/users', methods=['GET'])
@require_admin
def get_all_users():
    """Get all users (admin only)"""
    try:
        users = db_manager.get_all_users()
        return jsonify({'users': users}), 200
    except Exception as e:
        logger.error(f"Get all users error: {str(e)}")
        return jsonify({'error': 'Internal server error'}), 500


@auth_bp.route('/users/<username>/role', methods=['PUT'])
@require_admin
def update_user_role(username):
    """Update user role (admin only)"""
    try:
        data = request.get_json()
        new_role = data.get('role')
        
        if new_role not in ['user', 'admin']:
            return jsonify({'error': 'Invalid role. Must be "user" or "admin"'}), 400
        
        if db_manager.update_user_role(username, new_role):
            logger.info(f"User role updated: {username} -> {new_role}")
            return jsonify({'message': f'User role updated to {new_role}'}), 200
        else:
            return jsonify({'error': 'Failed to update user role'}), 500
    except Exception as e:
        logger.error(f"Update user role error: {str(e)}")
        return jsonify({'error': 'Internal server error'}), 500


@auth_bp.route('/users/<username>', methods=['DELETE'])
@require_admin
def delete_user(username):
    """Delete a user (admin only)"""
    try:
        if session.get('username') == username:
            return jsonify({'error': 'Cannot delete your own account'}), 400
        
        if db_manager.delete_user(username):
            logger.info(f"User deleted: {username}")
            return jsonify({'message': 'User deleted successfully'}), 200
        else:
            return jsonify({'error': 'Failed to delete user'}), 500
    except Exception as e:
        logger.error(f"Delete user error: {str(e)}")
        return jsonify({'error': 'Internal server error'}), 500