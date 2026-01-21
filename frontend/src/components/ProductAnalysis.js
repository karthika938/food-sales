import React, { useState, useEffect, useMemo } from 'react';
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
  Chip,
  useTheme,
  Divider,
  IconButton,
  Tooltip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper
} from '@mui/material';
import {
  Download as DownloadIcon,
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  Category as CategoryIcon,
  Insights as InsightsIcon,
  WbSunny as SeasonIcon,
  BarChart as BarChartIcon,
  PieChart as PieChartIcon
} from '@mui/icons-material';
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  ResponsiveContainer,
  Treemap
} from 'recharts';

const COLORS = ['#1976d2', '#dc004e', '#00acc1', '#fb8c00', '#7b1fa2', '#689f38', '#f57c00', '#5e35b1'];

const ProductAnalysis = ({ filters = {}, formatNumber: propFormatNumber }) => {  // ← UPDATED: Destructure filters (already there) + formatNumber prop
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const [activeTab, setActiveTab] = useState('top-products');
  const [selectedLevel, setSelectedLevel] = useState('Level1');
  const [selectedSeason, setSelectedSeason] = useState('all');
  const [chartKey, setChartKey] = useState(0);
  
  // Backend data states
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [productData, setProductData] = useState(null);
  const [detailedData, setDetailedData] = useState(null);
  const [seasonalData, setSeasonalData] = useState(null);

  const API_BASE_URL = 'http://localhost:5000/api/analysis';

  // ← UPDATED: Use prop formatNumber with fallback to local (for consistency)
  const formatNumber = propFormatNumber || ((num) => {
    if (!num && num !== 0) return '0';
    return new Intl.NumberFormat('en-IN').format(Math.round(num));
  });

  const formatPercentage = (num) => {
    return (num || 0).toFixed(2);
  };

  const abbreviateNumber = (num) => {
    if (num >= 1e6) {
      return Math.round(num / 1e6) + 'M';
    } else if (num >= 1e3) {
      return Math.round(num / 1e3) + 'K';
    }
    return Math.round(num).toString();
  };

  const downloadFromEndpoint = async (endpoint, filename, additionalData = {}, extension = 'csv') => {
    try {
      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filters, ...additionalData })
      });

      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${filename}_${new Date().toISOString().split('T')[0]}.${extension}`;
        link.click();
        window.URL.revokeObjectURL(url);
      } else {
        alert('Failed to download data');
      }
    } catch (err) {
      console.error('Download error:', err);
      alert('Failed to download data');
    }
  };

  const downloadCSVFromData = (data, filename) => {
    if (!data || data.length === 0) {
      alert('No data available to export.');
      return;
    }

    const headers = ['Category Name', 'Revenue', 'Revenue Share %', 'Level'];
    const csvRows = [
      headers.join(','),
      ...data.map(row => [
        `"${row.category_name || ''}"`,
        row.revenue || 0,
        row.revenue_share_percent || 0,
        row.Level || ''
      ].join(','))
    ];

    const csvContent = csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filename}_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    window.URL.revokeObjectURL(url);
  };

  // Create a stable filter key for proper re-fetching
  const filterKey = useMemo(() => {
    return JSON.stringify({
      concepts: filters?.concepts || [],
      shops: filters?.shops || [],
      categories: filters?.categories || [],
      products: filters?.products || [],
      start_date: filters?.start_date || '',
      end_date: filters?.end_date || ''
    });
  }, [filters]);

  const fetchProductData = async () => {
    try {
      setLoading(true);
      setError(null);

      // Build filter payload similar to TimeSeriesAnalysis
      const filterPayload = {
        filters: {
          ...(filters?.concepts?.length > 0 && { concepts: filters.concepts }),
          ...(filters?.shops?.length > 0 && { shops: filters.shops }),
          ...(filters?.categories?.length > 0 && { categories: filters.categories }),
          ...(filters?.products?.length > 0 && { products: filters.products }),
          ...(filters?.start_date && filters.start_date.trim() !== '' && { start_date: filters.start_date }),
          ...(filters?.end_date && filters.end_date.trim() !== '' && { end_date: filters.end_date })
        }
      };

      console.log('🔍 ProductAnalysis: Fetching data with filters:', filterPayload);

      const [basicResponse, detailedResponse, seasonalResponse] = await Promise.all([
        fetch(`${API_BASE_URL}/products`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(filterPayload)
        }),
        fetch(`${API_BASE_URL}/products/detailed`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(filterPayload)
        }),
        fetch(`${API_BASE_URL}/products/seasonal`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(filterPayload)
        })
      ]);

      const basicData = await basicResponse.json();
      const detailedResult = await detailedResponse.json();
      const seasonalResult = await seasonalResponse.json();

      console.log('✅ ProductAnalysis: Data fetched successfully', {
        categories: basicData?.category_breakdown?.length || 0,
        products: detailedResult?.products?.length || 0,
        seasonal: seasonalResult?.seasonal_products?.length || 0
      });

      setProductData(basicData);
      setDetailedData(detailedResult);
      setSeasonalData(seasonalResult);
      setChartKey(prev => prev + 1);
      setLoading(false);
    } catch (err) {
      console.error('❌ ProductAnalysis: Fetch error:', err);
      setError(err.message);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProductData();
  }, [filterKey]);

  useEffect(() => {
    setChartKey(prev => prev + 1);
  }, [isDark]);

  const processedProducts = detailedData?.products || [];
  
  const overallTotal = productData?.total_revenue || 0;
  const overallCategories = productData?.total_categories || 0;
  const maxShare = productData?.max_share || 0;
  const avgCategoryRevenue = productData?.avg_category_revenue || 0;

  const categoryStats = useMemo(() => [...(productData?.category_breakdown || [])]
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 30)
    .map((item, index) => ({
      ...item,
      Level: index < 10 ? 'Level1' : index < 20 ? 'Level2' : 'Level3',
      share_of_total: item.revenue_share_percent || 0
    })), [productData]);

  const filteredCategory = useMemo(() => 
    categoryStats.filter(c => c.Level === selectedLevel), [selectedLevel, categoryStats]);
  
  const seasonalProducts = useMemo(() => seasonalData?.seasonal_products || [], [seasonalData]);
  const seasons = useMemo(() => [...new Set(seasonalProducts.map(s => s.season))].filter(Boolean).sort(), [seasonalProducts]);
  
  const filteredSeasonalProducts = useMemo(() => {
    let filtered = seasonalProducts;
    if (selectedSeason !== 'all') {
      filtered = filtered.filter(s => s.season === selectedSeason);
    }
    if (selectedLevel !== 'all') {
      filtered = filtered.filter(s => s.level === selectedLevel);
    }
    return filtered;
  }, [seasonalProducts, selectedSeason, selectedLevel]);

  const topQuantityProducts = useMemo(() =>
    (productData?.top_quantity_products || [])
      .sort((a, b) => b.total_quantity - a.total_quantity)
      .slice(0, 10), [productData]);

  const lowRevenueProducts = useMemo(() => productData?.bottom_revenue_products || [], [productData]);

  const lowQuantityProducts = useMemo(() => productData?.bottom_quantity_products || [], [productData]);

  const topCategoryName = categoryStats[0]?.category_name || 'N/A';

  const categoryLabelMap = useMemo(() => {
    const map = {};
    productData?.category_breakdown?.forEach(cat => {
      map[cat.category_name] = cat.label || 'UNKNOWN';
    });
    return map;
  }, [productData]);

  const productsByLabel = useMemo(() => {
    const groups = {};
    processedProducts.forEach(product => {
      const category = product.Category;
      if (category) {
        const label = categoryLabelMap[category];
        if (label && label !== 'UNKNOWN') {
          if (!groups[label]) groups[label] = [];
          groups[label].push(product);
        }
      }
    });
    return groups;
  }, [processedProducts, categoryLabelMap]);

  const pieData = useMemo(() => {
    if (!productData?.category_breakdown) return [];
    const labelRevenue = productData.category_breakdown.reduce((acc, cat) => {
      const label = cat.label || 'UNKNOWN';
      if (!acc[label]) {
        acc[label] = { revenue: 0, categories: [] };
      }
      acc[label].revenue += (cat.revenue || 0);
      acc[label].categories.push(cat.category_name);
      return acc;
    }, {});
    return Object.entries(labelRevenue).map(([name, data]) => ({ 
      name, 
      value: data.revenue,
      categories: data.categories
    })).sort((a, b) => b.value - a.value);
  }, [productData]);

  const labelCounts = useMemo(() => {
    if (!productData?.category_breakdown) return {};
    return productData.category_breakdown.reduce((acc, cat) => {
      const label = cat.label || 'UNKNOWN';
      acc[label] = (acc[label] || 0) + 1;
      return acc;
    }, {});
  }, [productData]);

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
              {entry.name}: {entry.name.includes('Revenue') 
                ? `₹${formatNumber(entry.value)}` 
                : formatNumber(entry.value)}
            </Typography>
          ))}
        </Box>
      );
    }
    return null;
  };

  const LabelTooltip = ({ active, payload, pieData, productsByLabel }) => {
    if (active && payload && payload.length) {
      const entry = payload[0];
      const labelName = entry.name;
      const products = productsByLabel[labelName] || [];
      
      const totalRevenue = pieData.reduce((sum, item) => sum + item.value, 0);
      const percentage = totalRevenue > 0 ? ((entry.value / totalRevenue) * 100).toFixed(1) : '0.0';
      
      return (
        <Box sx={{
          bgcolor: 'background.paper',
          p: 2,
          border: 1,
          borderColor: 'primary.main',
          borderRadius: 1,
          boxShadow: 3,
          color: 'text.primary',
          maxWidth: 300
        }}>
          <Typography variant="subtitle2" fontWeight="bold" color="primary.main" gutterBottom>
            {labelName} ({percentage}%)
          </Typography>
          <Typography variant="body2" sx={{ mt: 1, mb: 1, fontStyle: 'italic' }}>
            Revenue: ₹{formatNumber(entry.value)}
          </Typography>
          <Divider sx={{ my: 1 }} />
          <Typography variant="body2" fontWeight="bold" sx={{ mb: 1 }}>
            Products ({products.length}):
          </Typography>
          <Box sx={{ maxHeight: 200, overflow: 'auto' }}>
            {products.slice(0, 10).map((prod, idx) => (
              <Typography key={idx} variant="caption" sx={{ display: 'block', color: 'text.primary' }}>
                • {prod.Product}
              </Typography>
            ))}
            {products.length > 10 && (
              <Typography variant="caption" color="text.secondary">
                ... and {products.length - 10} more
              </Typography>
            )}
          </Box>
        </Box>
      );
    }
    return null;
  };

  const SEASON_COLORS = {
    'Summer': isDark ? '#ff9800' : '#ef6c00',
    'Winter': isDark ? '#42a5f5' : '#1565c0',
    'Monsoon': isDark ? '#66bb6a' : '#2e7d32',
    'Rainy': isDark ? '#66bb6a' : '#2e7d32',
    'Autumn': isDark ? '#d4a574' : '#8d6e63',
    'Spring': isDark ? '#ba68c8' : '#7b1fa2'
  };

  const getSeasonColor = (season) => {
    return SEASON_COLORS[season] || theme.palette.primary.main;
  };

  if (loading) {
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
          Loading product analysis...
        </Typography>
      </Box>
    );
  }

  if (error) {
    return (
      <Alert severity="error" sx={{ borderRadius: 2 }}>
        Error loading product data: {error}
      </Alert>
    );
  }

  if (!productData?.category_breakdown || productData.category_breakdown.length === 0) {
    return (
      <Alert severity="info" sx={{ borderRadius: 2 }}>
        No product data available. Please adjust your filters.
      </Alert>
    );
  }

  const handleTabChange = (event, newValue) => {
    setActiveTab(newValue);
    setChartKey(prev => prev + 1);
  };

  const renderNoDataAlert = (message) => (
    <Alert severity="info" sx={{ borderRadius: 2, mt: 2 }}>
      {message}
    </Alert>
  );

  const renderTopProducts = () => {
    if (!productData.category_breakdown || productData.category_breakdown.length === 0) {
      return renderNoDataAlert('No data available for top categories.');
    }
    if (!topQuantityProducts || topQuantityProducts.length === 0) {
      return renderNoDataAlert('No data available for top products.');
    }

    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        {/* Top Categories by Revenue */}
        <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ mb: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <TrendingUpIcon color="primary" />
                <Typography variant="h6" fontWeight={600} color="primary">
                  Top 10 Categories by Total Revenue
                </Typography>
              </Box>
            </Box>

            <ResponsiveContainer width="100%" height={450} key={`cat-chart-${chartKey}`}>
              <BarChart 
                data={productData.category_breakdown.slice(0,10)}
                margin={{ top: 40, right: 30, left: 80, bottom: 120 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                <XAxis 
                  dataKey="category_name" 
                  angle={-45} 
                  textAnchor="end" 
                  height={100} 
                  tick={{ fontSize: 11, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                  stroke={theme.palette.text.secondary}
                  label={{ 
                    value: 'Categories', 
                    position: 'insideBottom', 
                    offset: -15, 
                    style: { fontWeight: 'bold', fontSize: 14, fill: theme.palette.text.primary } 
                  }}
                />
                <YAxis 
                  tickFormatter={abbreviateNumber}
                  tick={{ fontSize: 12, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                  stroke={theme.palette.text.secondary}
                  label={{ 
                    value: 'Revenue (₹)', 
                    angle: -90, 
                    position: 'insideLeft', 
                    offset: 0,
                    style: { textAnchor: 'middle', fontWeight: 'bold', fontSize: 14, fill: theme.palette.text.primary } 
                  }}
                />
                <RechartsTooltip content={<CustomTooltip />} />
                <Bar 
                  dataKey="revenue" 
                  name="Revenue" 
                  fill={theme.palette.primary.main}
                  fillOpacity={1}
                  radius={[8, 8, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>

            <TableContainer component={Paper} sx={{ mt: 2, maxHeight: 400 }}>
              <Table stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell><strong>Category</strong></TableCell>
                    <TableCell align="right"><strong>Total Revenue</strong></TableCell>
                    <TableCell align="right"><strong>Total Quantity</strong></TableCell>
                    <TableCell align="right"><strong>Transaction Count</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {productData.category_breakdown.slice(0,10).map((item) => (
                    <TableRow key={item.category_name || item.revenue_rank} hover>
                      <TableCell>{item.category_name}</TableCell>
                      <TableCell align="right">₹{formatNumber(item.revenue)}</TableCell>
                      <TableCell align="right">{formatNumber(item.total_quantity)}</TableCell>
                      <TableCell align="right">{formatNumber(item.transaction_count)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>

        {/* Top Products by Quantity */}
        <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <BarChartIcon color="primary" />
                <Typography variant="h6" fontWeight={600} color="primary">
                  Top 10 Products by Quantity
                </Typography>
              </Box>
            </Box>

            <ResponsiveContainer width="100%" height={450} key={`qty-chart-${chartKey}`}>
              <BarChart 
                data={topQuantityProducts}
                margin={{ top: 40, right: 30, left: 80, bottom: 120 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                <XAxis 
                  dataKey="product_name" 
                  angle={-45} 
                  textAnchor="end" 
                  height={100} 
                  tick={{ fontSize: 11, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                  stroke={theme.palette.text.secondary}
                  label={{ 
                    value: 'Products', 
                    position: 'insideBottom', 
                    offset: -15, 
                    style: { fontWeight: 'bold', fontSize: 14, fill: theme.palette.text.primary } 
                  }}
                />
                <YAxis 
                  tickFormatter={abbreviateNumber}
                  tick={{ fontSize: 12, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                  stroke={theme.palette.text.secondary}
                  label={{ 
                    value: 'Quantity', 
                    angle: -90, 
                    position: 'insideLeft', 
                    offset: 0,
                    style: { textAnchor: 'middle', fontWeight: 'bold', fontSize: 14, fill: theme.palette.text.primary } 
                  }}
                />
                <RechartsTooltip content={<CustomTooltip />} />
                <Bar 
                  dataKey="total_quantity" 
                  name="Quantity" 
                  fill={theme.palette.warning.main}
                  fillOpacity={1}
                  radius={[8, 8, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>

            <TableContainer component={Paper} sx={{ mt: 2, maxHeight: 400 }}>
              <Table stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell><strong>Product</strong></TableCell>
                    <TableCell align="right"><strong>Total Revenue</strong></TableCell>
                    <TableCell align="right"><strong>Total Quantity</strong></TableCell>
                    <TableCell align="right"><strong>Transaction Count</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {topQuantityProducts.map((item) => (
                    <TableRow key={item.product_name} hover>
                      <TableCell>{item.product_name}</TableCell>
                      <TableCell align="right">₹{formatNumber(item.total_revenue)}</TableCell>
                      <TableCell align="right">{formatNumber(item.total_quantity)}</TableCell>
                      <TableCell align="right">{formatNumber(item.transaction_count)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>

        <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
          <CardContent sx={{ p: 3 }}>
            <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
              <DownloadIcon sx={{ mr: 1, verticalAlign: 'middle', fontSize: '1.5rem' }} />
              Export Top Performers Data
            </Typography>
            <Divider sx={{ mb: 2 }} />
            <Button
              variant="contained"
              startIcon={<DownloadIcon />}
              onClick={() => downloadFromEndpoint('/products/export/top-performers', 'top_performers')}
              color="primary"
              fullWidth
              size="large"
            >
              Download Top Performers
            </Button>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
              Export top performing products and categories data
            </Typography>
          </CardContent>
        </Card>
      </Box>
    );
  };

  const renderUnderperformers = () => {
    if (lowRevenueProducts.length === 0 && lowQuantityProducts.length === 0) {
      return renderNoDataAlert('No data available for underperformers.');
    }

    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ mb: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <TrendingDownIcon color="error" />
                <Typography variant="h6" fontWeight={600} color="error">
                  Bottom 10 Products by Revenue 
                </Typography>
              </Box>
            </Box>

            <ResponsiveContainer width="100%" height={450} key={`low-rev-${chartKey}`}>
              <BarChart 
                data={lowRevenueProducts}
                margin={{ top: 40, right: 30, left: 80, bottom: 120 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                <XAxis 
                  dataKey="product_name" 
                  angle={-45} 
                  textAnchor="end" 
                  height={100} 
                  tick={{ fontSize: 11, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                  stroke={theme.palette.text.secondary}
                  label={{ 
                    value: 'Products', 
                    position: 'insideBottom', 
                    offset: -15, 
                    style: { fontWeight: 'bold', fontSize: 14, fill: theme.palette.text.primary } 
                  }}
                />
                <YAxis 
                  tickFormatter={abbreviateNumber}
                  tick={{ fontSize: 12, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                  stroke={theme.palette.text.secondary}
                  label={{ 
                    value: 'Revenue (₹)', 
                    angle: -90, 
                    position: 'insideLeft', 
                    offset: 0,
                    style: { textAnchor: 'middle', fontWeight: 'bold', fontSize: 14, fill: theme.palette.text.primary } 
                  }}
                />
                <RechartsTooltip content={<CustomTooltip />} />
                <Bar 
                  dataKey="total_revenue" 
                  name="Revenue" 
                  fill={theme.palette.error.main}
                  fillOpacity={1}
                  radius={[8, 8, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>

            <TableContainer component={Paper} sx={{ mt: 2, maxHeight: 400 }}>
              <Table stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell><strong>Product</strong></TableCell>
                    <TableCell align="right"><strong>Total Revenue</strong></TableCell>
                    <TableCell align="right"><strong>Total Quantity</strong></TableCell>
                    <TableCell align="right"><strong>Transaction Count</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {lowRevenueProducts.map((item) => (
                    <TableRow key={item.product_id || item.product_name} hover>
                      <TableCell>{item.product_name}</TableCell>
                      <TableCell align="right">₹{formatNumber(item.total_revenue)}</TableCell>
                      <TableCell align="right">{formatNumber(item.total_quantity)}</TableCell>
                      <TableCell align="right">{formatNumber(item.transaction_count)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>

        <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ mb: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <TrendingDownIcon color="error" />
                <Typography variant="h6" fontWeight={600} color="error">
                  Bottom 10 Products by Quantity
                </Typography>
              </Box>
            </Box>

            <ResponsiveContainer width="100%" height={450} key={`low-qty-${chartKey}`}>
              <BarChart 
                data={lowQuantityProducts}
                margin={{ top: 40, right: 30, left: 80, bottom: 120 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                <XAxis 
                  dataKey="product_name" 
                  angle={-45} 
                  textAnchor="end" 
                  height={100} 
                  tick={{ fontSize: 11, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                  stroke={theme.palette.text.secondary}
                  label={{ 
                    value: 'Products', 
                    position: 'insideBottom', 
                    offset: -15, 
                    style: { fontWeight: 'bold', fontSize: 14, fill: theme.palette.text.primary } 
                  }}
                />
                <YAxis 
                  tickFormatter={abbreviateNumber}
                  tick={{ fontSize: 12, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                  stroke={theme.palette.text.secondary}
                  label={{ 
                    value: 'Quantity', 
                    angle: -90, 
                    position: 'insideLeft', 
                    offset: 0,
                    style: { textAnchor: 'middle', fontWeight: 'bold', fontSize: 14, fill: theme.palette.text.primary } 
                  }}
                />
                <RechartsTooltip content={<CustomTooltip />} />
                <Bar 
                  dataKey="total_quantity" 
                  name="Quantity" 
                  fill="#7b1fa2"
                  fillOpacity={1}
                  radius={[8, 8, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>

            <TableContainer component={Paper} sx={{ mt: 2, maxHeight: 400 }}>
              <Table stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell><strong>Product</strong></TableCell>
                    <TableCell align="right"><strong>Total Revenue</strong></TableCell>
                    <TableCell align="right"><strong>Total Quantity</strong></TableCell>
                    <TableCell align="right"><strong>Transaction Count</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {lowQuantityProducts.map((item) => (
                    <TableRow key={item.product_id || item.product_name} hover>
                      <TableCell>{item.product_name}</TableCell>
                      <TableCell align="right">₹{formatNumber(item.total_revenue)}</TableCell>
                      <TableCell align="right">{formatNumber(item.total_quantity)}</TableCell>
                      <TableCell align="right">{formatNumber(item.transaction_count)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>

        <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
          <CardContent sx={{ p: 3 }}>
            <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
              <DownloadIcon sx={{ mr: 1, verticalAlign: 'middle', fontSize: '1.5rem' }} />
              Export Underperformers Data
            </Typography>
            <Divider sx={{ mb: 2 }} />
            <Button
              variant="contained"
              startIcon={<DownloadIcon />}
              onClick={() => downloadFromEndpoint('/products/export/underperformers', 'underperformers')}
              color="primary"
              fullWidth
              size="large"
            >
              Download Underperformers
            </Button>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
              Export bottom performing products data
            </Typography>
          </CardContent>
        </Card>
      </Box>
    );
  };

  const renderCategoryBreakdown = () => {
    if (!categoryStats || categoryStats.length === 0) {
      return renderNoDataAlert('No data available for category breakdown.');
    }

    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
          <CardContent sx={{ p: 2 }}>
            <FormControl size="small" sx={{ minWidth: 200 }}>
              <InputLabel>Level Filter</InputLabel>
              <Select
                value={selectedLevel}
                onChange={(e) => {
                  setSelectedLevel(e.target.value);
                  setChartKey(prev => prev + 1);
                }}
                label="Level Filter"
              >
                <MenuItem value="Level1">Level1 (Top 1-10)</MenuItem>
                <MenuItem value="Level2">Level2 (11-20)</MenuItem>
                <MenuItem value="Level3">Level3 (21-30)</MenuItem>
              </Select>
            </FormControl>
          </CardContent>
        </Card>

        <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
              <PieChartIcon color="primary" />
              <Typography variant="h6" fontWeight={600} color="primary">
                Revenue Share by Category
              </Typography>
            </Box>
            <ResponsiveContainer width="100%" height={500} key={`pie-${chartKey}`}>
              <PieChart>
                <Pie 
                  data={filteredCategory} 
                  dataKey="share_of_total" 
                  nameKey="category_name" 
                  cx="50%" 
                  cy="50%" 
                  outerRadius={150}
                  fillOpacity={1}
                  isAnimationActive={false}
                  label={({ name, value }) => `${name.substring(0, 15)} ${value.toFixed(2)}%`}
                >
                  {filteredCategory.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <RechartsTooltip content={<CustomTooltip />} />
                <Legend layout="vertical" align="right" verticalAlign="middle" />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
              <CategoryIcon color="primary" />
              <Typography variant="h6" fontWeight={600} color="primary">
                Total Revenue by Category
              </Typography>
            </Box>
            <ResponsiveContainer width="100%" height={450} key={`cat-breakdown-${chartKey}`}>
              <BarChart 
                data={filteredCategory}
                margin={{ top: 20, right: 30, left: 80, bottom: 120 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                <XAxis 
                  dataKey="category_name" 
                  angle={-45} 
                  textAnchor="end" 
                  height={100} 
                  tick={{ fontSize: 11, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                  stroke={theme.palette.text.secondary}
                  label={{ 
                    value: 'Categories', 
                    position: 'insideBottom', 
                    offset: -15, 
                    style: { fontWeight: 'bold', fontSize: 14, fill: theme.palette.text.primary } 
                  }}
                />
                <YAxis 
                  tickFormatter={abbreviateNumber}
                  tick={{ fontSize: 12, fill: theme.palette.text.secondary, fontWeight: 'bold' }}
                  stroke={theme.palette.text.secondary}
                  label={{ 
                    value: 'Revenue (₹)', 
                    angle: -90, 
                    position: 'insideLeft', 
                    offset: 0,
                    style: { textAnchor: 'middle', fontWeight: 'bold', fontSize: 14, fill: theme.palette.text.primary } 
                  }}
                />
                <RechartsTooltip content={<CustomTooltip />} />
                <Bar 
                  dataKey="revenue" 
                  name="Revenue" 
                  radius={[8, 8, 0, 0]}
                  fillOpacity={1}
                  isAnimationActive={false}
                >
                  {filteredCategory.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Grid container spacing={2}>
          <Grid item xs={12} sm={6} md={3}>
            <Card sx={{ bgcolor: 'primary.50', border: 1, borderColor: 'primary.main' }}>
              <CardContent sx={{ textAlign: 'center', p: 2 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>
                  CATEGORIES
                </Typography>
                <Typography variant="h4" fontWeight="bold" color="primary.main">
                  {overallCategories}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card sx={{ bgcolor: 'success.50', border: 1, borderColor: 'success.main' }}>
              <CardContent sx={{ textAlign: 'center', p: 2 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>
                  TOTAL REVENUE
                </Typography>
                <Typography variant="h4" fontWeight="bold" color="success.main">
                  ₹{formatNumber(overallTotal)}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card sx={{ bgcolor: 'warning.50', border: 1, borderColor: 'warning.main' }}>
              <CardContent sx={{ textAlign: 'center', p: 2 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>
                  MAX SHARE ({topCategoryName.substring(0, 15)})
                </Typography>
                <Typography variant="h4" fontWeight="bold" color="warning.main">
                  {formatPercentage(maxShare)}%
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card sx={{ bgcolor: 'info.50', border: 1, borderColor: 'info.main' }}>
              <CardContent sx={{ textAlign: 'center', p: 2 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>
                  AVG CATEGORY REVENUE
                </Typography>
                <Typography variant="h4" fontWeight="bold" color="info.main">
                  ₹{formatNumber(avgCategoryRevenue)}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        {/* Download Card for Category Breakdown */}
        <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
          <CardContent sx={{ p: 3 }}>
            <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
              <DownloadIcon sx={{ mr: 1, verticalAlign: 'middle', fontSize: '1.5rem' }} />
              Export Category Breakdown Data
            </Typography>
            <Divider sx={{ mb: 2 }} />
            <FormControl fullWidth size="small" sx={{ mb: 2 }}>
              <InputLabel>Level Filter</InputLabel>
              <Select
                value={selectedLevel}
                onChange={(e) => {
                  setSelectedLevel(e.target.value);
                  setChartKey(prev => prev + 1);
                }}
                label="Level Filter"
              >
                <MenuItem value="Level1">Level1 (Top 1-10)</MenuItem>
                <MenuItem value="Level2">Level2 (11-20)</MenuItem>
                <MenuItem value="Level3">Level3 (21-30)</MenuItem>
              </Select>
            </FormControl>
            <Button
              variant="contained"
              startIcon={<DownloadIcon />}
              onClick={() => downloadCSVFromData(filteredCategory, `category_breakdown_${selectedLevel.toLowerCase()}`)}
              color="primary"
              fullWidth
              size="large"
              disabled={filteredCategory.length === 0}
            >
              Download Category Breakdown ({selectedLevel})
            </Button>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
              Exporting filtered data for selected level: "{selectedLevel}" ({filteredCategory.length} categories)
            </Typography>
          </CardContent>
        </Card>
      </Box>
    );
  };

  const renderProductInsights = () => {
    if (!productData?.category_breakdown || productData.category_breakdown.length === 0) {
      return renderNoDataAlert('No product insights available.');
    }

    if (pieData.length === 0) {
      return renderNoDataAlert('No insights data available for rendering.');
    }

    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ mb: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <InsightsIcon color="primary" />
                <Typography variant="h6" fontWeight={600} color="primary">
                  Category Distribution by Performance Label
                </Typography>
              </Box>
            </Box>
            <ResponsiveContainer width="100%" height={500} key={`insights-${chartKey}`}>
              <PieChart>
                <Pie 
                  data={pieData} 
                  dataKey="value" 
                  nameKey="name" 
                  cx="50%" 
                  cy="50%" 
                  outerRadius={150}
                  fillOpacity={1}
                  isAnimationActive={false}
                  label={({ name, percent }) => `${name} ${((percent * 100).toFixed(2))}%`}
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <RechartsTooltip content={<LabelTooltip pieData={pieData} productsByLabel={productsByLabel} />} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Grid container spacing={2}>
          {Object.entries(labelCounts).map(([label, count], index) => (
            <Grid item xs={12} sm={6} md={4} key={label}>
              <Card sx={{ 
                bgcolor: `${COLORS[index % COLORS.length]}15`, 
                border: 1, 
                borderColor: COLORS[index % COLORS.length] 
              }}>
                <CardContent sx={{ textAlign: 'center', p: 2 }}>
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>
                    {label.toUpperCase()}
                  </Typography>
                  <Typography variant="h4" fontWeight="bold" sx={{ color: COLORS[index % COLORS.length] }}>
                    {count}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Categories
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      </Box>
    );
  };

  const renderSeasonBreakdown = () => {
    if (!seasonalProducts || seasonalProducts.length === 0) {
      return renderNoDataAlert('No seasonal data available.');
    }

    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
          <CardContent sx={{ p: 2 }}>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <FormControl fullWidth size="small">
                  <InputLabel>Level Filter</InputLabel>
                  <Select
                    value={selectedLevel}
                    onChange={(e) => {
                      setSelectedLevel(e.target.value);
                      setChartKey(prev => prev + 1);
                    }}
                    label="Level Filter"
                  >
                    <MenuItem value="all">All Levels</MenuItem>
                    <MenuItem value="Level1">Level1 (Top 1-10)</MenuItem>
                    <MenuItem value="Level2">Level2 (11-20)</MenuItem>
                    <MenuItem value="Level3">Level3 (21-30)</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6}>
                <FormControl fullWidth size="small">
                  <InputLabel>Season Filter</InputLabel>
                  <Select
                    value={selectedSeason}
                    onChange={(e) => {
                      setSelectedSeason(e.target.value);
                      setChartKey(prev => prev + 1);
                    }}
                    label="Season Filter"
                  >
                    <MenuItem value="all">All Seasons</MenuItem>
                    {seasons.map(s => <MenuItem key={s} value={s}>{s}</MenuItem>)}
                  </Select>
                </FormControl>
              </Grid>
            </Grid>
          </CardContent>
        </Card>

        {filteredSeasonalProducts.length > 0 ? (
          <>
            <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
              <CardContent sx={{ p: 3 }}>
                <Box sx={{ mb: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <SeasonIcon color="primary" />
                    <Typography variant="h6" fontWeight={600} color="primary">
                      Season-wise Product Revenue (Top 20)
                    </Typography>
                  </Box>
                </Box>
                <ResponsiveContainer width="100%" height={500} key={`treemap-${chartKey}`}>
                  <Treemap
                    data={filteredSeasonalProducts.slice(0, 20).map(s => ({ 
                      name: `${s.season} - ${s.product_name}`, 
                      season: s.season,
                      product: s.product_name,
                      size: s.total_revenue 
                    }))}
                    dataKey="size"
                    aspectRatio={4 / 3}
                    stroke={theme.palette.divider}
                    isAnimationActive={false}
                    content={({ x, y, width, height, name, season, product }) => {
                      const color = getSeasonColor(season);
                      const shouldShowText = width > 80 && height > 40;
                      const productName = product?.length > 25 ? product.substring(0, 25) + '...' : product;
                      
                      return (
                        <g>
                          <rect
                            x={x}
                            y={y}
                            width={width}
                            height={height}
                            style={{
                              fill: color,
                              stroke: theme.palette.background.default,
                              strokeWidth: 3,
                              opacity: 0.9
                            }}
                          />
                          {shouldShowText && (
                            <>
                              <text
                                x={x + width / 2}
                                y={y + height / 2 - 8}
                                textAnchor="middle"
                                fill="#fff"
                                fontSize={11}
                                fontWeight="bold"
                              >
                                {season}
                              </text>
                              <text
                                x={x + width / 2}
                                y={y + height / 2 + 8}
                                textAnchor="middle"
                                fill="#fff"
                                fontSize={10}
                                opacity={0.9}
                              >
                                {productName}
                              </text>
                            </>
                          )}
                        </g>
                      );
                    }}
                  >
                    <RechartsTooltip 
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <Box sx={{
                              bgcolor: 'background.paper',
                              p: 2,
                              border: 2,
                              borderColor: getSeasonColor(data.season),
                              borderRadius: 1,
                              boxShadow: 3,
                              color: 'text.primary'
                            }}>
                              <Chip 
                                label={data.season} 
                                size="small" 
                                sx={{ 
                                  bgcolor: getSeasonColor(data.season), 
                                  color: '#fff',
                                  fontWeight: 'bold',
                                  mb: 1
                                }} 
                              />
                              <Typography variant="body2" fontWeight="bold" sx={{ mt: 1 }}>
                                {data.product}
                              </Typography>
                              <Typography variant="body2" color="primary.main" fontWeight="bold" sx={{ mt: 0.5 }}>
                                Revenue: ₹{formatNumber(data.size)}
                              </Typography>
                            </Box>
                          );
                        }
                        return null;
                      }}
                    />
                  </Treemap>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Download Card for Seasonal Data */}
            <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
              <CardContent sx={{ p: 3 }}>
                <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
                  <DownloadIcon sx={{ mr: 1, verticalAlign: 'middle', fontSize: '1.5rem' }} />
                  Export Seasonal Data
                </Typography>
                <Divider sx={{ mb: 2 }} />
                <Button
                  variant="contained"
                  startIcon={<DownloadIcon />}
                  onClick={() => downloadFromEndpoint('/products/export/treemap', 'seasonal_treemap')}
                  color="primary"
                  fullWidth
                  size="large"
                >
                  Download Seasonal Data
                </Button>
                <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                  Export all seasonal data
                </Typography>
              </CardContent>
            </Card>
          </>
        ) : (
          <Alert severity="info" sx={{ borderRadius: 2 }}>
            No seasonal data available for the selected filters.
          </Alert>
        )}
      </Box>
    );
  };

  const tabConfig = [
    { value: 'top-products', label: 'Top Products', icon: <TrendingUpIcon />, render: renderTopProducts },
    { value: 'underperformers', label: 'Underperformers', icon: <TrendingDownIcon />, render: renderUnderperformers },
    { value: 'category-breakdown', label: 'Category Breakdown', icon: <CategoryIcon />, render: renderCategoryBreakdown },
    { value: 'product-insights', label: 'Product Insights', icon: <InsightsIcon />, render: renderProductInsights },
    { value: 'season-breakdown', label: 'Season Breakdown', icon: <SeasonIcon />, render: renderSeasonBreakdown }
  ];

  return (
    <Box sx={{ 
      bgcolor: 'background.default',
      color: 'text.primary',
      borderRadius: 2,
      overflow: 'hidden'
    }}>
      <Card sx={{ 
        mb: 2, 
        borderRadius: 2,
        boxShadow: isDark ? 3 : 1,
        border: `1px solid ${theme.palette.divider}`
      }}>
        <CardContent sx={{ p: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <BarChartIcon color="primary" fontSize="small" />
            <Typography variant="h6" fontWeight={600} color="primary">
              Product-Level Analysis
            </Typography>
          </Box>
        </CardContent>
      </Card>

      {productData?.category_breakdown && (
        <Alert severity="info" icon={<SeasonIcon />} sx={{ mb: 3, borderRadius: 2 }}>
          <strong>Season Definitions:</strong> Spring (Feb-Mar) | Summer (Apr-Jun) | Rainy (July-Sep) | Autumn (Oct-Nov) | Winter (Dec-Jan)
        </Alert>
      )}

      <Tabs 
        value={activeTab} 
        onChange={handleTabChange}
        sx={{
          mb: 3,
          '& .MuiTabs-indicator': {
            bgcolor: 'primary.main',
            height: 3
          }
        }}
        variant="scrollable"
        scrollButtons="auto"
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

      <Box>
        {tabConfig.find(t => t.value === activeTab)?.render()}
      </Box>
    </Box>
  );
};

export default ProductAnalysis;