import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  Legend,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar
} from 'recharts';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  Chip,
  Alert,
  CircularProgress,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Grid,
  Divider,
  IconButton,
  Tooltip as MuiTooltip,
  Paper
} from '@mui/material';
import {
  Download as DownloadIcon,
  Star as StarIcon,
  Warning as WarningIcon,
  Store as StoreIcon,
  Assessment as AssessmentIcon,
  BarChart as BarChartIcon,
  PieChart as PieChartIcon,
  Analytics as AnalyticsIcon,
  TrendingUp as TrendingUpIcon
} from '@mui/icons-material';

// Custom hook for deep comparison
const useDeepCompareEffect = (effect, deps) => {
  const ref = useRef();
  if (!ref.current || JSON.stringify(ref.current) !== JSON.stringify(deps)) {
    ref.current = deps;
  }
  useEffect(effect, [ref.current]);
};

// Debounce utility
const useDebounceCallback = (callback, delay) => {
  const timeoutRef = useRef();
  return useCallback((...args) => {
    clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => callback(...args), delay);
  }, [callback, delay]);
};

const ShopAnalysis = ({ filters, formatNumber, theme }) => {
  const isDark = theme?.palette?.mode === 'dark';
  const [activeTab, setActiveTab] = useState(0);
  
  // Color palette fallbacks
  const colors = {
    primary: theme?.palette?.primary?.main || '#1976d2',
    secondary: theme?.palette?.secondary?.main || '#9c27b0',
    success: theme?.palette?.success?.main || '#2e7d32',
    warning: theme?.palette?.warning?.main || '#ed6c02',
    error: theme?.palette?.error?.main || '#d32f2f',
    info: theme?.palette?.info?.main || '#0288d1',
    text: {
      primary: theme?.palette?.text?.primary || '#ffffff',
      secondary: theme?.palette?.text?.secondary || '#b0bec5'
    },
    divider: theme?.palette?.divider || 'rgba(255, 255, 255, 0.12)'
  };
  
  // Tab-specific loading states
  const [loadingStates, setLoadingStates] = useState({
    0: false, 1: false, 2: false, 3: false
  });
  const [error, setError] = useState(null);
  const abortControllerRef = useRef(null);
  
  // State for data
  const [shopPerformance, setShopPerformance] = useState([]);
  const [performers, setPerformers] = useState({
    high_performers: [],
    low_performers: [],
    average_performers: [],
    performance_distribution: {}
  });
  const [preferences, setPreferences] = useState({
    top_product_by_store: [],
    product_variety_by_store: [],
    stores_specialized_by_category: [],
    summary: {
      stores_analyzed: 0,
      avg_product_variety: 0,
      max_product_variety: 0,
      min_product_variety: 0
    }
  });
  const [insights, setInsights] = useState({
    store_metrics: [],
    key_insights: {},
    normalized_metrics: [],
    summary: {}
  });
  const [conceptAnalysis, setConceptAnalysis] = useState([]);
  const [conceptStores, setConceptStores] = useState({});
  const [storeList, setStoreList] = useState([]);
  
  // State for exports and selections
  const [selectedStore, setSelectedStore] = useState('All Outlets');

  const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

  const COLORS = {
    'High Performer': colors.primary,
    'Average Performer': colors.warning,
    'Needs Attention': colors.error
  };

  // Enhanced radar colors with better visibility
  const radarColors = ['#8884d8', '#82ca9d', '#ffc658', '#ff7300', '#a4de6c', '#d0ed57'];

  // Function to lighten a hex color
  const lightenColor = (hex, percent) => {
    let num = parseInt(hex.replace("#", ""), 16);
    let amt = Math.round(2.55 * percent);
    let R = (num >> 16) + amt;
    let G = (num >> 8 & 0x00FF) + amt;
    let B = (num & 0x0000FF) + amt;
    R = (R > 255 ? 255 : R);
    G = (G > 255 ? 255 : G);
    B = (B > 255 ? 255 : B);
    return "#" + (R.toString(16).length === 1 ? "0" + R.toString(16) : R.toString(16)) +
      (G.toString(16).length === 1 ? "0" + G.toString(16) : G.toString(16)) +
      (B.toString(16).length === 1 ? "0" + B.toString(16) : B.toString(16));
  };

  // Generic fetch helper with abort and debounce
  const debouncedFetch = useDebounceCallback(async (url, body, setter, tabIndex) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    try {
      setLoadingStates(prev => ({ ...prev, [tabIndex]: true }));
      setError(null);

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: abortControllerRef.current.signal
      });

      if (!response.ok) throw new Error(`Failed to fetch ${url}`);
      
      const result = await response.json();
      setter(result);
    } catch (err) {
      if (err.name !== 'AbortError') {
        setError(err.message);
        console.error(`Error fetching ${url}:`, err);
        setter(null);
      }
    } finally {
      setLoadingStates(prev => ({ ...prev, [tabIndex]: false }));
    }
  }, 500);

  // Fetch shop performance data
  const fetchShopPerformance = useCallback(() => {
    debouncedFetch(`${API_BASE_URL}/api/analysis/shops/performance`, { filters }, (result) => {
      setShopPerformance(result?.branch_performance || []);
    }, 0);
  }, [debouncedFetch, filters]);

  // Fetch performers data
  const fetchPerformers = useCallback(() => {
    debouncedFetch(`${API_BASE_URL}/api/analysis/shops/performers`, { filters }, setPerformers, 1);
  }, [debouncedFetch, filters]);

  // Fetch preferences data
  const fetchPreferences = useCallback(() => {
    debouncedFetch(`${API_BASE_URL}/api/analysis/shops/preferences`, { filters }, (result) => {
      setPreferences({
        top_product_by_store: result?.top_product_by_store || [],
        product_variety_by_store: result?.product_variety_by_store || [],
        stores_specialized_by_category: result?.stores_specialized_by_category || [],
        summary: result?.summary || {}
      });
    }, 2);
  }, [debouncedFetch, filters]);

  // Fetch insights data
  const fetchInsights = useCallback(() => {
    debouncedFetch(`${API_BASE_URL}/api/analysis/shops/insights`, { filters }, setInsights, 3);
  }, [debouncedFetch, filters]);

  // Fetch concept analysis
  const fetchConceptAnalysis = useCallback(() => {
    fetch(`${API_BASE_URL}/api/analysis/shops/concept-analysis`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filters })
    })
      .then(res => {
        if (!res.ok) throw new Error('Failed to fetch concept analysis');
        return res.json();
      })
      .then(result => {
        setConceptAnalysis(result.concept_performance || []);
      })
      .catch(err => {
        if (err.name !== 'AbortError') {
          console.error('Error fetching concept analysis:', err);
          setConceptAnalysis([]);
        }
      });
  }, [filters]);

  // Fetch store list
  const fetchStoreList = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/analysis/shops/list`);
      if (!response.ok) throw new Error('Failed to fetch store list');
      const result = await response.json();
      setStoreList(result.stores || []);
    } catch (err) {
      console.error('Error fetching store list:', err);
      setStoreList([]);
    }
  }, []);

  // Export functions
  const exportShopData = async (exportType, exportParams = {}) => {
    const currentLoading = loadingStates[activeTab];
    if (currentLoading) return;

    try {
      setLoadingStates(prev => ({ ...prev, [activeTab]: true }));
      const response = await fetch(`${API_BASE_URL}/api/analysis/shops/export`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          filters, 
          export_type: exportType,
          export_params: exportParams
        })
      });
      
      if (!response.ok) throw new Error('Failed to export data');
      
      const result = await response.json();
      
      const blob = new Blob([result.csv], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = result.filename;
      link.click();
      window.URL.revokeObjectURL(url);
      
      setError(null);
    } catch (err) {
      setError(err.message);
      console.error('Error exporting shop data:', err);
    } finally {
      setLoadingStates(prev => ({ ...prev, [activeTab]: false }));
    }
  };

  const exportConceptData = async () => {
    const currentLoading = loadingStates[activeTab];
    if (currentLoading) return;

    try {
      setLoadingStates(prev => ({ ...prev, [activeTab]: true }));
      const response = await fetch(`${API_BASE_URL}/api/analysis/shops/export/concept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filters })
      });
      
      if (!response.ok) throw new Error('Failed to export concept data');
      
      const result = await response.json();
      
      const blob = new Blob([result.csv], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = result.filename;
      link.click();
      window.URL.revokeObjectURL(url);
      
      setError(null);
    } catch (err) {
      setError(err.message);
      console.error('Error exporting concept data:', err);
    } finally {
      setLoadingStates(prev => ({ ...prev, [activeTab]: false }));
    }
  };

  const exportShopLevelData = async () => {
    const currentLoading = loadingStates[activeTab];
    if (currentLoading) return;

    try {
      setLoadingStates(prev => ({ ...prev, [activeTab]: true }));
      const response = await fetch(`${API_BASE_URL}/api/analysis/shops/export/shop-level`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filters })
      });
      
      if (!response.ok) throw new Error('Failed to export shop level data');
      
      const result = await response.json();
      
      const blob = new Blob([result.csv], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = result.filename;
      link.click();
      window.URL.revokeObjectURL(url);
      
      setError(null);
    } catch (err) {
      setError(err.message);
      console.error('Error exporting shop level data:', err);
    } finally {
      setLoadingStates(prev => ({ ...prev, [activeTab]: false }));
    }
  };

  const exportOutletPerformanceData = async () => {
    const currentLoading = loadingStates[activeTab];
    if (currentLoading) return;

    try {
      setLoadingStates(prev => ({ ...prev, [activeTab]: true }));
      const response = await fetch(`${API_BASE_URL}/api/analysis/shops/export/outlet-performance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filters })
      });
      
      if (!response.ok) throw new Error('Failed to export outlet performance data');
      
      const result = await response.json();
      
      const blob = new Blob([result.csv], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = result.filename;
      link.click();
      window.URL.revokeObjectURL(url);
      
      setError(null);
    } catch (err) {
      setError(err.message);
      console.error('Error exporting outlet performance data:', err);
    } finally {
      setLoadingStates(prev => ({ ...prev, [activeTab]: false }));
    }
  };

  useEffect(() => {
    fetchStoreList();
  }, [fetchStoreList]);

  useDeepCompareEffect(() => {
    switch (activeTab) {
      case 0:
        fetchShopPerformance();
        break;
      case 1:
        fetchPerformers();
        break;
      case 2:
        fetchPreferences();
        break;
      case 3:
        fetchInsights();
        fetchConceptAnalysis();
        break;
      default:
        break;
    }
  }, [activeTab, filters, fetchShopPerformance, fetchPerformers, fetchPreferences, fetchInsights, fetchConceptAnalysis]);

  useEffect(() => {
    if (insights.store_metrics && conceptAnalysis.length > 0) {
      const storesByConcept = {};
      conceptAnalysis.forEach(concept => {
        storesByConcept[concept.Concept] = insights.store_metrics
          .filter(shop => shop.concept === concept.Concept)
          .map(shop => shop.store_no);
      });
      setConceptStores(storesByConcept);
    }
  }, [insights.store_metrics, conceptAnalysis]);

  const performanceSummary = useMemo(() => [
    { category: 'High Performer', count: performers.high_performers?.length || 0 },
    { category: 'Average Performer', count: performers.average_performers?.length || 0 },
    { category: 'Needs Attention', count: performers.low_performers?.length || 0 }
  ].filter(item => item.count > 0), [performers]);

  const sortedDailyData = useMemo(() => 
    [...shopPerformance].sort((a, b) => b.daily_average - a.daily_average), 
    [shopPerformance]
  );

  const selectedRadarStores = useMemo(() => 
    selectedStore === 'All Outlets' 
      ? insights.normalized_metrics?.slice(0, 5) 
      : insights.normalized_metrics?.filter(s => s.store_no === selectedStore),
    [insights.normalized_metrics, selectedStore]
  );

  const radarData = useMemo(() => selectedRadarStores ? [
    {
      metric: 'Total Revenue',
      ...Object.fromEntries(selectedRadarStores.map(s => [s.store_no, s.total_revenue_normalized]))
    },
    {
      metric: 'Daily Average',
      ...Object.fromEntries(selectedRadarStores.map(s => [s.store_no, s.revenue_per_day_normalized]))
    },
    {
      metric: 'Per Transaction',
      ...Object.fromEntries(selectedRadarStores.map(s => [s.store_no, s.revenue_per_transaction_normalized]))
    },
    {
      metric: 'Product Variety',
      ...Object.fromEntries(selectedRadarStores.map(s => [s.store_no, s.product_variety_normalized]))
    },
    {
      metric: 'Active Hours',
      ...Object.fromEntries(selectedRadarStores.map(s => [s.store_no, s.active_hours_normalized || 0]))
    }
  ] : [], [selectedRadarStores]);

  const handleExportAllPerformance = useCallback(() => {
    exportOutletPerformanceData();
  }, [exportOutletPerformanceData]);

  const shortenOutletName = (name) => {
    if (!name) return '';
    const words = name.split(' ');
    if (words.length > 2) {
      return `${words[0]} ${words[1]}...`;
    }
    return name;
  };

  const shortenCategory = (name) => {
    if (!name) return '';
    return name.length > 15 ? name.substring(0, 12) + '...' : name;
  };

  // Custom Tooltip matching TimeSeriesAnalysis style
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

  const PerformanceTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      let stores = [];
      if (data.category === 'High Performer') stores = performers.high_performers || [];
      else if (data.category === 'Average Performer') stores = performers.average_performers || [];
      else if (data.category === 'Needs Attention') stores = performers.low_performers || [];

      return (
        <Box sx={{
          bgcolor: 'background.paper',
          p: 2,
          border: 1,
          borderColor: 'primary.main',
          borderRadius: 1,
          boxShadow: 3,
          color: 'text.primary',
          minWidth: 250,
          maxHeight: 300,
          overflowY: 'auto'
        }}>
          <Typography variant="subtitle2" fontWeight="bold" color="primary.main" sx={{ mb: 1 }}>
            {data.category} Stores: {data.count}
          </Typography>
          {stores.length > 0 && (
            <Box sx={{ mt: 1 }}>
              {stores.map(shop => (
                <Typography key={shop.store_id} variant="body2" sx={{ mb: 0.5, fontSize: '0.875rem' }}>
                  {shop.store_no} - {shop.concept}
                </Typography>
              ))}
            </Box>
          )}
        </Box>
      );
    }
    return null;
  };

  const ConceptTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <Box sx={{
          bgcolor: 'background.paper',
          p: 2,
          border: 1,
          borderColor: 'primary.main',
          borderRadius: 1,
          boxShadow: 3,
          color: 'text.primary',
          minWidth: 250
        }}>
          <Typography variant="subtitle2" fontWeight="bold" color="primary.main" gutterBottom>
            <strong>Concept:</strong> {label}
          </Typography>
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            <strong>Revenue:</strong> ₹{formatNumber(Math.abs(payload[0].value))}
          </Typography>
          {conceptStores[label] && (
            <Box sx={{ mt: 1 }}>
              <Typography variant="body2" fontWeight="bold">Stores:</Typography>
              <Box sx={{ mt: 0.5, pl: 2 }}>
                {conceptStores[label].map(store => (
                  <Typography key={store} variant="body2" sx={{ fontSize: '0.875rem' }}>
                    {store}
                  </Typography>
                ))}
              </Box>
            </Box>
          )}
        </Box>
      );
    }
    return null;
  };

  // Radar-specific state for hover
  const [hoveredStore, setHoveredStore] = useState(null);

  // Custom legend for radar chart - FIXED: Use colors.text.primary
  const renderCustomLegend = (props) => {
    const { payload } = props;
    return (
      <ul style={{ 
        display: 'flex', 
        flexWrap: 'wrap', 
        listStyle: 'none', 
        padding: 0, 
        margin: 0,
        fontSize: '14px',
        fontWeight: 'bold'
      }}>
        {payload.map((entry, index) => {
          const storeNo = entry.value;
          const baseColor = radarColors[index % radarColors.length];
          const displayColor = hoveredStore === storeNo ? lightenColor(baseColor, 30) : baseColor;
          return (
            <li 
              key={`item-${index}`} 
              style={{ 
                display: 'inline-block', 
                margin: '0 10px 10px 0',
                cursor: 'pointer'
              }}
              onMouseEnter={() => setHoveredStore(storeNo)}
              onMouseLeave={() => setHoveredStore(null)}
            >
              <span 
                style={{
                  backgroundColor: displayColor,
                  display: 'inline-block',
                  width: 12,
                  height: 12,
                  marginRight: 5,
                  borderRadius: '50%'
                }}
              />
              <span style={{ color: colors.text.primary }}>{entry.value}</span>
            </li>
          );
        })}
      </ul>
    );
  };

  const isLoading = loadingStates[activeTab];

  if (isLoading && shopPerformance.length === 0 && activeTab === 0) {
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
          Loading shop analysis...
        </Typography>
      </Box>
    );
  }

  const handleTabChange = (event, newValue) => {
    setActiveTab(newValue);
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
        border: `1px solid ${theme?.palette?.divider}`
      }}>
        <CardContent sx={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center',
          p: 2
        }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <StoreIcon color="primary" fontSize="small" />
            <Typography variant="h6" fontWeight={600} color="primary">
              Shop/Branch Analysis
            </Typography>
          </Box>

        </CardContent>
      </Card>

      {error && (
        <Alert severity="error" sx={{ borderRadius: 2, mb: 2 }}>
          {error}
        </Alert>
      )}

      {/* Sub-tabs */}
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
        variant="fullWidth"
      >
        <Tab 
          label={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <BarChartIcon fontSize="small" />
              Outlet Performance
            </Box>
          } 
          value={0}
          sx={{ textTransform: 'none', fontWeight: 500 }}
        />
        <Tab 
          label={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <StarIcon fontSize="small" />
              High/Low Performers
            </Box>
          } 
          value={1}
          sx={{ textTransform: 'none', fontWeight: 500 }}
        />
        <Tab 
          label={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <StoreIcon fontSize="small" />
              Outlet Preferences
            </Box>
          } 
          value={2}
          sx={{ textTransform: 'none', fontWeight: 500 }}
        />
        <Tab 
          label={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <AssessmentIcon fontSize="small" />
              Branch Insights
            </Box>
          } 
          value={3}
          sx={{ textTransform: 'none', fontWeight: 500 }}
        />
      </Tabs>

      {/* ==================== TAB 0: Outlet Performance ==================== */}
      {activeTab === 0 && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {/* Total Revenue Chart */}
          <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
            <CardContent sx={{ p: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <TrendingUpIcon color="primary" />
                  <Typography variant="h6" fontWeight={600} color="primary">
                    Total Revenue by Outlet
                  </Typography>
                </Box>
              </Box>
              <ResponsiveContainer width="100%" height={450} key={JSON.stringify(shopPerformance)}>
                <BarChart data={shopPerformance} margin={{ top: 5, right: 30, left: 60, bottom: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={colors.divider} />
                  <XAxis 
                    dataKey="store_no" 
                    tick={{ fontSize: 11, fill: colors.text.secondary, fontWeight: 'bold' }}
                    angle={-45}
                    textAnchor="end"
                    height={100}
                    label={{
                      value: 'Outlet Name',
                      position: 'bottom',
                      offset: 25,
                      style: { fontWeight: 'bold', fill: colors.text.primary, fontSize: '14px' }
                    }}
                  />
                  <YAxis 
                    tick={{ fontSize: 12, fill: colors.text.secondary, fontWeight: 'bold' }}
                    tickFormatter={(value) => `₹${formatNumber(value)}`}
                    label={{
                      value: 'Revenue (₹)',
                      angle: -90,
                      position: 'insideLeft',
                      style: { fontWeight: 'bold', fill: colors.text.primary, fontSize: '14px' },
                      offset: -10
                    }}
                  />
                  <RechartsTooltip content={<CustomTooltip />} />
                  <Bar isAnimationActive={false} dataKey="total_revenue" fill={colors.primary} radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Daily Average Chart */}
          <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
            <CardContent sx={{ p: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <TrendingUpIcon color="primary" />
                  <Typography variant="h6" fontWeight={600} color="primary">
                    Daily Average Revenue by Outlet
                  </Typography>
                </Box>
              </Box>
              <ResponsiveContainer width="100%" height={450} key={JSON.stringify(sortedDailyData)}>
                <BarChart data={sortedDailyData} margin={{ top: 5, right: 30, left: 60, bottom: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={colors.divider} />
                  <XAxis 
                    dataKey="store_no" 
                    tick={{ fontSize: 11, fill: colors.text.secondary, fontWeight: 'bold' }}
                    angle={-45}
                    textAnchor="end"
                    height={100}
                    label={{
                      value: 'Outlet Name',
                      position: 'bottom',
                      offset: 25,
                      style: { fontWeight: 'bold', fill: colors.text.primary, fontSize: '14px' }
                    }}
                  />
                  <YAxis 
                    tick={{ fontSize: 12, fill: colors.text.secondary, fontWeight: 'bold' }}
                    tickFormatter={(value) => `₹${formatNumber(value)}`}
                    label={{
                      value: 'Revenue (₹)',
                      angle: -90,
                      position: 'insideLeft',
                      style: { fontWeight: 'bold', fill: colors.text.primary, fontSize: '14px' },
                      offset: -10
                    }}
                  />
                  <RechartsTooltip content={<CustomTooltip />} />
                  <Bar isAnimationActive={false} dataKey="daily_average" fill={colors.warning} radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Detailed Outlet Performance Table */}
          <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
            <CardContent sx={{ p: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <BarChartIcon color="primary" />
                  <Typography variant="h6" fontWeight={600} color="primary">
                    Detailed Outlet Performance
                  </Typography>
                </Box>
              </Box>
              <TableContainer component={Paper} sx={{ maxHeight: 400 }}>
                <Table stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell><strong>Rank</strong></TableCell>
                      <TableCell><strong>Store</strong></TableCell>
                      <TableCell><strong>Concept</strong></TableCell>
                      <TableCell align="right"><strong>Total Revenue</strong></TableCell>
                      <TableCell align="right"><strong>Transactions</strong></TableCell>
                      <TableCell align="right"><strong>Daily Avg</strong></TableCell>
                      <TableCell align="right"><strong>Avg Transaction</strong></TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {shopPerformance?.map((shop, index) => (
                      <TableRow key={shop.store_id} hover>
                        <TableCell>
                          <Chip label={index + 1} size="small" color={index < 3 ? "primary" : "default"}
                            sx={{ width: 32, height: 32, '& .MuiChip-label': { fontSize: '0.875rem' } }} />
                        </TableCell>
                        <TableCell>{shop.store_no}</TableCell>
                        <TableCell>{shop.concept}</TableCell>
                        <TableCell align="right">₹{formatNumber(Math.abs(shop.total_revenue))}</TableCell>
                        <TableCell align="right">{formatNumber(shop.transactions)}</TableCell>
                        <TableCell align="right">₹{formatNumber(Math.abs(shop.daily_average))}</TableCell>
                        <TableCell align="right">₹{formatNumber(Math.abs(shop.revenue_per_transaction))}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>

          {/* Export Button */}
          <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
                <DownloadIcon sx={{ mr: 1, verticalAlign: 'middle', fontSize: '1.5rem' }} />
                Export Data
              </Typography>
              <Divider sx={{ mb: 2 }} />
              <Button
                variant="contained"
                startIcon={<DownloadIcon />}
                onClick={handleExportAllPerformance}
                color="primary"
                fullWidth
                disabled={isLoading}
                size="large"
              >
                {isLoading ? (
                  <>
                    <CircularProgress size={20} sx={{ mr: 1 }} />
                    Downloading...
                  </>
                ) : (
                  'Export All Outlets Transaction Data'
                )}
              </Button>
              <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                Export all outlet transaction data as CSV file
              </Typography>
            </CardContent>
          </Card>
        </Box>
      )}

      {/* ==================== TAB 1: High/Low Performers ==================== */}
      {activeTab === 1 && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
                <CardContent sx={{ p: 3 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <StarIcon color="success" />
                      <Typography variant="h6" fontWeight={600} color="success.main">
                        High Performing Outlets
                      </Typography>
                    </Box>
                  </Box>
                  <TableContainer component={Paper} sx={{ maxHeight: 400 }}>
                    <Table stickyHeader>
                      <TableHead>
                        <TableRow>
                          <TableCell><strong>Store</strong></TableCell>
                          <TableCell align="right"><strong>Revenue</strong></TableCell>
                          <TableCell align="right"><strong>Transactions</strong></TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {performers.high_performers?.length > 0 ? (
                          performers.high_performers.map(shop => (
                            <TableRow key={shop.store_id} hover>
                              <TableCell>{shop.store_no}</TableCell>
                              <TableCell align="right">₹{formatNumber(Math.abs(shop.total_revenue))}</TableCell>
                              <TableCell align="right">{formatNumber(shop.transactions)}</TableCell>
                            </TableRow>
                          ))
                        ) : (
                          <TableRow>
                            <TableCell colSpan={3} align="center" sx={{ py: 4 }}>
                              <Typography variant="body2" color="text.secondary">No high performers data available.</Typography>
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>
                  {performers.best_store && (
                    <Alert severity="success" sx={{ mt: 2, borderRadius: 2 }}>
                      Best Outlet: <strong>{performers.best_store.store_no}</strong> with ₹{formatNumber(Math.abs(performers.best_store.revenue))}
                    </Alert>
                  )}
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} sm={6}>
              <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
                <CardContent sx={{ p: 3 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <WarningIcon color="error" />
                      <Typography variant="h6" fontWeight={600} color="error.main">
                        Outlets Needing Attention
                      </Typography>
                    </Box>
                  </Box>
                  <TableContainer component={Paper} sx={{ maxHeight: 400 }}>
                    <Table stickyHeader>
                      <TableHead>
                        <TableRow>
                          <TableCell><strong>Store</strong></TableCell>
                          <TableCell align="right"><strong>Revenue</strong></TableCell>
                          <TableCell align="right"><strong>Transactions</strong></TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {performers.low_performers?.length > 0 ? (
                          performers.low_performers.map(shop => (
                            <TableRow key={shop.store_id} hover>
                              <TableCell>{shop.store_no}</TableCell>
                              <TableCell align="right">₹{formatNumber(Math.abs(shop.total_revenue))}</TableCell>
                              <TableCell align="right">{formatNumber(shop.transactions)}</TableCell>
                            </TableRow>
                          ))
                        ) : (
                          <TableRow>
                            <TableCell colSpan={3} align="center" sx={{ py: 4 }}>
                              <Typography variant="body2" color="text.secondary">No low performers data available.</Typography>
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>
                  {performers.needs_attention && (
                    <Alert severity="error" sx={{ mt: 2, borderRadius: 2 }}>
                      Needs Focus: <strong>{performers.needs_attention.store_no}</strong> with ₹{formatNumber(Math.abs(performers.needs_attention.revenue))}
                    </Alert>
                  )}
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          {/* Performance Distribution Pie Chart */}
          <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
            <CardContent sx={{ p: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <PieChartIcon color="primary" />
                  <Typography variant="h6" fontWeight={600} color="primary">
                    Store Performance Distribution
                  </Typography>
                </Box>
              </Box>
              <ResponsiveContainer width="100%" height={400} key={JSON.stringify(performanceSummary)}>
                <RechartsPieChart>
                  <Pie
                    isAnimationActive={false}
                    data={performanceSummary}
                    dataKey="count"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    outerRadius={150}
                    fill={colors.primary}
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  >
                    {performanceSummary.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[entry.category]} />
                    ))}
                  </Pie>
                  <RechartsTooltip content={<PerformanceTooltip />} />
                  <Legend />
                </RechartsPieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </Box>
      )}

      {/* ==================== TAB 2: Outlet Preferences ==================== */}
      {activeTab === 2 && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {/* Top Product by Outlet Table */}
          <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
            <CardContent sx={{ p: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <StoreIcon color="primary" />
                  <Typography variant="h6" fontWeight={600} color="primary">
                    Top Product by Outlet
                  </Typography>
                </Box>
              </Box>
              <TableContainer component={Paper} sx={{ maxHeight: 400 }}>
                <Table stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell><strong>Store</strong></TableCell>
                      <TableCell><strong>Top Product</strong></TableCell>
                      <TableCell align="right"><strong>Revenue</strong></TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {preferences.top_product_by_store?.map(item => (
                      <TableRow key={item.Store_No} hover>
                        <TableCell>{item.Store_Name}</TableCell>
                        <TableCell>{item.Top_Product}</TableCell>
                        <TableCell align="right">₹{formatNumber(Math.abs(item.Top_Product_Revenue))}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>

          {/* Product Variety by Outlet Chart */}
          <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
            <CardContent sx={{ p: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <BarChartIcon color="primary" />
                  <Typography variant="h6" fontWeight={600} color="primary">
                    Product Variety by Outlet
                  </Typography>
                </Box>
              </Box>
              <ResponsiveContainer width="100%" height={450} key={JSON.stringify(preferences.product_variety_by_store)}>
                <BarChart data={preferences.product_variety_by_store} margin={{ top: 5, right: 30, left: 60, bottom: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={colors.divider} />
                  <XAxis 
                    dataKey="Outlets" 
                    tick={{ fontSize: 11, fill: colors.text.secondary, fontWeight: 'bold' }}
                    angle={-45}
                    textAnchor="end"
                    height={100}
                    tickFormatter={shortenOutletName}
                    label={{
                      value: 'Outlet Name',
                      position: 'bottom',
                      offset: 25,
                      style: { fontWeight: 'bold', fill: colors.text.primary, fontSize: '14px' }
                    }}
                  />
                  <YAxis 
                    tick={{ fontSize: 12, fill: colors.text.secondary, fontWeight: 'bold' }}
                    label={{
                      value: 'Product Variety',
                      angle: -90,
                      position: 'insideLeft',
                      style: { fontWeight: 'bold', fill: colors.text.primary, fontSize: '14px' },
                      offset: -10
                    }}
                  />
                  <RechartsTooltip content={<CustomTooltip />} />
                  <Bar isAnimationActive={false} dataKey="Product_Variety" fill={colors.info} radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Product Specialization Chart */}
          <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
            <CardContent sx={{ p: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <BarChartIcon color="primary" />
                  <Typography variant="h6" fontWeight={600} color="primary">
                    Product Specialization Across Outlets
                  </Typography>
                </Box>
              </Box>
              <ResponsiveContainer width="100%" height={450} key={JSON.stringify(preferences.stores_specialized_by_category)}>
                <BarChart data={preferences.stores_specialized_by_category} margin={{ top: 5, right: 30, left: 60, bottom: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={colors.divider} />
                  <XAxis 
                    dataKey="Product_Name" 
                    tick={{ fontSize: 11, fill: colors.text.secondary, fontWeight: 'bold' }}
                    angle={-45}
                    textAnchor="end"
                    height={100}
                    tickFormatter={shortenCategory}
                    label={{
                      value: 'Product Name',
                      position: 'bottom',
                      offset: 25,
                      style: { fontWeight: 'bold', fill: colors.text.primary, fontSize: '14px' }
                    }}
                  />
                  <YAxis 
                    tick={{ fontSize: 12, fill: colors.text.secondary, fontWeight: 'bold' }}
                    label={{
                      value: 'Number of Stores',
                      angle: -90,
                      position: 'insideLeft',
                      style: { fontWeight: 'bold', fill: colors.text.primary, fontSize: '14px' },
                      offset: -10
                    }}
                  />
                  <RechartsTooltip content={<CustomTooltip />} />
                  <Bar isAnimationActive={false} dataKey="Stores_Specialized" fill={colors.secondary} radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Export Button */}
          <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
                <DownloadIcon sx={{ mr: 1, verticalAlign: 'middle', fontSize: '1.5rem' }} />
                Export Data
              </Typography>
              <Divider sx={{ mb: 2 }} />
              <Button
                variant="contained"
                startIcon={<DownloadIcon />}
                onClick={exportConceptData}
                color="primary"
                fullWidth
                disabled={isLoading}
                size="large"
              >
                {isLoading ? (
                  <>
                    <CircularProgress size={20} sx={{ mr: 1 }} />
                    Downloading...
                  </>
                ) : (
                  'Export Concept Outlets'
                )}
              </Button>
              <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                Export concept outlets data as CSV file
              </Typography>
            </CardContent>
          </Card>
        </Box>
      )}

      {/* ==================== TAB 3: Branch Insights ==================== */}
      {activeTab === 3 && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {/* Key Performance Indicators */}
          <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
            <CardContent sx={{ p: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <AnalyticsIcon color="primary" />
                  <Typography variant="h6" fontWeight={600} color="primary">
                    Key Performance Indicators
                  </Typography>
                </Box>
              </Box>
              <Box sx={{ 
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' },
                gap: 2,
                p: 2,
                bgcolor: 'background.paper',
                borderRadius: 1,
                border: 1,
                borderColor: 'divider'
              }}>
                <Box>
                  <Typography variant="caption" color="text.secondary" fontWeight={500}>
                    HIGHEST SINGLE TRANSACTION
                  </Typography>
                  <Typography variant="h5" fontWeight="bold" color="primary.main">
                    {insights.key_insights?.kpi_highest_revenue?.store_name || 'N/A'} ({insights.key_insights?.kpi_highest_revenue?.concept || ''})
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    ₹{formatNumber(Math.abs(insights.key_insights?.kpi_highest_revenue?.maximum_transaction_amount || 0))}
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" fontWeight={500}>
                    MOST PRODUCT VARIETY
                  </Typography>
                  <Typography variant="h5" fontWeight="bold" color="info.main">
                    {insights.key_insights?.kpi_most_variety?.store_name || 'N/A'} ({insights.key_insights?.kpi_most_variety?.concept || ''})
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {insights.key_insights?.kpi_most_variety?.product_variety_count || 0} products
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" fontWeight={500}>
                    BEST SINGLE DAY REVENUE
                  </Typography>
                  <Typography variant="h5" fontWeight="bold" color="success.main">
                    {insights.key_insights?.kpi_best_daily?.store_name || 'N/A'} ({insights.key_insights?.kpi_best_daily?.concept || ''})
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    ₹{formatNumber(Math.abs(insights.key_insights?.kpi_best_daily?.daily_revenue || 0))}
                  </Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>

          {/* Performance by Concept */}
          {conceptAnalysis.length > 0 && (
            <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
              <CardContent sx={{ p: 3 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <BarChartIcon color="primary" />
                    <Typography variant="h6" fontWeight={600} color="primary">
                      Performance by Concept
                    </Typography>
                  </Box>
                </Box>
                <ResponsiveContainer width="100%" height={450} key={JSON.stringify(conceptAnalysis)}>
                  <BarChart data={conceptAnalysis} margin={{ top: 5, right: 30, left: 60, bottom: 40 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={colors.divider} />
                    <XAxis 
                      dataKey="Concept" 
                      tick={{ fontSize: 11, fill: colors.text.secondary, fontWeight: 'bold' }}
                      angle={-45}
                      textAnchor="end"
                      height={100}
                      label={{
                        value: 'Concept Type',
                        position: 'bottom',
                        offset: 25,
                        style: { fontWeight: 'bold', fill: colors.text.primary, fontSize: '14px' }
                      }}
                    />
                    <YAxis 
                      tick={{ fontSize: 12, fill: colors.text.secondary, fontWeight: 'bold' }}
                      tickFormatter={(value) => `₹${formatNumber(value)}`}
                      label={{
                        value: 'Revenue (₹)',
                        angle: -90,
                        position: 'insideLeft',
                        style: { fontWeight: 'bold', fill: colors.text.primary, fontSize: '14px' },
                        offset: -10
                      }}
                    />
                    <RechartsTooltip content={<ConceptTooltip />} />
                    <Bar isAnimationActive={false} dataKey="total_revenue" fill={colors.info} radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
                <Divider sx={{ my: 2 }} />
                <TableContainer component={Paper} sx={{ maxHeight: 300 }}>
                  <Table stickyHeader>
                    <TableHead>
                      <TableRow>
                        <TableCell><strong>Concept</strong></TableCell>
                        <TableCell><strong>Stores</strong></TableCell>
                        <TableCell align="right"><strong>Total Revenue</strong></TableCell>
                        <TableCell align="right"><strong>Avg per Store</strong></TableCell>
                        <TableCell align="right"><strong>Share %</strong></TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {conceptAnalysis.map(concept => (
                        <TableRow key={concept.Concept} hover>
                          <TableCell><strong>{concept.Concept}</strong></TableCell>
                          <TableCell title={conceptStores[concept.Concept]?.join('\n') || ''}>
                            {concept.store_count} stores: {conceptStores[concept.Concept]?.slice(0,3).join(', ')}
                            {conceptStores[concept.Concept]?.length > 3 && ` +${conceptStores[concept.Concept].length - 3} more`}
                          </TableCell>
                          <TableCell align="right">₹{formatNumber(Math.abs(concept.total_revenue))}</TableCell>
                          <TableCell align="right">₹{formatNumber(Math.abs(concept.avg_revenue_per_store))}</TableCell>
                          <TableCell align="right">
                            <Chip label={`${concept.revenue_share?.toFixed(1)}%`} size="small" color="primary" />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </CardContent>
            </Card>
          )}

          {/* Outlet Performance Comparison Radar */}
          <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
            <CardContent sx={{ p: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <AnalyticsIcon color="primary" />
                  <Typography variant="h6" fontWeight={600} color="primary">
                    Outlet Performance Comparison
                  </Typography>
                </Box>
              </Box>
              <Box sx={{ mb: 2 }}>
                <FormControl fullWidth size="small" sx={{ mb: 2, minWidth: 200 }}>
                  <InputLabel>Select Outlet</InputLabel>
                  <Select value={selectedStore} onChange={(e) => setSelectedStore(e.target.value)} label="Select Outlet">
                    <MenuItem value="All Outlets">All Outlets (Top 5)</MenuItem>
                    {insights.store_metrics?.map(shop => (
                      <MenuItem key={shop.store_id} value={shop.store_no}>{shop.store_no}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <Button variant="outlined" onClick={() => setSelectedStore('All Outlets')} sx={{ borderRadius: 1 }}>
                  Reset to Top 5 Outlets
                </Button>
              </Box>
              
              {selectedRadarStores && selectedRadarStores.length > 0 ? (
                <Box sx={{ 
                  filter: 'drop-shadow(0px 4px 12px rgba(33, 150, 243, 0.3))',
                  borderRadius: 2,
                  p: 2
                }}>
                  <ResponsiveContainer width="100%" height={450}>
                    <RadarChart data={radarData}>
                      <PolarGrid 
                        stroke={isDark ? '#90caf9' : '#1976d2'} 
                        strokeWidth={2}
                        strokeOpacity={0.5}
                      />
                      <PolarAngleAxis 
                        dataKey="metric" 
                        tick={{ 
                          fontWeight: 'bold', 
                          fill: colors.text.primary, 
                          fontSize: 14 
                        }} 
                      />
                      <PolarRadiusAxis 
                        angle={90} 
                        domain={[0, 100]} 
                        tick={{ 
                          fontWeight: 'bold', 
                          fill: colors.text.primary, 
                          fontSize: 12 
                        }}
                        stroke={isDark ? '#90caf9' : '#1976d2'}
                        strokeWidth={2}
                      />
                      {selectedRadarStores?.map((store, index) => {
                        const baseColor = radarColors[index % radarColors.length];
                        const isHovered = hoveredStore === store.store_no;
                        const highlightColor = lightenColor(baseColor, 30);
                        const strokeColor = isHovered ? highlightColor : baseColor;
                        const fillOpacity = isHovered ? 0.8 : 0.3;
                        const strokeWidth = isHovered ? 3 : 2;
                        return (
                          <Radar 
                            key={store.store_id} 
                            name={store.store_no} 
                            dataKey={store.store_no}
                            stroke={strokeColor} 
                            fill={strokeColor} 
                            fillOpacity={fillOpacity}
                            strokeWidth={strokeWidth}
                            isAnimationActive={false}
                          />
                        );
                      })}
                      <Legend 
                        content={renderCustomLegend}
                      />
                      <RechartsTooltip 
                        content={<CustomTooltip />}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </Box>
              ) : (
                <Alert severity="info" sx={{ mt: 2, borderRadius: 2 }}>
                  No data available for radar comparison. Please check your filters or selected outlet.
                </Alert>
              )}
            </CardContent>
          </Card>

          {/* All Outlet Metrics Table */}
          <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
            <CardContent sx={{ p: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <BarChartIcon color="primary" />
                  <Typography variant="h6" fontWeight={600} color="primary">
                    All Outlet Metrics
                  </Typography>
                </Box>
              </Box>
              <TableContainer component={Paper} sx={{ maxHeight: 400 }}>
                <Table stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell><strong>Store</strong></TableCell>
                      <TableCell><strong>Concept</strong></TableCell>
                      <TableCell align="right"><strong>Total Revenue</strong></TableCell>
                      <TableCell align="right"><strong>Transactions</strong></TableCell>
                      <TableCell align="right"><strong>Active Hours</strong></TableCell>
                      <TableCell align="right"><strong>Product Variety</strong></TableCell>
                      <TableCell align="right"><strong>Daily Avg</strong></TableCell>
                      <TableCell align="right"><strong>Per Transaction</strong></TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {insights.store_metrics?.map(shop => (
                      <TableRow key={shop.store_id} hover>
                        <TableCell><strong>{shop.store_no}</strong></TableCell>
                        <TableCell>{shop.concept}</TableCell>
                        <TableCell align="right">₹{formatNumber(Math.abs(shop.total_revenue))}</TableCell>
                        <TableCell align="right">{formatNumber(shop.transactions)}</TableCell>
                        <TableCell align="right">{formatNumber(shop.active_hours)}</TableCell>
                        <TableCell align="right">{formatNumber(shop.product_variety)}</TableCell>
                        <TableCell align="right">₹{formatNumber(Math.abs(shop.revenue_per_day))}</TableCell>
                        <TableCell align="right">₹{formatNumber(Math.abs(shop.revenue_per_transaction))}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>

          {/* Export Button */}
          <Card sx={{ borderRadius: 2, boxShadow: isDark ? 3 : 1 }}>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
                <DownloadIcon sx={{ mr: 1, verticalAlign: 'middle', fontSize: '1.5rem' }} />
                Export Data
              </Typography>
              <Divider sx={{ mb: 2 }} />
              <Button
                variant="contained"
                startIcon={<DownloadIcon />}
                onClick={exportShopLevelData}
                color="primary"
                fullWidth
                disabled={isLoading}
                size="large"
              >
                {isLoading ? (
                  <>
                    <CircularProgress size={20} sx={{ mr: 1 }} />
                    Downloading...
                  </>
                ) : (
                  'Export Shop Level Analysis Data'
                )}
              </Button>
              <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                Export detailed shop-level transaction analysis as CSV file
              </Typography>
            </CardContent>
          </Card>
        </Box>
      )}

      {!shopPerformance.length && !isLoading && (
        <Alert severity="info" sx={{ borderRadius: 2 }}>
          No shop data available. Please adjust your filters.
        </Alert>
      )}
    </Box>
  );
};

export default ShopAnalysis;