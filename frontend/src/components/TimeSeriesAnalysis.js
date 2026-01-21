import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Button,
  Grid,
  CircularProgress,
  Alert,
  Tabs,
  Tab,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Checkbox,
  FormControlLabel,
  Chip,
  useTheme,
  LinearProgress,
  Divider,
  IconButton,
  Tooltip
} from '@mui/material';
import {
  Download as DownloadIcon,
  FilterList as FilterListIcon,
  CalendarToday as CalendarIcon,
  Celebration as CelebrationIcon,
  Insights as InsightsIcon,
  BarChart as BarChartIcon,
  Timeline as TimelineIcon,
  PieChart as PieChartIcon,
  TrendingUp as TrendingUpIcon
} from '@mui/icons-material';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  AreaChart,
  Area,
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';

const API_URL = 'http://localhost:5000/api';

const TimeSeriesAnalysis = ({ filters, formatNumber }) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const [timeSeriesData, setTimeSeriesData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeSubTab, setActiveSubTab] = useState('trends');
  const [currentLevel, setCurrentLevel] = useState(0);
  const [selectedHolidayYear, setSelectedHolidayYear] = useState('all');
  const [selectedHolidayNames, setSelectedHolidayNames] = useState(['all']);
  const [exportLoading, setExportLoading] = useState(false);

  useEffect(() => {
    setCurrentLevel(0);
    loadTimeSeriesData();
  }, [JSON.stringify(filters), activeSubTab]);

  const loadTimeSeriesData = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const filterPayload = {
        filters: {
          ...(filters?.concepts?.length > 0 && { concepts: filters.concepts }),
          ...(filters?.shops?.length > 0 && { shops: filters.shops }),
          ...(filters?.categories?.length > 0 && { categories: filters.categories }),
          ...(filters?.start_date && { start_date: filters.start_date }),
          ...(filters?.end_date && { end_date: filters.end_date })
        }
      };
      
      const response = await axios.post(`${API_URL}/analysis/time-series`, filterPayload);
      setTimeSeriesData(response.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load time-series data');
      console.error('Time-series error:', err);
    } finally {
      setLoading(false);
    }
  };

  const downloadFullDataset = async () => {
    if (!filters) {
      alert('No filters available to export');
      return;
    }

    try {
      setExportLoading(true);
      const filterPayload = {
        filters: {
          ...(filters?.concepts?.length > 0 && { concepts: filters.concepts }),
          ...(filters?.shops?.length > 0 && { shops: filters.shops }),
          ...(filters?.categories?.length > 0 && { categories: filters.categories }),
          ...(filters?.start_date && { start_date: filters.start_date }),
          ...(filters?.end_date && { end_date: filters.end_date })
        },
        export_type: 'all'
      };
      
      const response = await axios.post(`${API_URL}/analysis/time-series/export`, filterPayload, {
        responseType: 'text', // Expect CSV text response
        headers: {
          'Content-Type': 'application/json',
        }
      });
      
      const csvContent = response.data;
      
      // Create and download the CSV file
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `complete_time_series_dataset_${new Date().toISOString().split('T')[0]}.csv`;
      link.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Full export error:', err);
      alert('Failed to export complete time series dataset: ' + (err.response?.data?.error || err.message));
    } finally {
      setExportLoading(false);
    }
  };

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <Box sx={{
          bgcolor: 'background.paper',
          p: 2,
          border: 1,
          borderColor: 'primary.main',
          borderRadius: 1,
          boxShadow: 3,
          color: 'text.primary'
        }}>
          <Typography variant="subtitle2" fontWeight="bold" color="primary.main" gutterBottom>
            {label}
          </Typography>
          {payload.map((entry, index) => (
            <Typography key={index} variant="body2" sx={{ color: entry.color || 'text.primary', mt: 0.5 }}>
              {entry.name}: {entry.name.includes('Revenue') || entry.name.includes('Sales') 
                ? `₹${formatNumber(entry.value)}` 
                : formatNumber(entry.value)}
            </Typography>
          ))}
        </Box>
      );
    }
    return null;
  };

  // UPDATED: Enhanced WeeklyTooltip for recent date + range handling
  const WeeklyTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      const dataPoint = payload[0].payload;
      const minDate = dataPoint.min_date ? new Date(dataPoint.min_date) : null;
      const maxDate = dataPoint.max_date ? new Date(dataPoint.max_date) : null;
      
      // Format recent date (always show max_date)
      const formattedRecentDate = maxDate 
        ? maxDate.toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' })
        : null;
      
      // Determine date display text
      let dateText = 'Aggregated across periods';
      if (maxDate) {
        if (minDate && minDate.getTime() !== maxDate.getTime()) {
          // Multiple dates: Show range (e.g., "From 2 Jan 2023 to 27 Oct 2025")
          const formattedMinDate = minDate.toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' });
          dateText = `From ${formattedMinDate} to ${formattedRecentDate}`;
        } else {
          // Single date: Just show it
          dateText = formattedRecentDate;
        }
      }
      
      return (
        <Box sx={{
          bgcolor: 'background.paper',
          p: 2,
          border: 1,
          borderColor: 'primary.main',
          borderRadius: 1,
          boxShadow: 3,
          color: 'text.primary'
        }}>
          <Typography variant="subtitle2" fontWeight="bold" color="primary.main" gutterBottom>
            Weekday: {label}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Date: {dateText}
          </Typography>
          <Typography variant="body2" sx={{ color: payload[0].color || 'text.primary', mt: 0.5 }}>
            {payload[0].name}: {payload[0].name.includes('Revenue') || payload[0].name.includes('Sales') 
              ? `₹${formatNumber(payload[0].value)}` 
              : formatNumber(payload[0].value)}
          </Typography>
        </Box>
      );
    }
    return null;
  };

  // Updated useMemo for stacked data - FIXED: Use separate 'year' and 'month_name' from backend
  const stackedMonthlyData = useMemo(() => {
    if (!timeSeriesData?.monthly_sales || timeSeriesData.monthly_sales.length === 0) return [];

    // Define month order for proper sorting
    const monthOrder = { 
      'January': 1, 'February': 2, 'March': 3, 'April': 4, 
      'May': 5, 'June': 6, 'July': 7, 'August': 8, 
      'September': 9, 'October': 10, 'November': 11, 'December': 12 
    };

    // Extract unique years - FIXED: Use item.year directly
    const years = [...new Set(timeSeriesData.monthly_sales.map(item => item.year))].filter(y => y != null).sort((a, b) => a - b);

    if (years.length <= 1) {
      // Fallback to original aggregated if only one year
      const monthSums = timeSeriesData.monthly_sales.reduce((acc, item) => {
        const month = item.month_name;
        if (!acc[month]) {
          acc[month] = { month, revenue: 0, sortOrder: monthOrder[month] || 0 };
        }
        acc[month].revenue += parseFloat(item.total_revenue) || 0;
        return acc;
      }, {});
      return Object.values(monthSums)
        .filter(item => item.revenue > 0)
        .sort((a, b) => a.sortOrder - b.sortOrder);
    }

    // Pivot: Group by month, stack revenue by year - FIXED: Use item.year
    const monthData = {};
    timeSeriesData.monthly_sales.forEach(item => {
      const month = item.month_name;
      const year = item.year.toString(); // Ensure string for key

      if (!monthData[month]) {
        monthData[month] = { month, sortOrder: monthOrder[month] || 0 };
      }
      if (!monthData[month][year]) {
        monthData[month][year] = 0;
      }
      monthData[month][year] += parseFloat(item.total_revenue) || 0;
    });

    // Convert to array and add missing years as 0
    return Object.values(monthData)
      .filter(item => Object.values(item).some(val => val > 0)) // Only months with data
      .map(item => {
        years.forEach(year => {
          const yearStr = year.toString();
          if (item[yearStr] === undefined) item[yearStr] = 0;
        });
        return item;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [timeSeriesData?.monthly_sales]);

  // Color palette for years (extend as needed)
  const yearColors = ['#8884d8', '#82ca9d', '#ffc658', '#ff7300', '#a4de6c', '#d0ed57']; // Blue, Green, Orange, etc.

  // Custom Tooltip for Stacked Bars
  const StackedMonthlyTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <Box sx={{
          bgcolor: 'background.paper',
          p: 2,
          border: 1,
          borderColor: 'primary.main',
          borderRadius: 1,
          boxShadow: 3,
          color: 'text.primary'
        }}>
          <Typography variant="subtitle2" fontWeight="bold" color="primary.main" gutterBottom>
            {label}
          </Typography>
          {payload.map((entry, index) => (
            <Typography key={index} variant="body2" sx={{ color: entry.color || 'text.primary', mt: 0.5 }}>
              {entry.name}: ₹{formatNumber(entry.value)}
            </Typography>
          ))}
          <Divider sx={{ my: 1 }} />
          <Typography variant="body2" fontWeight="bold">
            Total: ₹{formatNumber(payload.reduce((sum, p) => sum + p.value, 0))}
          </Typography>
        </Box>
      );
    }
    return null;
  };

  const { 
    daily_sales, 
    monthly_sales, 
    weekly_pattern, 
    best_day, 
    weakest_day,
    weekday_weekend, 
    seasonal_revenue, 
    best_season, 
    weakest_season, 
    avg_seasonal_revenue, 
    holiday_revenue, 
    quarterly_revenue 
  } = timeSeriesData || {};

  const aggregatedQuarterlyData = useMemo(() => {
    if (!quarterly_revenue || quarterly_revenue.length === 0) return [];

    const quarterSums = quarterly_revenue.reduce((acc, item) => {
      const q = item.quarter; // Assuming '1', '2', '3', '4'
      if (!acc[q]) {
        acc[q] = 0;
      }
      acc[q] += parseFloat(item.total_revenue) || 0;
      return acc;
    }, {});

    return Object.entries(quarterSums)
      .map(([q, revenue]) => ({
        quarter: q,
        total_revenue: revenue
      }))
      .sort((a, b) => parseInt(a.quarter) - parseInt(b.quarter));
  }, [quarterly_revenue]);

  const sortedHolidayData = useMemo(() => {
    if (!holiday_revenue) return [];
    return [...holiday_revenue].sort((a, b) => parseFloat(b.total_revenue) - parseFloat(a.total_revenue));
  }, [holiday_revenue]);

  const availableYears = useMemo(() => {
    if (!sortedHolidayData.length) return ['all'];
    const years = [...new Set(sortedHolidayData.map(item => {
      const date = new Date(item.date);
      return date.getFullYear().toString();
    }))].sort((a, b) => parseInt(b) - parseInt(a));
    return ['all', ...years];
  }, [sortedHolidayData]);

  const availableHolidays = useMemo(() => {
    if (!sortedHolidayData.length) return ['all'];
    const holidays = [...new Set(sortedHolidayData.map(item => item.holiday_name))].sort();
    return ['all', ...holidays];
  }, [sortedHolidayData]);

  const filteredHolidayData = useMemo(() => {
    let filtered = sortedHolidayData;
    
    // Filter by year
    if (selectedHolidayYear !== 'all') {
      filtered = filtered.filter(item => {
        const date = new Date(item.date);
        return date.getFullYear().toString() === selectedHolidayYear;
      });
    }
    
    // Filter by holiday names (multi-select)
    if (!selectedHolidayNames.includes('all') && selectedHolidayNames.length > 0) {
      filtered = filtered.filter(item => selectedHolidayNames.includes(item.holiday_name));
    }
    
    return filtered;
  }, [sortedHolidayData, selectedHolidayYear, selectedHolidayNames]);

  const itemsPerLevel = 15;
  const filteredTotalLevels = useMemo(() => 
    Math.ceil(filteredHolidayData.length / itemsPerLevel), 
    [filteredHolidayData.length]
  );

  const filteredDisplayedData = useMemo(() => {
    if (currentLevel === 0) {
      return filteredHolidayData;
    } else {
      const start = (currentLevel - 1) * itemsPerLevel;
      const end = currentLevel * itemsPerLevel;
      return filteredHolidayData.slice(start, end);
    }
  }, [filteredHolidayData, currentLevel, itemsPerLevel]);

  const filteredTotalRevenue = useMemo(() => 
    filteredHolidayData.reduce((sum, item) => sum + parseFloat(item.total_revenue || 0), 0), 
    [filteredHolidayData]
  );

  const filteredTopHoliday = useMemo(() => filteredHolidayData[0] || {}, [filteredHolidayData]);

  const filteredLowestHoliday = useMemo(() => filteredHolidayData[filteredHolidayData.length - 1] || {}, [filteredHolidayData]);

  const hasDuplicateNames = useMemo(() => {
    const nameCounts = filteredDisplayedData.reduce((acc, item) => {
      acc[item.holiday_name] = (acc[item.holiday_name] || 0) + 1;
      return acc;
    }, {});
    return Object.values(nameCounts).some(count => count > 1);
  }, [filteredDisplayedData]);

  const chartHolidayData = useMemo(() => {
    const showYear = hasDuplicateNames;
    return filteredDisplayedData.map(item => {
      const date = new Date(item.date);
      const year = date.getFullYear();
      const display_name = showYear ? `${item.holiday_name} (${year})` : item.holiday_name;
      return { ...item, display_name };
    });
  }, [filteredDisplayedData, hasDuplicateNames]);

  // Holiday filter handlers
  const toggleAllHolidays = () => {
    if (selectedHolidayNames.includes('all')) {
      setSelectedHolidayNames([]);
    } else {
      setSelectedHolidayNames(['all']);
    }
    setCurrentLevel(0);
  };

  const toggleHoliday = (holiday) => {
    let newSelected;
    if (selectedHolidayNames.includes(holiday)) {
      newSelected = selectedHolidayNames.filter(h => h !== holiday);
    } else {
      newSelected = [...selectedHolidayNames.filter(h => h !== 'all'), holiday];
    }
    // If no selections left, default to 'all'
    if (newSelected.length === 0) {
      newSelected = ['all'];
    }
    setSelectedHolidayNames(newSelected);
    setCurrentLevel(0);
  };

  if (loading && !timeSeriesData) { // Only show loading if not just exporting
    return (
      <Box sx={{ 
        display: 'flex', 
        justifyContent: 'center', 
        alignItems: 'center', 
        minHeight: 400,
        flexDirection: 'column',
        gap: 2
      }}>
        <CircularProgress size={48} sx={{ color: 'primary.main' }} />
        <Typography variant="h6" color="primary">
          Loading time-series analysis...
        </Typography>
      </Box>
    );
  }

  if (error) {
    return (
      <Alert severity="error" sx={{ borderRadius: 2 }}>
        {error}
      </Alert>
    );
  }

  if (!timeSeriesData) {
    return (
      <Alert severity="info" sx={{ borderRadius: 2 }}>
        No time-series data available. Please adjust your filters.
      </Alert>
    );
  }

  const handleTabChange = (event, newValue) => {
    setActiveSubTab(newValue);
  };

  const HolidayTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      const dataPoint = payload[0].payload;
      const date = new Date(dataPoint.date);
      const year = date.getFullYear();
      const formattedDate = date.toLocaleDateString('en-IN', { 
        day: 'numeric', 
        month: 'long' 
      });
      return (
        <Box sx={{
          bgcolor: 'background.paper',
          p: 1.5,
          border: 1,
          borderColor: 'primary.main',
          borderRadius: 1,
          boxShadow: 2,
          minWidth: 200,
          color: 'text.primary'
        }}>
          <Typography variant="subtitle2" fontWeight="bold" color="primary.main" gutterBottom>
            Festival: {dataPoint.holiday_name}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
            Year: {year}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
            Date: {formattedDate}
          </Typography>
          <Typography variant="body2" fontWeight="bold" color="primary.main">
            Revenue: ₹{formatNumber(payload[0].value)}
          </Typography>
        </Box>
      );
    }
    return null;
  };

  return (
    <Box sx={{ 
      bgcolor: 'background.default',
      color: 'text.primary',
      borderRadius: 2,
      overflow: 'hidden'
    }}>
      {/* Header Section with Title and Download Button */}
      <Card sx={{ 
        mb: 2, 
        borderRadius: 2,
        boxShadow: isDark ? 3 : 1,
        border: `1px solid ${theme.palette.divider}`
      }}>
        <CardContent sx={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center',
          p: 2
        }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <BarChartIcon color="primary" fontSize="small" />
            <Typography variant="h6" fontWeight={600} color="primary">
              Time Series Analysis
            </Typography>
          </Box>
          <Tooltip title="Download full transaction dataset as CSV">
            <IconButton 
              onClick={downloadFullDataset}
              color="primary"
              size="small"
              sx={{ 
                border: 1, 
                borderColor: 'primary.main',
                borderRadius: 1
              }}
              disabled={exportLoading}
            >
              {exportLoading ? <CircularProgress size={20} /> : <DownloadIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
        </CardContent>
      </Card>

      {/* Sub-tabs */}
      <Tabs 
        value={activeSubTab} 
        onChange={handleTabChange}
        sx={{
          mb: 3,
          '& .MuiTabs-indicator': {
            bgcolor: 'primary.main',
            height: 3
          }
        }}
        variant="fullWidth"
      >
        <Tab 
          label={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <TimelineIcon fontSize="small" />
              Daily/Monthly Trends
            </Box>
          } 
          value="trends"
          sx={{ textTransform: 'none', fontWeight: 500 }}
        />
        <Tab 
          label={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <InsightsIcon fontSize="small" />
              Seasonal Analysis
            </Box>
          } 
          value="seasonal"
          sx={{ textTransform: 'none', fontWeight: 500 }}
        />
        <Tab 
          label={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <CelebrationIcon fontSize="small" />
              Holiday Analysis
            </Box>
          } 
          value="holiday"
          sx={{ textTransform: 'none', fontWeight: 500 }}
        />
      </Tabs>

      {/* Trends Tab Content */}
      {activeSubTab === 'trends' && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {/* Daily Revenue Trend */}
          {daily_sales && daily_sales.length > 0 && (
            <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
              <CardContent sx={{ p: 3 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <TrendingUpIcon color="primary" />
                    <Typography variant="h6" fontWeight={600} color="primary">
                      Daily Revenue Trend
                    </Typography>
                  </Box>
                </Box>
                <ResponsiveContainer width="100%" height={450} key={JSON.stringify(daily_sales)}>
                  <AreaChart data={daily_sales} margin={{ top: 5, right: 30, left: 60, bottom: 40 }}>
                    <defs>
                      <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={theme.palette.primary.main} stopOpacity={0.8}/>
                        <stop offset="95%" stopColor={theme.palette.primary.main} stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                    <XAxis 
                      dataKey="date" 
                      tick={{ fontSize: 11, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                      angle={-45}
                      textAnchor="end"
                      height={100}
                      label={{
                        value: 'Date',
                        position: 'bottom',
                        offset: 25,
                        style: { fontWeight: 'bold', fill: theme.palette.text.primary, fontSize: '14px' }
                      }}
                    />
                    <YAxis 
                      tick={{ fontSize: 12, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                      tickFormatter={(value) => `₹${formatNumber(value)}`}
                      label={{
                        value: 'Revenue (₹)',
                        angle: -90,
                        position: 'insideLeft',
                        style: { fontWeight: 'bold', fill: theme.palette.text.primary, fontSize: '14px' },
                        offset: -10
                      }}
                    />
                    <RechartsTooltip content={<CustomTooltip />} />
                    <Area
                      isAnimationActive={false}
                      type="monotone"
                      dataKey="total_revenue"
                      name="Daily Revenue"
                      stroke={theme.palette.primary.main}
                      fillOpacity={1}
                      fill="url(#colorRevenue)"
                    />
                  </AreaChart>
                </ResponsiveContainer>

                <Box sx={{ 
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
                  gap: 2,
                  mt: 3,
                  p: 2,
                  bgcolor: 'background.paper',
                  borderRadius: 1,
                  border: 1,
                  borderColor: 'divider'
                }}>
                  <Box>
                    <Typography variant="caption" color="text.secondary" fontWeight={500}>
                      Total Days
                    </Typography>
                    <Typography variant="h5" fontWeight="bold" color="primary">
                      {daily_sales.length}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary" fontWeight={500}>
                      Avg Daily Revenue
                    </Typography>
                    <Typography variant="h5" fontWeight="bold" color="success.main">
                      ₹{formatNumber(daily_sales.reduce((sum, d) => sum + d.total_revenue, 0) / daily_sales.length)}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary" fontWeight={500}>
                      Peak Day Revenue
                    </Typography>
                    <Typography variant="h5" fontWeight="bold" color="success.main">
                      ₹{formatNumber(Math.max(...daily_sales.map(d => d.total_revenue)))}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary" fontWeight={500}>
                      Lowest Day Revenue
                    </Typography>
                    <Typography variant="h5" fontWeight="bold" color="warning.main">
                      ₹{formatNumber(Math.min(...daily_sales.map(d => d.total_revenue)))}
                    </Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          )}

          {/* Monthly Revenue by Year (Stacked) - Now fixed to handle separate year/month_name */}
          {monthly_sales && monthly_sales.length > 0 && stackedMonthlyData.length > 0 && (
            <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
              <CardContent sx={{ p: 3 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <CalendarIcon color="primary" />
                    <Typography variant="h6" fontWeight={600} color="primary">
                      Monthly Revenue by Year (Stacked)
                    </Typography>
                  </Box>
                  {stackedMonthlyData[0] && Object.keys(stackedMonthlyData[0]).length > 2 && (
                    <Typography variant="body2" color="text.secondary">
                      Stacked by Year: {Object.keys(stackedMonthlyData[0]).filter(k => !isNaN(parseInt(k))).join(', ')}
                    </Typography>
                  )}
                </Box>
                <ResponsiveContainer width="100%" height={450} key={JSON.stringify(stackedMonthlyData)}>
                  <BarChart data={stackedMonthlyData} margin={{ top: 5, right: 30, left: 60, bottom: 80 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                    <XAxis 
                      dataKey="month" 
                      tick={{ fontSize: 11, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                      angle={-45}
                      textAnchor="end"
                      height={100}
                      label={{
                        value: 'Month',
                        position: 'bottom',
                        offset: 40,
                        style: { fontWeight: 'bold', fill: theme.palette.text.primary, fontSize: '14px' }
                      }}
                    />
                    <YAxis 
                      tick={{ fontSize: 12, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                      tickFormatter={(value) => `₹${formatNumber(value)}`}
                      label={{
                        value: 'Revenue (₹)',
                        angle: -90,
                        position: 'insideLeft',
                        style: { fontWeight: 'bold', fill: theme.palette.text.primary, fontSize: '14px' },
                        offset: -10
                      }}
                    />
                    <RechartsTooltip content={<StackedMonthlyTooltip />} />
                    <Legend wrapperStyle={{ paddingBottom: '20px' }} />
                    {/* Dynamic Bars for each year */}
                    {stackedMonthlyData[0] && Object.keys(stackedMonthlyData[0])
                      .filter(key => !isNaN(parseInt(key))) // Only years (skip 'month', 'sortOrder')
                      .map((year, index) => (
                        <Bar 
                          key={year}
                          dataKey={year}
                          stackId="a" // Stack all bars together
                          name={`${year} Revenue`}
                          fill={yearColors[index % yearColors.length]}
                          radius={[8, 8, 0, 0]}
                          isAnimationActive={false}
                        />
                      ))}
                  </BarChart>
                </ResponsiveContainer>

                {monthly_sales.length >= 1 && (
                  <Box sx={{ 
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
                    gap: 2,
                    mt: 3,
                    p: 2,
                    bgcolor: 'background.paper',
                    borderRadius: 1,
                    border: 1,
                    borderColor: 'divider'
                  }}>
                    <Box>
                      <Typography variant="caption" color="text.secondary" fontWeight={500}>
                        Best Month
                      </Typography>
                      <Typography variant="h5" fontWeight="bold" color="success.main">
                        {(() => {
                          const maxMonth = monthly_sales.reduce((max, m) => parseFloat(m.total_revenue) > parseFloat(max.total_revenue) ? m : max);
                          return maxMonth.month_name; // Now directly use month_name
                        })()}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" fontWeight={500}>
                        Peak Revenue
                      </Typography>
                      <Typography variant="h5" fontWeight="bold" color="success.main">
                        ₹{formatNumber(Math.max(...monthly_sales.map(m => parseFloat(m.total_revenue))))}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" fontWeight={500}>
                        Avg Monthly
                      </Typography>
                      <Typography variant="h5" fontWeight="bold" color="primary.main">
                        ₹{formatNumber(monthly_sales.reduce((sum, m) => sum + parseFloat(m.total_revenue), 0) / monthly_sales.length)}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" fontWeight={500}>
                        Total Months
                      </Typography>
                      <Typography variant="h5" fontWeight="bold" color="primary.main">
                        {monthly_sales.length}
                      </Typography>
                    </Box>
                  </Box>
                )}
              </CardContent>
            </Card>
          )}

          {/* Weekly Sales Pattern - UPDATED: Now uses min_date/max_date for tooltip */}
          {weekly_pattern && weekly_pattern.length > 0 && (
            <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
              <CardContent sx={{ p: 3 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <TimelineIcon color="primary" />
                    <Typography variant="h6" fontWeight={600} color="primary">
                      Weekly Sales Pattern
                    </Typography>
                  </Box>
                </Box>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '2fr 1fr' }, gap: 3 }}>
                  <Box>
                    <ResponsiveContainer width="100%" height={400} key={JSON.stringify(weekly_pattern)}>
                      <BarChart data={weekly_pattern} margin={{ top: 5, right: 30, left: 60, bottom: 50 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                        <XAxis 
                          dataKey="weekday" 
                          tick={{ fontSize: 12, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                          angle={-45}
                          textAnchor="end"
                          height={100}
                          label={{
                            value: 'Weekday',
                            position: 'bottom',
                            offset: 10,
                            style: { fontWeight: 'bold', fill: theme.palette.text.primary, fontSize: '14px' }
                          }}
                        />
                        <YAxis 
                          tick={{ fontSize: 12, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                          tickFormatter={(value) => `₹${formatNumber(value)}`}
                          label={{
                            value: 'Revenue (₹)',
                            angle: -90,
                            position: 'insideLeft',
                            style: { fontWeight: 'bold', fill: theme.palette.text.primary, fontSize: '14px' },
                            offset: -10
                          }}
                        />
                        <RechartsTooltip content={<WeeklyTooltip />} />
                        <Bar isAnimationActive={false} dataKey="total_revenue" name="Total Revenue" fill={theme.palette.primary.main} radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </Box>
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {(() => {
                      const bestDayData = weekly_pattern.reduce((max, day) => 
                        parseFloat(day.total_revenue) > parseFloat(max.total_revenue) ? day : max
                      );
                      return (
                        <Card sx={{ 
                          bgcolor: 'success.50', 
                          border: 1, 
                          borderColor: 'success.main',
                          boxShadow: 2 
                        }}>
                          <CardContent sx={{ p: 2 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                              <Chip label="🏆" size="small" color="success" />
                              <Typography variant="subtitle2" fontWeight={600} color="success.dark">
                                BEST DAY
                              </Typography>
                            </Box>
                            <Typography variant="h6" fontWeight="bold" color="success.dark" gutterBottom>
                              {bestDayData.weekday}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              Total Revenue
                            </Typography>
                            <Typography variant="h5" fontWeight="bold" color="success.main">
                              ₹{formatNumber(bestDayData.total_revenue)}
                            </Typography>
                          </CardContent>
                        </Card>
                      );
                    })()}
                    {(() => {
                      const weakestDayData = weekly_pattern.reduce((min, day) => 
                        parseFloat(day.total_revenue) < parseFloat(min.total_revenue) ? day : min
                      );
                      return (
                        <Card sx={{ 
                          bgcolor: 'error.50', 
                          border: 1, 
                          borderColor: 'error.main',
                          boxShadow: 2 
                        }}>
                          <CardContent sx={{ p: 2 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                              <Chip label="📉" size="small" color="error" />
                              <Typography variant="subtitle2" fontWeight={600} color="error.dark">
                                WEAKEST DAY
                              </Typography>
                            </Box>
                            <Typography variant="h6" fontWeight="bold" color="error.dark" gutterBottom>
                              {weakestDayData.weekday}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              Total Revenue
                            </Typography>
                            <Typography variant="h5" fontWeight="bold" color="error.main">
                              ₹{formatNumber(weakestDayData.total_revenue)}
                            </Typography>
                          </CardContent>
                        </Card>
                      );
                    })()}
                  </Box>
                </Box>
              </CardContent>
            </Card>
          )}

          {/* Weekday vs Weekend Revenue */}
          {weekday_weekend && weekday_weekend.length > 0 && (
            <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
              <CardContent sx={{ p: 3 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <PieChartIcon color="primary" />
                    <Typography variant="h6" fontWeight={600} color="primary">
                      Weekday vs Weekend Revenue
                    </Typography>
                  </Box>
                </Box>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3 }}>
                  <Box>
                    <ResponsiveContainer width="100%" height={400} key={JSON.stringify(weekday_weekend)}>
                      <RechartsPieChart>
                        <Pie
                          isAnimationActive={false}
                          data={weekday_weekend}
                          dataKey="total_revenue"
                          nameKey="day_type"
                          cx="50%"
                          cy="50%"
                          outerRadius={150}
                          fill={theme.palette.primary.main}
                          label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                        >
                          {weekday_weekend.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={index === 0 ? theme.palette.primary.main : theme.palette.warning.main} />
                          ))}
                        </Pie>
                        <RechartsTooltip content={<CustomTooltip />} />
                      </RechartsPieChart>
                    </ResponsiveContainer>
                  </Box>
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <Card sx={{ bgcolor: 'primary.50', border: 1, borderColor: 'primary.main' }}>
                      <CardContent sx={{ p: 2 }}>
                        <Typography variant="subtitle2" fontWeight={600} color="primary.dark" gutterBottom>
                          Revenue Split
                        </Typography>
                        {weekday_weekend.map((day, index) => (
                          <Box key={day.day_type} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1 }}>
                            <Chip 
                              label={day.day_type} 
                              size="small" 
                              color={index === 0 ? 'primary' : 'warning'} 
                              sx={{ fontSize: '0.75rem' }}
                            />
                            <Typography variant="body2" fontWeight={500}>
                              ₹{formatNumber(day.total_revenue)}
                            </Typography>
                          </Box>
                        ))}
                      </CardContent>
                    </Card>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          )}
        </Box>
      )}

      {/* Seasonal Analysis Tab Content */}
      {activeSubTab === 'seasonal' && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <Alert severity="info" icon={<CalendarIcon />}>
            <strong>Season Definitions:</strong> Spring (Feb-Mar) | Summer (Apr-Jun) | Rainy (July-Sep) | Autumn (Oct-Nov) | Winter (Dec-Jan)
          </Alert>

          {/* Seasonal Revenue Bar Chart */}
          {seasonal_revenue && seasonal_revenue.length > 0 ? (
            <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
              <CardContent sx={{ p: 3 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <BarChartIcon color="primary" />
                    <Typography variant="h6" fontWeight={600} color="primary">
                      Total Revenue by Season
                    </Typography>
                  </Box>
                </Box>
                <ResponsiveContainer width="100%" height={350} key={JSON.stringify(seasonal_revenue)}>
                  <BarChart data={seasonal_revenue} margin={{ top: 5, right: 30, left: 60, bottom: 40 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                    <XAxis 
                      dataKey="season" 
                      tick={{ fontSize: 12, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                      height={80}
                      label={{
                        value: 'Season',
                        position: 'bottom',
                        offset: 25,
                        style: { fontWeight: 'bold', fill: theme.palette.text.primary, fontSize: '14px' }
                      }}
                    />
                    <YAxis 
                      tick={{ fontSize: 12, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                      tickFormatter={(value) => `₹${formatNumber(value)}`}
                      label={{
                        value: 'Revenue (₹)',
                        angle: -90,
                        position: 'insideLeft',
                        style: { fontWeight: 'bold', fill: theme.palette.text.primary, fontSize: '14px' },
                        offset: -10
                      }}
                    />
                    <RechartsTooltip content={<CustomTooltip />} />
                    <Bar 
                      isAnimationActive={false}
                      dataKey="total_revenue" 
                      name="Total Revenue" 
                      fill={theme.palette.primary.main} 
                      radius={[8, 8, 0, 0]} 
                    />
                  </BarChart>
                </ResponsiveContainer>

                {/* Best and Weakest Season Cards */}
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2, mt: 3 }}>
                  {best_season && best_season.length > 0 && (
                    <Card sx={{ 
                      bgcolor: 'success.50', 
                      border: 1, 
                      borderColor: 'success.main',
                      boxShadow: 2 
                    }}>
                      <CardContent sx={{ p: 2 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                          <Chip label="🏆" size="small" color="success" />
                          <Typography variant="subtitle2" fontWeight={600} color="success.dark">
                            BEST SEASON
                          </Typography>
                        </Box>
                        <Typography variant="h6" fontWeight="bold" color="success.dark" gutterBottom>
                          {best_season[0].season}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          Total Revenue
                        </Typography>
                        <Typography variant="h5" fontWeight="bold" color="success.main">
                          ₹{formatNumber(best_season[0].total_revenue)}
                        </Typography>
                      </CardContent>
                    </Card>
                  )}
                  {weakest_season && weakest_season.length > 0 && (
                    <Card sx={{ 
                      bgcolor: 'error.50', 
                      border: 1, 
                      borderColor: 'error.main',
                      boxShadow: 2 
                    }}>
                      <CardContent sx={{ p: 2 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                          <Chip label="📉" size="small" color="error" />
                          <Typography variant="subtitle2" fontWeight={600} color="error.dark">
                            WEAKEST SEASON
                          </Typography>
                        </Box>
                        <Typography variant="h6" fontWeight="bold" color="error.dark" gutterBottom>
                          {weakest_season[0].season}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          Total Revenue
                        </Typography>
                        <Typography variant="h5" fontWeight="bold" color="error.main">
                          ₹{formatNumber(weakest_season[0].total_revenue)}
                        </Typography>
                      </CardContent>
                    </Card>
                  )}
                </Box>

                {avg_seasonal_revenue && avg_seasonal_revenue.length > 0 && (
                  <Alert severity="info" sx={{ mt: 2, textAlign: 'center' }}>
                    Average Revenue per Season: ₹{formatNumber(avg_seasonal_revenue[0].average_revenue_per_season)}
                  </Alert>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
              <CardContent sx={{ p: 3, textAlign: 'center' }}>
                <Typography variant="body1" color="text.secondary">
                  No seasonal data available.
                </Typography>
              </CardContent>
            </Card>
          )}

          {/* Seasonal Revenue Pie Chart */}
          {seasonal_revenue && seasonal_revenue.length > 0 ? (
            <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
              <CardContent sx={{ p: 3 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <PieChartIcon color="primary" />
                    <Typography variant="h6" fontWeight={600} color="primary">
                      Revenue Distribution by Season
                    </Typography>
                  </Box>
                </Box>
                <ResponsiveContainer width="100%" height={350} key={JSON.stringify(seasonal_revenue)}>
                  <RechartsPieChart>
                    <Pie
                      isAnimationActive={false}
                      data={seasonal_revenue}
                      dataKey="total_revenue"
                      nameKey="season"
                      cx="50%"
                      cy="50%"
                      outerRadius={120}
                      fill={theme.palette.primary.main}
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(1)}%`}
                      labelLine
                    >
                      {seasonal_revenue.map((entry, index) => (
                        <Cell 
                          key={`season-${index}`} 
                          fill={[
                            theme.palette.primary.main, 
                            theme.palette.info.main, 
                            theme.palette.warning.main, 
                            theme.palette.success.main, 
                            theme.palette.secondary.main, 
                            theme.palette.error.main
                          ][index % 6]} 
                        />
                      ))}
                    </Pie>
                    <RechartsTooltip content={<CustomTooltip />} />
                  </RechartsPieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          ) : (
            <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
              <CardContent sx={{ p: 3, textAlign: 'center' }}>
                <Typography variant="body1" color="text.secondary">
                  No seasonal data available.
                </Typography>
              </CardContent>
            </Card>
          )}

          {/* Quarterly Revenue Distribution */}
          {aggregatedQuarterlyData && aggregatedQuarterlyData.length > 0 ? (
            <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
              <CardContent sx={{ p: 3 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <BarChartIcon color="primary" />
                    <Typography variant="h6" fontWeight={600} color="primary">
                      Revenue by Quarter
                    </Typography>
                  </Box>
                </Box>
                <ResponsiveContainer width="100%" height={350} key={JSON.stringify(aggregatedQuarterlyData)}>
                  <BarChart data={aggregatedQuarterlyData} margin={{ top: 5, right: 30, left: 60, bottom: 40 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                    <XAxis 
                      dataKey="quarter" 
                      tick={{ fontSize: 12, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                      angle={-45}
                      textAnchor="end"
                      height={100}
                      tickFormatter={(value) => {
                        const quarterMap = {
                          '1': 'Q1 (Jan-Mar)',
                          '2': 'Q2 (Apr-Jun)',
                          '3': 'Q3 (Jul-Sep)',
                          '4': 'Q4 (Oct-Dec)'
                        };
                        return quarterMap[value] || value;
                      }}
                      label={{
                        value: 'Quarter',
                        position: 'bottom',
                        offset: 25,
                        style: { fontWeight: 'bold', fill: theme.palette.text.primary, fontSize: '14px' }
                      }}
                    />
                    <YAxis 
                      tick={{ fontSize: 12, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                      tickFormatter={(value) => `₹${formatNumber(value)}`}
                      label={{
                        value: 'Revenue (₹)',
                        angle: -90,
                        position: 'insideLeft',
                        style: { fontWeight: 'bold', fill: theme.palette.text.primary, fontSize: '14px' },
                        offset: -10
                      }}
                    />
                    <RechartsTooltip content={<CustomTooltip />} />
                    <Bar 
                      isAnimationActive={false}
                      dataKey="total_revenue" 
                      name="Quarterly Revenue" 
                      fill={theme.palette.primary.main} 
                      radius={[8, 8, 0, 0]} 
                    />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          ) : (
            <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
              <CardContent sx={{ p: 3, textAlign: 'center' }}>
                <Typography variant="body1" color="text.secondary">
                  No quarterly data available.
                </Typography>
              </CardContent>
            </Card>
          )}
        </Box>
      )}

      {/* Holiday Analysis Tab Content */}
      {activeSubTab === 'holiday' && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
            <CardContent sx={{ p: 3 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                <CelebrationIcon color="primary" />
                <Typography variant="h6" fontWeight={600} color="primary">
                  Holiday Revenue Analysis
                </Typography>
              </Box>
            </CardContent>
          </Card>

          {/* Summary Statistics Cards */}
          <Grid container spacing={2}>
            <Grid item xs={12} sm={4}>
              <Card sx={{ bgcolor: 'primary.50', border: 1, borderColor: 'primary.main' }}>
                <CardContent sx={{ textAlign: 'center', p: 2 }}>
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>
                    TOTAL HOLIDAYS
                  </Typography>
                  <Typography variant="h4" fontWeight="bold" color="primary.main">
                    {filteredHolidayData.length}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} sm={4}>
              <Card sx={{ bgcolor: 'primary.50', border: 1, borderColor: 'primary.main' }}>
                <CardContent sx={{ textAlign: 'center', p: 2 }}>
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>
                    TOTAL REVENUE
                  </Typography>
                  <Typography variant="h4" fontWeight="bold" color="primary.main">
                    ₹{formatNumber(filteredTotalRevenue)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} sm={4}>
              <Card sx={{ bgcolor: 'success.50', border: 1, borderColor: 'success.main' }}>
                <CardContent sx={{ p: 2 }}>
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>
                    TOP PERFORMING HOLIDAY
                  </Typography>
                  <Typography variant="subtitle1" fontWeight="bold" color="success.main" gutterBottom>
                    {filteredTopHoliday.holiday_name}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    ₹{formatNumber(filteredTopHoliday.total_revenue)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          {/* Main Bar Chart */}
          <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
            <CardContent sx={{ p: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Box>
                  <Typography variant="h6" fontWeight={600} color="primary">
                    Revenue by Holiday
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Total revenue generated during each holiday period
                  </Typography>
                </Box>
              </Box>

              {/* Year and Holiday Filters */}
              <Box sx={{ 
                bgcolor: 'background.paper', 
                p: 2, 
                borderRadius: 1, 
                mb: 2, 
                border: 1, 
                borderColor: 'divider' 
              }}>
                <Grid container spacing={2} alignItems="flex-end">
                  <Grid item xs={12} md={3}>
                    <FormControl fullWidth size="small">
                      <InputLabel>Filter by Year</InputLabel>
                      <Select
                        value={selectedHolidayYear}
                        onChange={(e) => {
                          setSelectedHolidayYear(e.target.value);
                          setCurrentLevel(0);
                        }}
                        label="Filter by Year"
                      >
                        {availableYears.map(year => (
                          <MenuItem key={year} value={year}>
                            {year === 'all' ? 'All Years' : year}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <FormControl fullWidth size="small">
                      <InputLabel>Filter by Holidays</InputLabel>
                      <Select
                        multiple
                        value={selectedHolidayNames}
                        onChange={(e) => {
                          const value = e.target.value;
                          if (value.length === availableHolidays.length - 1) {
                            setSelectedHolidayNames(['all']);
                          } else if (value.includes('all')) {
                            setSelectedHolidayNames(['all']);
                          } else {
                            setSelectedHolidayNames(typeof value === 'string' ? value.split(',') : value);
                          }
                        }}
                        renderValue={(selected) => {
                          if (selected.length === 0) {
                            return <em>Placeholder</em>;
                          }
                          return selected.includes('all') ? 'All Holidays' : `${selected.length} selected`;
                        }}
                        label="Filter by Holidays"
                      >
                        <MenuItem value="all">
                          <FormControlLabel 
                            control={<Checkbox checked={selectedHolidayNames.includes('all')} />} 
                            label="Select All" 
                          />
                        </MenuItem>
                        {availableHolidays.slice(1).map(holiday => (
                          <MenuItem key={holiday} value={holiday}>
                            <FormControlLabel 
                              control={<Checkbox checked={selectedHolidayNames.includes(holiday)} />} 
                              label={holiday} 
                            />
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Grid>
                  {(filteredTotalLevels > 1 || currentLevel === 0) && (
                    <Grid item xs={12} md={3}>
                      <FormControl fullWidth size="small">
                        <InputLabel>Level Filter</InputLabel>
                        <Select
                          value={currentLevel}
                          onChange={(e) => setCurrentLevel(parseInt(e.target.value))}
                          label="Level Filter"
                        >
                          <MenuItem value={0}>All Levels (Super View)</MenuItem>
                          {Array.from({ length: filteredTotalLevels }, (_, i) => i + 1).map(level => (
                            <MenuItem key={level} value={level}>
                              Level {level}
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                    </Grid>
                  )}
                </Grid>
              </Box>

              <ResponsiveContainer width="100%" height={600} key={JSON.stringify(chartHolidayData)}>
                <BarChart 
                  data={chartHolidayData}
                  layout="vertical"
                  margin={{ top: 20, right: 140, left: 60, bottom: 40 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                  <XAxis 
                    type="number"
                    tick={{ fontSize: 12, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                    tickFormatter={(value) => `₹${formatNumber(value)}`}
                    label={{
                      value: 'Revenue (₹)',
                      position: 'bottom',
                      offset: 25,
                      style: { fontWeight: 'bold', fill: theme.palette.text.primary, fontSize: '14px' }
                    }}
                  />
                  <YAxis 
                    dataKey="display_name"
                    type="category"
                    tick={{ 
                      fontSize: 11, 
                      fill: theme.palette.text.secondary,
                      fontWeight: 'bold'
                    }}
                    width={200}
                    label={{
                      value: 'Holidays',
                      angle: -90,
                      position: 'insideLeft',
                      style: { textAnchor: 'middle', fill: theme.palette.text.primary, fontSize: '14px', fontWeight: 'bold' },
                      offset: -10
                    }}
                  />
                  <RechartsTooltip content={<HolidayTooltip />} />
                  <Bar 
                    isAnimationActive={false}
                    dataKey="total_revenue" 
                    name="Total Revenue"
                    fill={theme.palette.primary.main} 
                    radius={[8, 8, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>

              {/* Chart Insights */}
              <Box sx={{ 
                mt: 3, 
                p: 2, 
                bgcolor: 'background.paper', 
                borderRadius: 1, 
                border: 1, 
                borderColor: 'divider' 
              }}>
                <Typography variant="h6" fontWeight={600} gutterBottom>
                  Key Insights
                </Typography>
                <Grid container spacing={2}>
                  <Grid item xs={12} sm={6}>
                    <Box sx={{ 
                      p: 2, 
                      bgcolor: 'primary.50', 
                      borderRadius: 1, 
                      borderLeft: 4, 
                      borderColor: 'primary.main' 
                    }}>
                      <Typography variant="caption" color="text.secondary" fontWeight={500}>
                        Average per Holiday
                      </Typography>
                      <Typography variant="h5" fontWeight="bold" color="primary.main">
                        ₹{formatNumber(filteredTotalRevenue / filteredHolidayData.length || 0)}
                      </Typography>
                    </Box>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <Box sx={{ 
                      p: 2, 
                      bgcolor: 'error.50', 
                      borderRadius: 1, 
                      borderLeft: 4, 
                      borderColor: 'error.main' 
                    }}>
                      <Typography variant="caption" color="text.secondary" fontWeight={500}>
                        Needs Attention
                      </Typography>
                      <Typography variant="h6" fontWeight="bold" color="error.main">
                        {filteredLowestHoliday.holiday_name}
                      </Typography>
                    </Box>
                  </Grid>
                </Grid>
              </Box>
            </CardContent>
          </Card>

          {/* Download Complete Time Series Dataset Button */}
          <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
                <DownloadIcon sx={{ mr: 1, verticalAlign: 'middle', fontSize: '1.5rem' }} />
                Export Complete Time Series Dataset
              </Typography>
              <Divider sx={{ mb: 2 }} />
              <Button
                variant="contained"
                startIcon={<DownloadIcon />}
                onClick={downloadFullDataset}
                color="primary"
                fullWidth
                disabled={exportLoading}
                size="large"
              >
                {exportLoading ? (
                  <>
                    <CircularProgress size={20} sx={{ mr: 1 }} />
                    Downloading...
                  </>
                ) : (
                  'Download Complete Time Series Dataset'
                )}
              </Button>
              <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                Export all time series data as CSV file
              </Typography>
            </CardContent>
          </Card>
        </Box>
      )}
    </Box>
  );
};

export default TimeSeriesAnalysis;