import React, { useState } from 'react';
import axios from 'axios';
import {
  Box,
  Typography,
  TextField,
  Button,
  Alert,
  Dialog,
  Avatar,
  Divider,
  ThemeProvider,
  createTheme,
  CssBaseline,
  Switch,
  Paper
} from '@mui/material';
import {
  LockOutlined as LockIcon,
  Person,
  Brightness4,
  Brightness7,
  ElectricBolt
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';

const AUTH_URL = 'http://localhost:5000/auth';

function LoginDialog({ open, onClose, onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [darkMode, setDarkMode] = useState(true);
  const navigate = useNavigate();

  // Create theme based on mode (matching App.js)
  const theme = createTheme({
    palette: {
      mode: darkMode ? 'dark' : 'light',
      primary: {
        main: darkMode ? '#00d9ff' : '#1976d2',
      },
      secondary: {
        main: darkMode ? '#ff4081' : '#dc004e',
      },
      background: {
        default: darkMode ? '#0a1929' : '#f5f7fa',
        paper: darkMode ? '#132f4c' : '#ffffff',
      },
      text: {
        primary: darkMode ? '#e3f2fd' : '#1a1a1a',
        secondary: darkMode ? '#b0bec5' : '#666666',
      },
    },
    typography: {
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    },
    components: {
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            textTransform: 'none',
            fontWeight: 600,
          },
        },
      },
      MuiTextField: {
        styleOverrides: {
          root: {
            '& .MuiOutlinedInput-root': {
              borderRadius: 8,
            },
          },
        },
      },
    },
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (isRegisterMode) {
      // Registration
      if (password !== confirmPassword) {
        setError('Passwords do not match');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters long');
        return;
      }
      try {
        // Check if username looks like an email
        let actualUsername = username;
        let actualEmail = username;
        
        // If username contains @, treat it as email and extract username
        if (username.includes('@')) {
          actualUsername = username.split('@')[0]; // Use part before @ as username
          actualEmail = username;
        } else {
          // If no @, use username and generate email
          actualEmail = `${username}@example.com`;
        }
        
        await axios.post(`${AUTH_URL}/register`, { 
          username: actualUsername, 
          email: actualEmail, 
          password 
        }, { withCredentials: true });
        
        setSuccess('Registration successful! You can now login.');
        setTimeout(() => {
          setIsRegisterMode(false);
          setSuccess('');
          setPassword('');
          setConfirmPassword('');
          setUsername(''); // Clear username too
        }, 2000);
      } catch (err) {
        setError(err.response?.data?.error || 'Registration failed');
      }
    } else {
      // Login
      try {
        // If username looks like an email, extract the username part
        let loginUsername = username;
        if (username.includes('@')) {
          loginUsername = username.split('@')[0];
        }
        
        await axios.post(`${AUTH_URL}/login`, { 
          username: loginUsername, 
          password 
        }, { withCredentials: true });
        
        onLogin();
        onClose();
        navigate('/dashboard');
      } catch (err) {
        setError(err.response?.data?.error || 'Login failed');
      }
    }
  };

  const handleModeSwitch = () => {
    setIsRegisterMode(!isRegisterMode);
    setError('');
    setSuccess('');
    setPassword('');
    setConfirmPassword('');
    setUsername(''); // Clear username on mode switch
  };

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Dialog 
        open={open} 
        onClose={onClose} 
        maxWidth="xs" 
        fullWidth 
        sx={{ 
          '& .MuiDialog-paper': { 
            borderRadius: 4,
            bgcolor: 'background.default',
            backgroundImage: 'none',
            boxShadow: darkMode 
              ? '0 8px 32px rgba(0,0,0,0.5)' 
              : '0 4px 20px rgba(0,0,0,0.12)',
          } 
        }}
      >
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            p: 4,
            bgcolor: 'background.paper',
            borderRadius: 3,
            position: 'relative'
          }}
        >
          {/* Theme Toggle */}
          <Box sx={{ position: 'absolute', top: 16, right: 16, display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography variant="caption" color="text.secondary">
              {darkMode ? 'Dark' : 'Light'}
            </Typography>
            <Switch
              checked={darkMode}
              onChange={() => setDarkMode(!darkMode)}
              icon={<Brightness7 sx={{ fontSize: 16 }} />}
              checkedIcon={<Brightness4 sx={{ fontSize: 16 }} />}
              sx={{
                '& .MuiSwitch-switchBase.Mui-checked': {
                  color: '#00d9ff',
                },
                '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                  backgroundColor: '#00d9ff',
                },
              }}
            />
          </Box>

          {/* Avatar and Title */}
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5, type: "spring" }}
          >
            <Box sx={{ 
              bgcolor: darkMode ? 'rgba(0,217,255,0.2)' : 'rgba(25,118,210,0.1)',
              p: 2,
              borderRadius: 3,
              mb: 2
            }}>
              <Avatar sx={{ 
                bgcolor: 'primary.main', 
                width: 64, 
                height: 64,
                boxShadow: darkMode ? '0 4px 20px rgba(0,217,255,0.4)' : '0 4px 20px rgba(25,118,210,0.3)'
              }}>
                <LockIcon sx={{ fontSize: 32 }} />
              </Avatar>
            </Box>
          </motion.div>

          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.2, duration: 0.5 }}
          >
            <Typography 
              component="h1" 
              variant="h4" 
              fontWeight={700} 
              sx={{ 
                mb: 1,
                background: darkMode 
                  ? 'linear-gradient(45deg, #00d9ff, #00f0ff)' 
                  : 'linear-gradient(45deg, #1976d2, #42a5f5)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text'
              }}
            >
              {isRegisterMode ? 'Sign Up' : 'Sign In'}
            </Typography>
            <Typography variant="body2" color="text.secondary" align="center">
              Sales Analysis & Forecasting Platform
            </Typography>
          </motion.div>

          {/* Form */}
          <Box component="form" onSubmit={handleSubmit} sx={{ mt: 3, width: '100%' }}>
            <TextField
              margin="normal"
              required
              fullWidth
              id="username"
              label={isRegisterMode ? "Username or Email" : "Username"}
              name="username"
              autoComplete="username"
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              sx={{ 
                mb: 2,
                '& .MuiOutlinedInput-root': {
                  '&:hover fieldset': {
                    borderColor: 'primary.main',
                  },
                }
              }}
            />
            <TextField
              margin="normal"
              required
              fullWidth
              name="password"
              label="Password"
              type="password"
              id="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              sx={{ 
                mb: 2,
                '& .MuiOutlinedInput-root': {
                  '&:hover fieldset': {
                    borderColor: 'primary.main',
                  },
                }
              }}
            />
            {isRegisterMode && (
              <TextField
                margin="normal"
                required
                fullWidth
                name="confirmPassword"
                label="Confirm Password"
                type="password"
                id="confirmPassword"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                sx={{ 
                  mb: 2,
                  '& .MuiOutlinedInput-root': {
                    '&:hover fieldset': {
                      borderColor: 'primary.main',
                    },
                  }
                }}
              />
            )}
            {error && (
              <Alert 
                severity="error" 
                sx={{ 
                  mt: 2, 
                  borderRadius: 2,
                  bgcolor: darkMode ? 'rgba(244,67,54,0.1)' : '#ffebee',
                  border: 1,
                  borderColor: 'error.main'
                }}
              >
                {error}
              </Alert>
            )}
            {success && (
              <Alert 
                severity="success" 
                sx={{ 
                  mt: 2, 
                  borderRadius: 2,
                  bgcolor: darkMode ? 'rgba(76,175,80,0.1)' : '#e8f5e9',
                  border: 1,
                  borderColor: 'success.main'
                }}
              >
                {success}
              </Alert>
            )}
            <Button
              type="submit"
              fullWidth
              variant="contained"
              sx={{
                mt: 3,
                mb: 2,
                py: 1.5,
                borderRadius: 2,
                fontWeight: 600,
                boxShadow: darkMode 
                  ? '0 4px 20px rgba(0,217,255,0.3)' 
                  : '0 4px 12px rgba(25,118,210,0.3)',
                '&:hover': { 
                  boxShadow: darkMode 
                    ? '0 6px 28px rgba(0,217,255,0.4)' 
                    : '0 6px 20px rgba(25,118,210,0.4)',
                  transform: 'translateY(-2px)',
                  transition: 'all 0.3s ease'
                }
              }}
              startIcon={<ElectricBolt />}
            >
              {isRegisterMode ? 'Sign Up' : 'Sign In'}
            </Button>
          </Box>

          {/* Mode Switch */}
          <Box sx={{ mt: 2, mb: 2, width: '100%', textAlign: 'center' }}>
            <Divider sx={{ my: 2 }} />
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              {isRegisterMode ? 'Already have an account?' : "Don't have an account?"}
            </Typography>
            <Button
              type="button"
              fullWidth
              variant="outlined"
              onClick={handleModeSwitch}
              sx={{
                borderRadius: 2,
                fontWeight: 600,
                py: 1.2,
                borderWidth: 2,
                '&:hover': { 
                  borderWidth: 2,
                  transform: 'translateY(-2px)',
                  transition: 'all 0.3s ease'
                }
              }}
            >
              {isRegisterMode ? 'Sign In Instead' : 'Sign Up Instead'}
            </Button>
          </Box>

          {/* Footer Note */}
          <Paper 
            elevation={0} 
            sx={{ 
              mt: 2, 
              p: 2, 
              width: '100%',
              bgcolor: darkMode ? 'rgba(0,217,255,0.05)' : 'rgba(25,118,210,0.05)',
              border: 1,
              borderColor: 'primary.main',
              borderRadius: 2
            }}
          >
            <Typography variant="caption" color="text.secondary" align="center" display="block">
              © 2025 Sales Analysis Platform
            </Typography>
            <Typography variant="caption" color="primary.main" align="center" display="block" fontWeight={600}>
              Real-time Analytics & Forecasting
            </Typography>
          </Paper>
        </Box>
      </Dialog>
    </ThemeProvider>
  );
}

function ProtectedRoute({ children, isAuthenticated }) {
  const navigate = useNavigate();
  
  React.useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  return isAuthenticated ? children : null;
}

export { LoginDialog, ProtectedRoute, AUTH_URL };