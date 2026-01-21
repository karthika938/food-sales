import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Paper,
  CircularProgress,
  Alert,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  Grid,
  Divider,
} from '@mui/material';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  AccessTime as AccessTimeIcon,
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  BarChart as BarChartIcon,
  PieChart as PieChartIcon,
  Download as DownloadIcon,
  Analytics as AnalyticsIcon,
} from '@mui/icons-material';
import { useTheme } from '@mui/material/styles';

const API_BASE_URL = 'http://localhost:5000/api/analysis';

// Simple Error Boundary
class ErrorBoundary extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error: error.message };
  }
  render() {
    if (this.state.error) {
      return (
        <Alert severity="error" sx={{ borderRadius: 2 }}>
          Component Error: {this.state.error}. Please refresh or check the console for details.
        </Alert>
      );
    }
    return this.props.children;
  }
}

const HourlyAnalysis = ({ filters = {}, formatNumber }) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const [activeSubTab, setActiveSubTab] = useState('peak');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [hourlyData, setHourlyData] = useState([]);
  const [periodData, setPeriodData] = useState([]);
  const [peakInfo, setPeakInfo] = useState({});
  const [offHoursInfo, setOffHoursInfo] = useState({});
  const [summary, setSummary] = useState({});
  const [selectedPeriod, setSelectedPeriod] = useState('');
  const [activeIndex, setActiveIndex] = useState(null);
  const [exportLoading, setExportLoading] = useState(false);

  // Use formatNumber from props if available
  const formatNum = formatNumber || ((num) => {
    if (!num && num !== 0) return '0';
    return new Intl.NumberFormat('en-IN').format(Math.round(num));
  });

  // Updated time period colors and legend labels
  const TIME_PERIOD_COLORS = {
    'Morning':   theme.palette.primary.main,
    'Afternoon': theme.palette.warning.main,
    'Evening':   theme.palette.secondary.main,
    'Night':     theme.palette.info.main,
  };

  const TIME_PERIOD_RANGES = {
    'Morning':   '5-10 AM',
    'Afternoon': '11 AM-4 PM',
    'Evening':   '5-7 PM',
    'Night':     '8 PM-1 AM',
  };

  const PIE_CHART_COLORS = [
    theme.palette.primary.main,
    theme.palette.secondary.main,
    theme.palette.warning.main,
    theme.palette.error.main,
    theme.palette.info.main,
    theme.palette.success.main,
    '#9c27b0',
    '#00bcd4',
    '#ff9800',
    '#4caf50',
    '#e91e63',
    '#795548'
  ];

  const normalizeTimePeriod = (period) => {
    if (period === 'Early Morning (05:00-09:00)') return 'Morning';
    if (period === 'Morning (09:00-12:00)') return 'Morning';
    if (period === 'Lunch Time (12:00-15:00)') return 'Afternoon';
    if (period === 'Afternoon (15:00-18:00)') return 'Afternoon';
    if (period === 'Evening (18:00-22:00)') return 'Evening';
    if (period === 'Night (22:00-05:00)') return 'Night';
    return period;
  };

  const abbreviateNumber = (value) => {
    if (value >= 1000000) {
      return `${(value / 1000000).toFixed(1)}M`;
    } else if (value >= 1000) {
      return `${(value / 1000).toFixed(0)}K`;
    } else {
      return value.toString();
    }
  };

  const downloadCSV = (csvContent, filename) => {
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filename}_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    window.URL.revokeObjectURL(url);
  };

  const CustomRevenueTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <Box sx={{
          bgcolor: 'background.paper',
          p: 2,
          border: 1,
          borderColor: 'primary.main',
          borderRadius: 1,
          boxShadow: 3,
          color: 'text.primary',
        }}>
          <Typography variant="subtitle2" fontWeight="bold" color="primary.main" gutterBottom>
            Hour: {label}
          </Typography>
          {payload.map((entry, index) => (
            <Typography key={index} variant="body2" sx={{ color: entry.color || 'text.primary', mt: 0.5 }}>
              Revenue: ₹{formatNum(isNaN(entry.value) ? 0 : entry.value)}
            </Typography>
          ))}
        </Box>
      );
    }
    return null;
  };

  const CustomTransactionsTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <Box sx={{
          bgcolor: 'background.paper',
          p: 2,
          border: 1,
          borderColor: 'primary.main',
          borderRadius: 1,
          boxShadow: 3,
          color: 'text.primary',
        }}>
          <Typography variant="subtitle2" fontWeight="bold" color="primary.main" gutterBottom>
            Timeline: {label}
          </Typography>
          {payload.map((entry, index) => (
            <Typography key={index} variant="body2" sx={{ color: entry.color || 'text.primary', mt: 0.5 }}>
              Transactions: {formatNum(isNaN(entry.value) ? 0 : entry.value)}
            </Typography>
          ))}
        </Box>
      );
    }
    return null;
  };

  const CustomHourPieTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <Box sx={{
          bgcolor: 'background.paper',
          p: 2,
          border: 1,
          borderColor: 'primary.main',
          borderRadius: 1,
          boxShadow: 3,
          color: 'text.primary',
        }}>
          <Typography variant="subtitle2" fontWeight="bold" color="primary.main" gutterBottom>
            Hour: {payload[0]?.payload?.hour_display || payload[0]?.payload?.hour || 'N/A'}
          </Typography>
          {payload.map((entry, index) => (
            <Typography key={index} variant="body2" sx={{ color: entry.color || 'text.primary', mt: 0.5 }}>
              Revenue: ₹{formatNum(isNaN(entry.value) ? 0 : entry.value)}
            </Typography>
          ))}
          <Typography variant="body2" sx={{ color: 'text.primary', mt: 0.5, fontWeight: 'medium' }}>
            Share: {(payload[0]?.payload?.revenue_share || 0)?.toFixed(1)}%
          </Typography>
        </Box>
      );
    }
    return null;
  };

  const CustomTimePeriodPieTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <Box sx={{
          bgcolor: 'background.paper',
          p: 2,
          border: 1,
          borderColor: 'primary.main',
          borderRadius: 1,
          boxShadow: 3,
          color: 'text.primary',
        }}>
          <Typography variant="subtitle2" fontWeight="bold" color="primary.main" gutterBottom>
            Time Period: {payload[0]?.payload?.time_period || label || 'N/A'}
          </Typography>
          {payload.map((entry, index) => (
            <Typography key={index} variant="body2" sx={{ color: entry.color || 'text.primary', mt: 0.5 }}>
              Revenue: ₹{formatNum(isNaN(entry.value) ? 0 : entry.value)}
            </Typography>
          ))}
          <Typography variant="body2" sx={{ color: 'text.primary', mt: 0.5, fontWeight: 'medium' }}>
            Share: {(payload[0]?.payload?.revenue_share || 0)?.toFixed(1)}%
          </Typography>
        </Box>
      );
    }
    return null;
  };

  const normalizeFiltersForAPI = (incomingFilters) => {
    const normalized = { ...incomingFilters };
    Object.keys(normalized).forEach((key) => {
      if (Array.isArray(normalized[key]) && normalized[key].length === 0) {
        console.log(`Filter "${key}" is empty – treating as ALL data`);
      }
    });
    return normalized;
  };

  useEffect(() => {
    fetchCompleteHourlyData();
    setActiveIndex(null);
  }, [JSON.stringify(filters)]);

  const fetchCompleteHourlyData = async () => {
    setLoading(true);
    setError(null);
    const apiFilters = normalizeFiltersForAPI(filters);
    console.log('Fetching hourly data with filters:', apiFilters);
    try {
      const response = await axios.post(`${API_BASE_URL}/hourly/complete`, { filters: apiFilters });
      setHourlyData(response.data.hourly_stats || []);
      setPeriodData(response.data.time_period_stats || []);
      setPeakInfo(response.data.peak_hours_info || {});
      setOffHoursInfo(response.data.off_hours_info || {});
      setSummary(response.data.summary || {});
      if (response.data.hourly_stats?.length === 0) {
        console.warn('No hourly data returned – check if filters are too restrictive or backend logic for empty filters');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to fetch hourly data');
      console.error('Error fetching hourly data:', err);
    } finally {
      setLoading(false);
    }
  };

  const exportData = async () => {
    try {
      if (!selectedPeriod) {
        alert('Please select a time period to export');
        return;
      }
      setExportLoading(true);
      const exportFilters = {
        ...normalizeFiltersForAPI(filters),
        period_name: selectedPeriod,
      };
      const response = await axios.post(`${API_BASE_URL}/hourly/export`, {
        filters: exportFilters,
      });
      if (response.data && response.data.csv) {
        downloadCSV(response.data.csv, response.data.filename || 'hourly_export');
        alert(`Successfully exported ${response.data.record_count} records for ${selectedPeriod}`);
      } else {
        alert('No data available for the selected time period');
      }
    } catch (err) {
      console.error('Export error:', err);
      alert('Failed to export data: ' + (err.response?.data?.error || err.message));
    } finally {
      setExportLoading(false);
    }
  };

  const getTopRevenueHours = () => {
    return hourlyData.slice().sort((a, b) => b.total_revenue - a.total_revenue).slice(0, 10);
  };

  const getBottomRevenueHours = () => {
    const bottom = hourlyData
      .filter((d) => d.total_revenue > 0)
      .slice()
      .sort((a, b) => a.total_revenue - b.total_revenue)
      .slice(0, 10);
    return bottom.length > 0 ? bottom : [{ hour_display: 'N/A', total_revenue: 0 }];
  };

  const aggregatedPeriodData = useMemo(() => {
    if (periodData.length === 0) return [];
    const agg = periodData.reduce((acc, row) => {
      let p = normalizeTimePeriod(row.time_period);
      if (!acc[p]) {
        acc[p] = {
          time_period: p,
          total_revenue: 0,
          transactions: 0,
        };
      }
      acc[p].total_revenue += row.total_revenue;
      acc[p].transactions += row.transactions;
      return acc;
    }, {});
    const aggArray = Object.values(agg);
    const aggTotal = aggArray.reduce((sum, p) => sum + p.total_revenue, 0);
    return aggArray.map((p) => ({
      ...p,
      revenue_per_transaction: p.transactions > 0 ? p.total_revenue / p.transactions : 0,
      revenue_share: aggTotal > 0 ? (p.total_revenue / aggTotal * 100) : 0,
    }));
  }, [periodData]);

  if (loading && hourlyData.length === 0) {
    return (
      <Box sx={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: 400,
        flexDirection: 'column',
        gap: 2,
      }}>
        <CircularProgress size={48} sx={{ color: 'primary.main' }} />
        <Typography variant="h6" color="primary">
          Loading hourly analysis...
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

  if (hourlyData.length === 0) {
    return (
      <Alert severity="info" sx={{ borderRadius: 2 }}>
        No hourly data available. Please adjust your filters.
      </Alert>
    );
  }

  const handleTabChange = (event, newValue) => {
    setActiveSubTab(newValue);
    setActiveIndex(null);
  };

  const renderCustomizedLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent, payload }) => {
    const RADIAN = Math.PI / 180;
    const radius = outerRadius + 25;
    const x = cx + radius * Math.cos(-midAngle * RADIAN);
    const y = cy + radius * Math.sin(-midAngle * RADIAN);
    const revenueShare = payload?.revenue_share || percent * 100;
    if (revenueShare < 5) return null;
    return (
      <text
        x={x}
        y={y}
        fill={theme.palette.text.primary}
        textAnchor={x > cx ? 'start' : 'end'}
        dominantBaseline="central"
        style={{ fontWeight: 'bold', fontSize: 12 }}
      >
        {isNaN(revenueShare) ? '0%' : `${revenueShare.toFixed(1)}%`}
      </text>
    );
  };

  const renderPeakHours = () => {
    const data = getTopRevenueHours();
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <TrendingUpIcon color="primary" />
                <Typography variant="h6" fontWeight={600} color="primary">
                  Total Revenue by Hour (Top 10)
                </Typography>
              </Box>
            </Box>
            <ResponsiveContainer width="100%" height={450}>
              <BarChart
                data={data}
                margin={{ top: 5, right: 30, left: 60, bottom: 40 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                <XAxis
                  dataKey="hour_display"
                  tick={{ fontSize: 11, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                  angle={-45}
                  textAnchor="end"
                  height={100}
                  label={{
                    value: 'Hour',
                    position: 'bottom',
                    offset: 25,
                    style: { fontWeight: 'bold', fill: theme.palette.text.primary, fontSize: '14px' }
                  }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                  tickFormatter={(value) => `₹${abbreviateNumber(value)}`}
                  label={{
                    value: 'Revenue (₹)',
                    angle: -90,
                    position: 'insideLeft',
                    style: { fontWeight: 'bold', fill: theme.palette.text.primary, fontSize: '14px' },
                    offset: -10
                  }}
                />
                <RechartsTooltip content={<CustomRevenueTooltip />} />
                <Bar
                  dataKey="total_revenue"
                  name="Revenue"
                  fill={theme.palette.primary.main}
                  radius={[8, 8, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <BarChartIcon color="primary" />
                <Typography variant="h6" fontWeight={600} color="primary">
                  Transactions by Hour
                </Typography>
              </Box>
            </Box>
            <ResponsiveContainer width="100%" height={450}>
              <LineChart
                data={hourlyData.slice().sort((a, b) => a.hour - b.hour)}
                margin={{ top: 5, right: 30, left: 60, bottom: 40 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                <XAxis
                  dataKey="hour_display"
                  tick={{ fontSize: 11, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                  angle={-45}
                  textAnchor="end"
                  height={100}
                  label={{
                    value: 'Hours (24h)',
                    position: 'bottom',
                    offset: 25,
                    style: { fontWeight: 'bold', fill: theme.palette.text.primary, fontSize: '14px' }
                  }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                  label={{
                    value: 'Transactions',
                    angle: -90,
                    position: 'insideLeft',
                    style: { fontWeight: 'bold', fill: theme.palette.text.primary, fontSize: '14px' },
                    offset: -10
                  }}
                />
                <RechartsTooltip content={<CustomTransactionsTooltip />} />
                <Line
                  type="monotone"
                  dataKey="transactions"
                  stroke={theme.palette.info.main}
                  strokeWidth={3}
                  dot={{ fill: theme.palette.info.main, r: 4 }}
                  activeDot={{ r: 6 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </Box>
    );
  };

  const renderLowSalesHours = () => {
    const data = getBottomRevenueHours();
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <TrendingDownIcon color="error" />
                <Typography variant="h6" fontWeight={600} color="error">
                  Lowest Revenue Hours
                </Typography>
              </Box>
            </Box>
            <ResponsiveContainer width="100%" height={450}>
              <BarChart
                data={data}
                margin={{ top: 5, right: 30, left: 60, bottom: 40 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                <XAxis
                  dataKey="hour_display"
                  tick={{ fontSize: 11, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                  angle={-45}
                  textAnchor="end"
                  height={100}
                  label={{
                    value: 'Hour',
                    position: 'bottom',
                    offset: 25,
                    style: { fontWeight: 'bold', fill: theme.palette.text.primary, fontSize: '14px' }
                  }}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                  tickFormatter={(value) => `₹${abbreviateNumber(value)}`}
                  label={{
                    value: 'Revenue (₹)',
                    angle: -90,
                    position: 'insideLeft',
                    style: { fontWeight: 'bold', fill: theme.palette.text.primary, fontSize: '14px' },
                    offset: -10
                  }}
                  domain={['dataMin', 'dataMax']}
                />
                <RechartsTooltip content={<CustomRevenueTooltip />} />
                <Bar
                  dataKey="total_revenue"
                  name="Revenue"
                  fill={theme.palette.error.main}
                  radius={[8, 8, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </Box>
    );
  };

  const renderRevenuePattern = () => {
    const hourPieData = hourlyData
      .slice()
      .sort((a, b) => b.total_revenue - a.total_revenue)
      .filter((d) => d.total_revenue > 0)
      .slice(0, 12)
      .map((d) => ({
        ...d,
        revenue_share: summary.total_revenue > 0 ? (d.total_revenue / summary.total_revenue * 100) : 0,
      }));
    const aggPeriodData = aggregatedPeriodData.filter((d) => d.total_revenue > 0);
    
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <AnalyticsIcon color="primary" />
                <Typography variant="h6" fontWeight={600} color="primary">
                  Revenue Share by Hour (Top 12)
                </Typography>
              </Box>
            </Box>
            <ResponsiveContainer width="100%" height={400}>
              <RechartsPieChart>
                <Pie
                  data={hourPieData}
                  dataKey="total_revenue"
                  nameKey="hour_display"
                  cx="50%"
                  cy="50%"
                  outerRadius={120}
                  label={renderCustomizedLabel}
                  labelLine={true}
                  isAnimationActive={false}
                >
                  {hourPieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={PIE_CHART_COLORS[index % PIE_CHART_COLORS.length]} />
                  ))}
                </Pie>
                <RechartsTooltip content={<CustomHourPieTooltip />} />
                <Legend layout="vertical" align="right" verticalAlign="middle" />
              </RechartsPieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
              <PieChartIcon color="primary" />
              <Typography variant="h6" fontWeight={600} color="primary">
                Revenue Share by Time Period
              </Typography>
            </Box>
            <ResponsiveContainer width="100%" height={350}>
              <RechartsPieChart>
                <Pie
                  data={aggPeriodData}
                  dataKey="total_revenue"
                  nameKey="time_period"
                  cx="50%"
                  cy="50%"
                  outerRadius={120}
                  label={renderCustomizedLabel}
                  labelLine={true}
                  isAnimationActive={false}
                >
                  {aggPeriodData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={TIME_PERIOD_COLORS[entry.time_period] || theme.palette.grey[500]} />
                  ))}
                </Pie>
                <RechartsTooltip content={<CustomTimePeriodPieTooltip />} />
                <Legend
                  layout="vertical"
                  align="right"
                  verticalAlign="middle"
                  formatter={(value) => {
                    return `${value} (${TIME_PERIOD_RANGES[value] || ''})`;
                  }}
                />
              </RechartsPieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
              <BarChartIcon color="primary" />
              <Typography variant="h6" fontWeight={600} color="primary">
                Hourly Summary by Time Period
              </Typography>
            </Box>
            <TableContainer component={Paper} sx={{ maxHeight: 500 }}>
              <Table stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell><strong>Hour</strong></TableCell>
                    <TableCell><strong>Time Period</strong></TableCell>
                    <TableCell align="right"><strong>Total Revenue</strong></TableCell>
                    <TableCell align="right"><strong>Avg Transaction Value</strong></TableCell>
                    <TableCell align="right"><strong>Transactions</strong></TableCell>
                    <TableCell align="right"><strong>Revenue Share</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {hourlyData.sort((a, b) => a.hour - b.hour).map((row, index) => {
                    let displayPeriod = normalizeTimePeriod(row.time_period);
                    return (
                      <TableRow key={index} hover>
                        <TableCell sx={{ fontWeight: 500 }}>{row.hour_display}</TableCell>
                        <TableCell sx={{ fontWeight: 500 }}>
                          <Chip
                            label={`${displayPeriod} (${TIME_PERIOD_RANGES[displayPeriod] || ''})`}
                            size="small"
                            sx={{
                              mr: 1,
                              bgcolor: TIME_PERIOD_COLORS[displayPeriod] || theme.palette.grey[500],
                              color: 'common.white',
                            }}
                          />
                        </TableCell>
                        <TableCell align="right">₹{formatNum(row.total_revenue)}</TableCell>
                        <TableCell align="right">₹{formatNum(row.revenue_per_transaction)}</TableCell>
                        <TableCell align="right">{row.transactions}</TableCell>
                        <TableCell align="right">{row.revenue_share?.toFixed(1)}%</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>

        <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
          <CardContent sx={{ p: 3 }}>
            <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
              <DownloadIcon sx={{ mr: 1, verticalAlign: 'middle', fontSize: '1.5rem' }} />
              Export Time Period Transaction Data
            </Typography>
            <Divider sx={{ mb: 2 }} />
            <FormControl fullWidth size="small" sx={{ mb: 2 }}>
              <InputLabel>Select time period</InputLabel>
              <Select
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(e.target.value)}
                label="Select time period"
              >
                <MenuItem value="">
                  <em>Select period...</em>
                </MenuItem>
                {aggregatedPeriodData.map((p) => (
                  <MenuItem key={p.time_period} value={p.time_period}>
                    {p.time_period} ({TIME_PERIOD_RANGES[p.time_period]})
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <Button
              variant="contained"
              startIcon={exportLoading ? <CircularProgress size={20} /> : <DownloadIcon />}
              onClick={exportData}
              disabled={!selectedPeriod || exportLoading}
              fullWidth
              size="large"
            >
              {exportLoading ? 'Exporting...' : 'Export Selected Period'}
            </Button>
            {selectedPeriod && (
              <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                This will export all transactions for the "{selectedPeriod}" time period
              </Typography>
            )}
          </CardContent>
        </Card>
      </Box>
    );
  };

  const tabConfig = [
    { value: 'peak', label: 'Peak Hours', icon: <TrendingUpIcon />, render: renderPeakHours },
    { value: 'off', label: 'Low Sales Hours', icon: <TrendingDownIcon />, render: renderLowSalesHours },
    { value: 'pattern', label: 'Revenue Pattern', icon: <BarChartIcon />, render: renderRevenuePattern },
  ];

  return (
    <ErrorBoundary>
      <Box sx={{
        bgcolor: 'background.default',
        color: 'text.primary',
        borderRadius: 2,
        overflow: 'hidden'
      }}>
        {/* Header Section */}
        <Card sx={{
          mb: 2,
          borderRadius: 2,
          boxShadow: isDark ? 3 : 1,
          border: `1px solid ${theme.palette.divider}`,
        }}>
          <CardContent sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            p: 2,
          }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <AccessTimeIcon color="primary" fontSize="small" />
              <Typography variant="h6" fontWeight={600} color="primary">
                Hourly Analysis
              </Typography>
            </Box>
          </CardContent>
        </Card>

        {/* Summary Statistics Cards */}
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={6} md={3}>
            <Card sx={{ bgcolor: 'primary.50', border: 1, borderColor: 'primary.main' }}>
              <CardContent sx={{ textAlign: 'center', p: 2 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>
                  ACTIVE HOURS
                </Typography>
                <Typography variant="h4" fontWeight="bold" color="primary.main">
                  {summary.active_hours || 0}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Hours with transactions
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card sx={{ bgcolor: 'primary.50', border: 1, borderColor: 'primary.main' }}>
              <CardContent sx={{ textAlign: 'center', p: 2 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>
                  TOTAL REVENUE
                </Typography>
                <Typography variant="h4" fontWeight="bold" color="primary.main">
                  ₹{formatNum(summary.total_revenue || 0)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {summary.total_transactions || 0} transactions
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card sx={{ bgcolor: 'success.50', border: 1, borderColor: 'success.main' }}>
              <CardContent sx={{ textAlign: 'center', p: 2 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>
                  AVG HOURLY REVENUE
                </Typography>
                <Typography variant="h4" fontWeight="bold" color="success.main">
                  ₹{formatNum(summary.avg_hourly_revenue || 0)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Per active hour
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card sx={{ bgcolor: 'success.50', border: 1, borderColor: 'success.main' }}>
              <CardContent sx={{ textAlign: 'center', p: 2 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>
                  MAX TRANSACTION
                </Typography>
                <Typography variant="h4" fontWeight="bold" color="success.main">
                  ₹{formatNum(summary.max_transaction || 0)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Highest single transaction
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        {/* Sub-tabs */}
        <Tabs
          value={activeSubTab}
          onChange={handleTabChange}
          sx={{
            mb: 3,
            '& .MuiTabs-indicator': {
              bgcolor: 'primary.main',
              height: 3,
            },
          }}
          variant="fullWidth"
        >
          {tabConfig.map((tab) => (
            <Tab
              key={tab.value}
              value={tab.value}
              label={
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  {tab.icon}
                  {tab.label}
                </Box>
              }
              sx={{ textTransform: 'none', fontWeight: 500 }}
            />
          ))}
        </Tabs>

        {/* Tab Content */}
        <Box>{tabConfig.find((t) => t.value === activeSubTab)?.render()}</Box>
      </Box>
    </ErrorBoundary>
  );
};

export default HourlyAnalysis;