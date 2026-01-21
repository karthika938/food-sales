import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Button,
  CircularProgress,
  Alert,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Grid,
  useTheme,
  alpha,
} from '@mui/material';
import {
  AutoAwesome,
  TrendingUp,
  Download,
  Refresh,
  ShowChart,
  Assessment,
  CalendarToday,
  Speed,
  DataUsage,
  Timeline,
} from '@mui/icons-material';
import { motion, AnimatePresence } from 'framer-motion';

const API_URL = 'http://localhost:5000/api/forecasting';

// Check for reduced motion preference
const prefersReducedMotion = typeof window !== 'undefined' 
  ? window.matchMedia('(prefers-reduced-motion: reduce)').matches 
  : false;

// Animation variants
const cardVariants = {
  hidden: { opacity: 0, y: 50 },
  visible: (i) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.6,
      ease: [0.25, 0.46, 0.45, 0.94],
      delay: prefersReducedMotion ? 0 : i * 0.1,
    },
  }),
};

const interactionVariants = {
  whileHover: { 
    scale: 1.02, 
    y: -5, 
    transition: { duration: 0.2, ease: "easeOut" } 
  },
  whileTap: { 
    scale: 0.98, 
    transition: { duration: 0.1 } 
  },
};

// Enhanced Metric Card Component
const MetricCard = ({ title, value, icon: Icon, index, color = 'primary' }) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const getColorStyles = () => {
    const colors = {
      primary: {
        bg: isDark ? 'rgba(0,217,255,0.1)' : '#e3f2fd',
        iconBg: isDark ? 'rgba(0,217,255,0.2)' : 'rgba(25,118,210,0.1)',
        color: theme.palette.primary.main
      },
      success: {
        bg: isDark ? 'rgba(76,175,80,0.1)' : '#e8f5e9',
        iconBg: isDark ? 'rgba(76,175,80,0.2)' : 'rgba(76,175,80,0.1)',
        color: theme.palette.success.main
      },
      warning: {
        bg: isDark ? 'rgba(255,193,7,0.1)' : '#fff3e0',
        iconBg: isDark ? 'rgba(255,193,7,0.2)' : 'rgba(255,193,7,0.1)',
        color: theme.palette.warning.main
      },
      info: {
        bg: isDark ? 'rgba(33,150,243,0.1)' : '#e1f5fe',
        iconBg: isDark ? 'rgba(33,150,243,0.2)' : 'rgba(33,150,243,0.1)',
        color: theme.palette.info.main
      }
    };
    return colors[color] || colors.primary;
  };

  const styles = getColorStyles();

  return (
    <motion.div
      variants={cardVariants}
      initial="hidden"
      animate="visible"
      custom={index}
      {...interactionVariants}
    >
      <Card sx={{ 
        height: '100%',
        bgcolor: styles.bg,
        backdropFilter: 'blur(10px)',
        boxShadow: isDark ? '0 8px 32px rgba(0, 0, 0, 0.4)' : '0 4px 20px rgba(0, 0, 0, 0.12)',
        transition: 'all 0.3s ease',
        cursor: 'pointer',
        border: `1px solid ${alpha(styles.color, 0.1)}`
      }}>
        <CardContent sx={{ p: 2 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={500}>
              {title}
            </Typography>
            <Box sx={{ 
              bgcolor: styles.iconBg,
              p: 0.5,
              borderRadius: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Icon sx={{ fontSize: 20, color: styles.color }} />
            </Box>
          </Box>
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ 
              duration: 0.8, 
              delay: prefersReducedMotion ? 0 : index * 0.1 + 0.3,
              type: "spring",
              stiffness: 300
            }}
          >
            <Typography variant="h5" fontWeight="bold" sx={{ color: styles.color }}>
              {value}
            </Typography>
          </motion.div>
        </CardContent>
      </Card>
    </motion.div>
  );
};

// Enhanced Data Table Component (Fixed Header with Vertical Body Scroll)
const DataTable = ({ data }) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  if (!data || data.length === 0) {
    return (
      <Alert severity="info" sx={{ borderRadius: 2 }}>
        No data to display.
      </Alert>
    );
  }
  
  const headers = Object.keys(data[0]);
  
  const convertToCSV = () => {
    const csvHeaders = headers.join(',');
    const csvRows = data.map(row => 
      headers.map(header => {
        const cell = row[header];
        if (typeof cell === 'string' && (cell.includes(',') || cell.includes('"'))) {
          return `"${cell.replace(/"/g, '""')}"`;
        }
        return cell;
      }).join(',')
    );
    return [csvHeaders, ...csvRows].join('\n');
  };
  
  const downloadCSV = () => {
    const csv = convertToCSV();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    const timestamp = new Date().toISOString().slice(0, 10);
    
    link.setAttribute('href', url);
    link.setAttribute('download', `forecast_data_${timestamp}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <Box sx={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        mb: 3 
      }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <DataUsage sx={{ color: 'primary.main' }} />
          <Typography variant="h6" fontWeight={600}>
            Forecast Data Table
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<Download />}
          onClick={downloadCSV}
          sx={{ 
            borderRadius: 2,
            textTransform: 'none',
            fontWeight: 600
          }}
        >
          Download CSV
        </Button>
      </Box>
      
      <Paper sx={{ 
        borderRadius: 2,
        boxShadow: isDark ? '0 4px 20px rgba(0,0,0,0.5)' : '0 2px 12px rgba(0,0,0,0.08)',
        border: 1,
        borderColor: 'divider',
        overflow: 'hidden' // Ensures clean borders with scroll
      }}>
        {/* Fixed Header */}
        <Table sx={{ tableLayout: 'fixed', width: '100%' }}>
          <TableHead sx={{ 
            position: 'relative',
            zIndex: 2 // Ensures header above body
          }}>
            <TableRow>
              {headers.map(key => (
                <TableCell 
                  key={key} 
                  sx={{ 
                    fontWeight: 700,
                    bgcolor: isDark ? 'rgba(0,217,255,0.1)' : '#f8f9fa',
                    color: 'primary.main',
                    textTransform: 'uppercase',
                    fontSize: '0.75rem',
                    borderBottom: 2,
                    borderColor: 'divider',
                    position: 'sticky',
                    top: 0,
                    zIndex: 3,
                    minWidth: 120 // Ensures consistent column widths
                  }}
                >
                  {key.replace(/_/g, ' ')}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
        </Table>
        
        {/* Scrollable Body */}
        <Box sx={{ 
          maxHeight: 400, // Adjustable scrollable height for body
          overflowY: 'auto',
          overflowX: 'hidden', // Only vertical scroll
          '&::-webkit-scrollbar': {
            width: 6,
            backgroundColor: isDark ? '#333' : '#f1f1f1',
          },
          '&::-webkit-scrollbar-thumb': {
            backgroundColor: isDark ? '#555' : '#c1c1c1',
            borderRadius: 3,
          }
        }}>
          <Table sx={{ tableLayout: 'fixed', width: '100%' }}>
            <TableBody>
              {data.map((row, index) => (
                <TableRow 
                  key={index} 
                  hover
                  sx={{
                    '&:hover': {
                      bgcolor: isDark ? 'rgba(0,217,255,0.05)' : alpha(theme.palette.primary.main, 0.05)
                    }
                  }}
                >
                  {headers.map(header => (
                    <TableCell 
                      key={header} 
                      sx={{ 
                        py: 1.5,
                        borderBottom: 1,
                        borderColor: 'divider',
                        minWidth: 120 // Matches header width
                      }}
                    >
                      {row[header]}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      </Paper>
      
      <Box sx={{ 
        mt: 2, 
        p: 2, 
        bgcolor: isDark ? 'rgba(0,217,255,0.05)' : '#f8f9fa',
        borderRadius: 2,
        textAlign: 'center'
      }}>
        <Typography variant="body2" fontWeight={500} color="primary">
          Total Records: {data.length}
        </Typography>
      </Box>
    </motion.div>
  );
};

// Enhanced Results View Component
const ResultsView = ({ forecastData, onRecalculate, currentSelections }) => {
  const [activeTab, setActiveTab] = useState('forecast');
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const renderPlot = () => {
    if (!forecastData?.plot_json) return null;

    try {
      const plotSpec = JSON.parse(forecastData.plot_json);
      
      // Dynamically load Plotly
      const Plot = require('react-plotly.js').default;
      
      // Enhance data traces with better hover styling
      const enhancedData = plotSpec.data.map(trace => ({
        ...trace,
        hoverlabel: {
          bgcolor: isDark ? '#ffffff' : '#1a1a1a',
          font: {
            family: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
            size: 13,
            color: isDark ? '#000000' : '#ffffff'
          },
          bordercolor: isDark ? '#00d9ff' : '#1976d2',
          namelength: -1
        },
        hovertemplate: trace.hovertemplate || undefined
      }));
      
      // Helper function to merge axis title font colors
      const mergeAxisTitleFont = (axis) => {
        if (!axis) return { title: { font: { color: theme.palette.text.primary } } };
        const title = axis.title || {};
        const font = title.font || {};
        return {
          ...axis,
          title: {
            ...title,
            font: {
              ...font,
              color: theme.palette.text.primary
            }
          }
        };
      };
      
      return (
        <Plot
          key={`${isDark ? 'dark' : 'light'}-plot`} // Force re-render on theme change
          data={enhancedData}
          layout={{
            ...plotSpec.layout,
            autosize: true,
            height: 500,
            paper_bgcolor: isDark ? 'rgba(0,0,0,0)' : 'rgba(255,255,255,0)',
            plot_bgcolor: isDark ? 'rgba(0,0,0,0)' : 'rgba(255,255,255,0)',
            font: { 
              color: theme.palette.text.primary,
              family: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
            },
            xaxis: mergeAxisTitleFont(plotSpec.layout?.xaxis),
            yaxis: mergeAxisTitleFont(plotSpec.layout?.yaxis),
            hoverlabel: {
              bgcolor: isDark ? '#ffffff' : '#1a1a1a',
              font: {
                family: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
                size: 13,
                color: isDark ? '#000000' : '#ffffff'
              },
              bordercolor: isDark ? '#00d9ff' : '#1976d2'
            },
            hovermode: 'closest'
          }}
          useResizeHandler
          style={{ width: '100%' }}
          config={{ 
            responsive: true, 
            displayModeBar: true,
            displaylogo: false,
            modeBarButtonsToRemove: ['lasso2d', 'select2d']
          }}
        />
      );
    } catch (e) {
      console.error('Plot error:', e);
      return (
        <Alert severity="error" sx={{ borderRadius: 2 }}>
          Error rendering plot: {e.message}
        </Alert>
      );
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      {/* Header */}
      <Box sx={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        mb: 4,
        flexWrap: 'wrap',
        gap: 2
      }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Box sx={{
            bgcolor: isDark ? 'rgba(0,217,255,0.2)' : 'rgba(25,118,210,0.1)',
            p: 1.5,
            borderRadius: 2,
            display: 'flex'
          }}>
            <TrendingUp sx={{ fontSize: 32, color: 'primary.main' }} />
          </Box>
          <Typography variant="h5" fontWeight="bold" color="primary">
            Forecast Analysis Results
          </Typography>
        </Box>
        <Button
          variant="outlined"
          startIcon={<Refresh />}
          onClick={onRecalculate}
          sx={{ 
            borderRadius: 2,
            textTransform: 'none',
            fontWeight: 600
          }}
        >
          Reconfigure
        </Button>
      </Box>

      {/* Current Selection Info */}
      <Card sx={{ 
        mb: 3, 
        bgcolor: isDark ? 'rgba(0,217,255,0.1)' : '#e3f2fd',
        border: 1,
        borderColor: 'primary.main',
        boxShadow: isDark ? '0 4px 20px rgba(0,0,0,0.5)' : '0 2px 12px rgba(0,0,0,0.08)'
      }}>
        <CardContent sx={{ p: 2.5 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
            <Assessment sx={{ color: 'primary.main', fontSize: 20 }} />
            <Typography variant="body2" fontWeight={600} color="primary.main">
              Configuration Summary
            </Typography>
          </Box>
          <Typography variant="body2" color="text.secondary">
            <strong>Store:</strong> {currentSelections.store} | 
            <strong> Category:</strong> {currentSelections.category} | 
            <strong> Product:</strong> {currentSelections.product} | 
            <strong> Horizon:</strong> {currentSelections.months} months
          </Typography>
        </CardContent>
      </Card>

      {/* Metrics */}
      <Grid container spacing={2} sx={{ mb: 4 }}>
        <Grid item xs={6} md={3}>
          <MetricCard 
            title="Total Forecast (Qty)" 
            value={forecastData.summary_metrics.total_forecast} 
            icon={Timeline}
            index={0}
            color="primary"
          />
        </Grid>
        <Grid item xs={6} md={3}>
          <MetricCard 
            title="Avg Daily Forecast" 
            value={forecastData.summary_metrics.avg_daily_forecast} 
            icon={Speed}
            index={1}
            color="success"
          />
        </Grid>
        <Grid item xs={6} md={3}>
          <MetricCard 
            title="Growth vs Last Period" 
            value={forecastData.summary_metrics.growth_vs_last_period} 
            icon={TrendingUp}
            index={2}
            color="warning"
          />
        </Grid>
        <Grid item xs={6} md={3}>
          <MetricCard 
            title="Historical Data Points" 
            value={forecastData.summary_metrics.data_points} 
            icon={DataUsage}
            index={3}
            color="info"
          />
        </Grid>
      </Grid>

      {/* Tab Navigation */}
      <Box sx={{ 
        borderBottom: 2, 
        borderColor: 'divider', 
        mb: 3,
        display: 'flex',
        gap: 1
      }}>
        <Button
          variant={activeTab === 'forecast' ? 'contained' : 'text'}
          onClick={() => setActiveTab('forecast')}
          startIcon={<ShowChart />}
          sx={{ 
            borderRadius: '8px 8px 0 0',
            textTransform: 'none',
            fontWeight: 600,
            px: 3
          }}
        >
          Forecast Chart
        </Button>
        <Button
          variant={activeTab === 'data' ? 'contained' : 'text'}
          onClick={() => setActiveTab('data')}
          startIcon={<DataUsage />}
          sx={{ 
            borderRadius: '8px 8px 0 0',
            textTransform: 'none',
            fontWeight: 600,
            px: 3
          }}
        >
          Data Table
        </Button>
      </Box>

      {/* Content */}
      <AnimatePresence mode="wait">
        {activeTab === 'forecast' ? (
          <motion.div
            key="forecast"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            transition={{ duration: 0.3 }}
          >
            <Card sx={{ 
              p: 3,
              boxShadow: isDark ? '0 8px 32px rgba(0, 0, 0, 0.4)' : '0 4px 20px rgba(0, 0, 0, 0.12)',
              borderRadius: 3
            }}>
              {renderPlot()}
            </Card>
          </motion.div>
        ) : (
          <motion.div
            key="data"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.3 }}
          >
            <DataTable data={forecastData.forecast_table} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

// Main Forecasting Dashboard Component
function ForecastingDashboard({ selections, advSettings, filters }) {
  const [appState, setAppState] = useState('CONFIG');
  const [forecastData, setForecastData] = useState(null);
  const [error, setError] = useState('');
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  useEffect(() => {
    setError('');
  }, [selections]);

  const handleGenerateForecast = async () => {
    if (!selections.store) {
      setError('Please select a Store to run the forecast.');
      return;
    }

    setAppState('LOADING');
    setError('');
    setForecastData(null);

    const payload = {
      store: selections.store,
      category: selections.category,
      product: selections.product,
      months: parseInt(selections.months),
      aggregation_scale: selections.aggregation_scale || 'D',
      include_holidays: advSettings.include_holidays,
      seasonality_mode: advSettings.seasonality_mode,
      confidence_interval: advSettings.confidence_interval,
      changepoint_prior: advSettings.changepoint_prior,
      include_historical: advSettings.include_historical
    };

    try {
      const response = await fetch(`${API_URL}/generate`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || `Server error: ${response.status}`);
      }

      setForecastData(data);
      setAppState('RESULTS');
    } catch (err) {
      const msg = err.message.includes('Failed to fetch')
        ? 'Server connection error. Ensure the Python backend is running on http://localhost:5000'
        : err.message;
      setError(msg);
      setAppState('CONFIG');
    }
  };

  const isReady = !!selections.store;
  const isLoading = appState === 'LOADING';

  return (
    <Box sx={{ width: '100%' }}>
      {/* Error Alert */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
          >
            <Alert 
              severity="error" 
              sx={{ mb: 3, borderRadius: 2 }} 
              onClose={() => setError('')}
            >
              {error}
            </Alert>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Loading State */}
      {appState === 'LOADING' && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5 }}
        >
          <Box sx={{ 
            display: 'flex', 
            flexDirection: 'column',
            justifyContent: 'center', 
            alignItems: 'center', 
            minHeight: '60vh',
            gap: 3
          }}>
            <Box sx={{ position: 'relative' }}>
              <CircularProgress size={80} thickness={4} />
              <Box sx={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)'
              }}>
                <AutoAwesome sx={{ fontSize: 40, color: 'primary.main' }} />
              </Box>
            </Box>
            
            <Card sx={{ 
              mt: 2,
              bgcolor: isDark ? 'rgba(0,217,255,0.1)' : '#e3f2fd',
              border: 1,
              borderColor: 'primary.main'
            }}>
              <CardContent sx={{ p: 2 }}>
                <Typography variant="caption" color="primary.main" display="block">
                  <strong>Store:</strong> {selections.store}
                </Typography>
                <Typography variant="caption" color="primary.main" display="block">
                  <strong>Category:</strong> {selections.category}
                </Typography>
                <Typography variant="caption" color="primary.main" display="block">
                  <strong>Product:</strong> {selections.product}
                </Typography>
              </CardContent>
            </Card>
          </Box>
        </motion.div>
      )}

      {/* Results State */}
      {appState === 'RESULTS' && forecastData && (
        <ResultsView
          forecastData={forecastData}
          onRecalculate={() => setAppState('CONFIG')}
          currentSelections={selections}
        />
      )}

      {/* Config State - Welcome Screen */}
      {appState === 'CONFIG' && !isLoading && (
        <Box sx={{ width: '100%' }}>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            {/* Welcome Section */}
            <Box sx={{ 
              display: 'flex', 
              flexDirection: 'column',
              justifyContent: 'center', 
              alignItems: 'center', 
              minHeight: '40vh',
              textAlign: 'center',
              mb: 4
            }}>
              <motion.div
                animate={{ 
                  rotate: [0, 360],
                  scale: [1, 1.1, 1]
                }}
                transition={{ 
                  duration: 3,
                  repeat: Infinity,
                  ease: "easeInOut"
                }}
              >
                <Box sx={{
                  bgcolor: isDark ? 'rgba(0,217,255,0.2)' : 'rgba(25,118,210,0.1)',
                  p: 3,
                  borderRadius: '50%',
                  display: 'inline-flex',
                  mb: 3
                }}>
                  <AutoAwesome sx={{ fontSize: 80, color: 'primary.main' }} />
                </Box>
              </motion.div>
              
              {/* Current Configuration Display */}
              <Card sx={{ 
                maxWidth: 700, 
                width: '100%', 
                mt: 2,
                boxShadow: isDark ? '0 8px 32px rgba(0, 0, 0, 0.4)' : '0 4px 20px rgba(0, 0, 0, 0.12)',
                borderRadius: 3
              }}>
                <CardContent sx={{ p: 3 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 3 }}>
                    <Assessment sx={{ color: 'primary.main' }} />
                    <Typography variant="h6" color="primary" fontWeight={600}>
                      Current Configuration
                    </Typography>
                  </Box>
                  
                  <Grid container spacing={3}>
                    <Grid item xs={6}>
                      <Box sx={{ 
                        bgcolor: isDark ? 'rgba(0,217,255,0.05)' : '#f8f9fa',
                        p: 2,
                        borderRadius: 2,
                        border: 1,
                        borderColor: 'divider'
                      }}>
                        <Typography variant="caption" color="text.secondary" display="block" gutterBottom>
                          Store
                        </Typography>
                        <Typography variant="body1" fontWeight={600}>
                          {selections.store || 'Not selected'}
                        </Typography>
                      </Box>
                    </Grid>
                    <Grid item xs={6}>
                      <Box sx={{ 
                        bgcolor: isDark ? 'rgba(76,175,80,0.05)' : '#f8f9fa',
                        p: 2,
                        borderRadius: 2,
                        border: 1,
                        borderColor: 'divider'
                      }}>
                        <Typography variant="caption" color="text.secondary" display="block" gutterBottom>
                          Category
                        </Typography>
                        <Typography variant="body1" fontWeight={600}>
                          {selections.category}
                        </Typography>
                      </Box>
                    </Grid>
                    <Grid item xs={6}>
                      <Box sx={{ 
                        bgcolor: isDark ? 'rgba(255,193,7,0.05)' : '#f8f9fa',
                        p: 2,
                        borderRadius: 2,
                        border: 1,
                        borderColor: 'divider'
                      }}>
                        <Typography variant="caption" color="text.secondary" display="block" gutterBottom>
                          Product
                        </Typography>
                        <Typography variant="body1" fontWeight={600}>
                          {selections.product}
                        </Typography>
                      </Box>
                    </Grid>
                    <Grid item xs={6}>
                      <Box sx={{ 
                        bgcolor: isDark ? 'rgba(156,39,176,0.05)' : '#f8f9fa',
                        p: 2,
                        borderRadius: 2,
                        border: 1,
                        borderColor: 'divider'
                      }}>
                        <Typography variant="caption" color="text.secondary" display="block" gutterBottom>
                          Forecast Horizon
                        </Typography>
                        <Typography variant="body1" fontWeight={600}>
                          {selections.months} months
                        </Typography>
                      </Box>
                    </Grid>
                  </Grid>

                  <Box sx={{ 
                    mt: 3, 
                    pt: 3, 
                    borderTop: 1,
                    borderColor: 'divider'
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <CalendarToday sx={{ fontSize: 18, color: 'primary.main' }} />
                      <Typography variant="body2" color="primary.main" fontWeight={600}>
                        Model Settings
                      </Typography>
                    </Box>
                    <Grid container spacing={2}>
                      <Grid item xs={6}>
                        <Typography variant="caption" color="text.secondary">
                          Seasonality: <strong>{advSettings.seasonality_mode}</strong>
                        </Typography>
                      </Grid>
                      <Grid item xs={6}>
                        <Typography variant="caption" color="text.secondary">
                          Confidence: <strong>{(advSettings.confidence_interval * 100).toFixed(0)}%</strong>
                        </Typography>
                      </Grid>
                      <Grid item xs={6}>
                        <Typography variant="caption" color="text.secondary">
                          Trend Sensitivity: <strong>{advSettings.changepoint_prior.toFixed(2)}</strong>
                        </Typography>
                      </Grid>
                      <Grid item xs={6}>
                        <Typography variant="caption" color="text.secondary">
                          Holidays: <strong>{advSettings.include_holidays ? 'Included' : 'Excluded'}</strong>
                        </Typography>
                      </Grid>
                    </Grid>
                  </Box>
                </CardContent>
              </Card>

              {/* Generate Button */}
              <motion.div
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <Button
                  variant="contained"
                  size="large"
                  onClick={handleGenerateForecast}
                  disabled={isLoading || !isReady}
                  startIcon={isLoading ? <CircularProgress size={20} color="inherit" /> : <AutoAwesome />}
                  sx={{ 
                    mt: 4,
                    py: 1.8,
                    px: 5,
                    fontSize: '1.1rem',
                    borderRadius: 3,
                    textTransform: 'none',
                    fontWeight: 700,
                    boxShadow: isDark 
                      ? '0 8px 32px rgba(0, 217, 255, 0.3)' 
                      : '0 4px 20px rgba(25, 118, 210, 0.3)',
                    background: isDark
                      ? 'linear-gradient(45deg, #00d9ff, #00f0ff)'
                      : 'linear-gradient(45deg, #1976d2, #42a5f5)',
                    '&:hover': {
                      boxShadow: isDark 
                        ? '0 12px 40px rgba(0, 217, 255, 0.4)' 
                        : '0 6px 24px rgba(25, 118, 210, 0.4)',
                    }
                  }}
                >
                  {isLoading ? 'Training Model...' : 'Generate Forecast'}
                </Button>
              </motion.div>

              {!isReady && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                >
                  <Alert 
                    severity="warning" 
                    sx={{ 
                      mt: 3, 
                      maxWidth: 600,
                      borderRadius: 2,
                      border: 1,
                      borderColor: 'warning.main'
                    }}
                    icon={<Assessment />}
                  >
                    Please select a store from the sidebar to continue
                  </Alert>
                </motion.div>
              )}
            </Box>
          </motion.div>
        </Box>
      )}
    </Box>
  );
}

export default ForecastingDashboard;