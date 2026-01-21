import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  Container,
  Typography,
  Box,
  Paper,
  Grid,
  CircularProgress,
  Alert,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  OutlinedInput,
  TextField,
  Card,
  CardContent,
  Tabs,
  Tab,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  IconButton,
  Fab,
  Slider,
  Checkbox,
  FormControlLabel,
  Switch,
  ThemeProvider,
  createTheme,
  CssBaseline,
  Autocomplete,
  Tooltip,
  Divider
} from '@mui/material';
import {
  FilterList,
  Business,
  Category,
  Clear,
  Store as StoreIcon,
  Timeline,
  ExpandMore,
  BarChart,
  CalendarToday,
  ChevronLeft,
  Menu,
  TrendingUp,
  TrendingDown,
  AutoAwesome,
  Settings,
  Inventory,
  Brightness4,
  Brightness7,
  PowerSettingsNew,
  Speed,
  ElectricBolt,
  WaterDrop,
  AccessTime,
  Assessment,
  FiberManualRecord,
  ShowChart,
  Layers,
  Info as InfoIcon,
  ErrorOutline
} from '@mui/icons-material';
import { motion, AnimatePresence } from 'framer-motion';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';

import AnalysisDashboard from './pages/AnalysisDashboard';
import ForecastingDashboard from './pages/ForecastingDashboard';
import { LoginDialog, ProtectedRoute, AUTH_URL } from './LoginSystem';

const API_URL = 'http://localhost:5000/api';
const FORECAST_API_URL = 'http://localhost:5000/api/forecasting';

function CascadingFilters({ onFilterChange }) {
  // Filter state - All items selected by default (empty array = all)
  const [selectedConcepts, setSelectedConcepts] = useState([]);
  const [selectedShops, setSelectedShops] = useState([]);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showInfo, setShowInfo] = useState(true);

  // All available options from database
  const [allOptions, setAllOptions] = useState({
    concepts: [],
    shops: [],
    categories: [],
    products: [],
    dateRange: { min: '', max: '' }
  });

  // Filtered options based on selections
  const [availableShops, setAvailableShops] = useState([]);
  const [availableCategories, setAvailableCategories] = useState([]);
  const [availableProducts, setAvailableProducts] = useState([]);

  // Loading and error states
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isFiltering, setIsFiltering] = useState(false);

  // Fetch initial filter options
  useEffect(() => {
    fetchInitialOptions();
  }, []);

  const fetchInitialOptions = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch('http://localhost:5000/api/analysis/filters');
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      
      const options = {
        concepts: data.concepts || [],
        shops: data.shops || [],
        categories: data.categories || [],
        products: data.all_products || [],
        dateRange: data.date_range || { min: '', max: '' }
      };
      
      setAllOptions(options);
      setAvailableShops(options.shops);
      setAvailableCategories(options.categories);
      setAvailableProducts(options.products);
      
      // Start with all selected (empty arrays = all)
      setStartDate(options.dateRange.min || '');
      setEndDate(options.dateRange.max || '');
      
      setLoading(false);
    } catch (err) {
      console.error('Error fetching filter options:', err);
      setError('Failed to load filter options');
      setLoading(false);
    }
  };

  // Filter available shops based on selected concepts
  useEffect(() => {
    if (selectedConcepts.length === 0) {
      setAvailableShops(allOptions.shops);
    } else {
      fetchFilteredShops();
    }
  }, [selectedConcepts, allOptions.shops]);

  // Filter available categories based on selected concepts and shops
  useEffect(() => {
    if (selectedConcepts.length === 0 && selectedShops.length === 0) {
      setAvailableCategories(allOptions.categories);
    } else {
      fetchFilteredCategories();
    }
  }, [selectedConcepts, selectedShops, allOptions.categories]);

  // Filter available products based on all selections
  useEffect(() => {
    if (selectedConcepts.length === 0 && selectedShops.length === 0 && selectedCategories.length === 0) {
      setAvailableProducts(allOptions.products);
    } else {
      fetchFilteredProducts();
    }
  }, [selectedConcepts, selectedShops, selectedCategories, allOptions.products]);

  const fetchFilteredShops = async () => {
    try {
      setIsFiltering(true);
      const params = new URLSearchParams();
      selectedConcepts.forEach(c => params.append('concepts', c));
      
      const response = await fetch(`http://localhost:5000/api/analysis/data?${params.toString()}&page=1&page_size=100000`);
      const data = await response.json();
      
      const shops = [...new Set(data.data.map(item => item.Store_No))].filter(Boolean).sort();
      setAvailableShops(shops);
      setSelectedShops(prev => prev.filter(shop => shops.includes(shop)));
      setIsFiltering(false);
    } catch (err) {
      console.error('Error fetching filtered shops:', err);
      setAvailableShops(allOptions.shops);
      setIsFiltering(false);
    }
  };

  const fetchFilteredCategories = async () => {
    try {
      setIsFiltering(true);
      const params = new URLSearchParams();
      selectedConcepts.forEach(c => params.append('concepts', c));
      selectedShops.forEach(s => params.append('shops', s));
      
      const response = await fetch(`http://localhost:5000/api/analysis/data?${params.toString()}&page=1&page_size=100000`);
      const data = await response.json();
      
      const categories = [...new Set(data.data.map(item => item.Item_Category_Code))].filter(Boolean).sort();
      setAvailableCategories(categories);
      setSelectedCategories(prev => prev.filter(cat => categories.includes(cat)));
      setIsFiltering(false);
    } catch (err) {
      console.error('Error fetching filtered categories:', err);
      setAvailableCategories(allOptions.categories);
      setIsFiltering(false);
    }
  };

  const fetchFilteredProducts = async () => {
    try {
      setIsFiltering(true);
      const params = new URLSearchParams();
      selectedConcepts.forEach(c => params.append('concepts', c));
      selectedShops.forEach(s => params.append('shops', s));
      selectedCategories.forEach(cat => params.append('categories', cat));
      
      const response = await fetch(`http://localhost:5000/api/analysis/data?${params.toString()}&page=1&page_size=100000`);
      const data = await response.json();
      
      const products = [...new Set(data.data.map(item => item.Product_Group_Code))].filter(Boolean).sort();
      setAvailableProducts(products);
      setSelectedProducts(prev => prev.filter(prod => products.includes(prod)));
      setIsFiltering(false);
    } catch (err) {
      console.error('Error fetching filtered products:', err);
      setAvailableProducts(allOptions.products);
      setIsFiltering(false);
    }
  };

  // Notify parent component of filter changes
  useEffect(() => {
    if (onFilterChange && !loading) {
      const filterState = {
        concepts: selectedConcepts,
        shops: selectedShops,
        categories: selectedCategories,
        products: selectedProducts,
        start_date: startDate,
        end_date: endDate
      };
      
      console.log('Filter state changed:', filterState);
      onFilterChange(filterState);
    }
  }, [selectedConcepts, selectedShops, selectedCategories, selectedProducts, startDate, endDate, loading, onFilterChange]);

  const clearAllFilters = () => {
    setSelectedConcepts([]);
    setSelectedShops([]);
    setSelectedCategories([]);
    setSelectedProducts([]);
    setStartDate(allOptions.dateRange.min);
    setEndDate(allOptions.dateRange.max);
    
    setAvailableShops(allOptions.shops);
    setAvailableCategories(allOptions.categories);
    setAvailableProducts(allOptions.products);
  };

  const selectAll = (options, setSelected) => {
    setSelected([...options]);
  };

  const deselectAll = (setSelected) => {
    setSelected([]);
  };

  const activeFilterCount = 
    selectedConcepts.length + 
    selectedShops.length + 
    selectedCategories.length + 
    selectedProducts.length +
    (startDate !== allOptions.dateRange.min ? 1 : 0) + 
    (endDate !== allOptions.dateRange.max ? 1 : 0);

  // Animation variants
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.08
      }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, x: -20 },
    visible: { 
      opacity: 1, 
      x: 0,
      transition: {
        duration: 0.3,
        ease: "easeOut"
      }
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', py: 8 }}>
        <Box sx={{ textAlign: 'center' }}>
          <CircularProgress size={32} />
          <Typography variant="body2" sx={{ mt: 2, color: 'text.secondary' }}>
            Loading filters...
          </Typography>
        </Box>
      </Box>
    );
  }

  if (error) {
    return (
      <Alert 
        severity="error" 
        sx={{ m: 2, borderRadius: 2 }}
        action={
          <Button color="inherit" size="small" onClick={fetchInitialOptions}>
            Retry
          </Button>
        }
      >
        {error}
      </Alert>
    );
  }

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      {/* Info Alert */}
      {showInfo && (
        <motion.div variants={itemVariants}>
          <Alert 
            severity="info" 
            icon={<InfoIcon fontSize="small" />}
            onClose={() => setShowInfo(false)}
            sx={{ mb: 2, fontSize: '0.875rem', borderRadius: 2 }}
          >
            <strong>Cascading filters:</strong> Each filter updates based on your selections above. Empty = All selected.
          </Alert>
        </motion.div>
      )}

      {/* Filtering Indicator */}
      {isFiltering && (
        <motion.div variants={itemVariants}>
          <Box sx={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: 1, 
            mb: 2, 
            p: 1.5,
            bgcolor: 'action.hover',
            borderRadius: 2
          }}>
            <CircularProgress size={16} />
            <Typography variant="caption" color="primary">
              Updating available options...
            </Typography>
          </Box>
        </motion.div>
      )}

      {/* Concept Filter */}
      <motion.div variants={itemVariants}>
        <Box sx={{ mb: 3 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
            <Business sx={{ mr: 1, fontSize: 18, color: 'primary.main' }} />
            <Typography variant="body2" fontWeight={500}>
              Concepts
            </Typography>
          </Box>
          <Autocomplete
            multiple
            size="small"
            options={allOptions.concepts}
            value={selectedConcepts}
            onChange={(e, newValue) => setSelectedConcepts(newValue)}
            renderInput={(params) => (
              <TextField
                {...params}
                placeholder={selectedConcepts.length === 0 ? "All concepts selected" : "Select concepts"}
                size="small"
              />
            )}
            renderTags={(value, getTagProps) =>
              value.map((option, index) => (
                <Chip
                  label={option}
                  size="small"
                  {...getTagProps({ index })}
                />
              ))
            }
            ChipProps={{ size: 'small' }}
          />
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 0.5 }}>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {allOptions.concepts.length} available • {selectedConcepts.length === 0 ? 'All selected' : `${selectedConcepts.length} selected`}
            </Typography>
            <Box sx={{ display: 'flex', gap: 0.5 }}>
              <Button 
                size="small" 
                onClick={() => selectAll(allOptions.concepts, setSelectedConcepts)}
                sx={{ fontSize: '0.7rem', minWidth: 'auto', px: 1, py: 0.25 }}
              >
                All
              </Button>
              <Button 
                size="small" 
                onClick={() => deselectAll(setSelectedConcepts)}
                sx={{ fontSize: '0.7rem', minWidth: 'auto', px: 1, py: 0.25 }}
              >
                Clear
              </Button>
            </Box>
          </Box>
        </Box>
      </motion.div>

      {/* Shop Filter */}
      <motion.div variants={itemVariants}>
        <Box sx={{ mb: 3 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
            <StoreIcon sx={{ mr: 1, fontSize: 18, color: 'primary.main' }} />
            <Typography variant="body2" fontWeight={500}>
              Shops
            </Typography>
            {availableShops.length === 0 && (
              <Tooltip title="Select concepts first">
                <ErrorOutline sx={{ ml: 1, fontSize: 16, color: 'warning.main' }} />
              </Tooltip>
            )}
          </Box>
          <Autocomplete
            multiple
            size="small"
            options={availableShops}
            value={selectedShops}
            onChange={(e, newValue) => setSelectedShops(newValue)}
            disabled={availableShops.length === 0}
            renderInput={(params) => (
              <TextField
                {...params}
                placeholder={availableShops.length === 0 ? "No shops available" : selectedShops.length === 0 ? "All shops selected" : "Select shops"}
                size="small"
                error={availableShops.length === 0}
              />
            )}
            renderTags={(value, getTagProps) =>
              value.map((option, index) => (
                <Chip
                  label={option}
                  size="small"
                  {...getTagProps({ index })}
                />
              ))
            }
            ChipProps={{ size: 'small' }}
          />
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 0.5 }}>
            <Typography variant="caption" sx={{ color: availableShops.length === 0 ? 'error.main' : 'text.secondary' }}>
              {availableShops.length} available • {selectedShops.length === 0 ? 'All selected' : `${selectedShops.length} selected`}
            </Typography>
            {availableShops.length > 0 && (
              <Box sx={{ display: 'flex', gap: 0.5 }}>
                <Button 
                  size="small" 
                  onClick={() => selectAll(availableShops, setSelectedShops)}
                  sx={{ fontSize: '0.7rem', minWidth: 'auto', px: 1, py: 0.25 }}
                >
                  All
                </Button>
                <Button 
                  size="small" 
                  onClick={() => deselectAll(setSelectedShops)}
                  sx={{ fontSize: '0.7rem', minWidth: 'auto', px: 1, py: 0.25 }}
                >
                  Clear
                </Button>
              </Box>
            )}
          </Box>
        </Box>
      </motion.div>

      {/* Category Filter */}
      <motion.div variants={itemVariants}>
        <Box sx={{ mb: 3 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
            <Category sx={{ mr: 1, fontSize: 18, color: 'primary.main' }} />
            <Typography variant="body2" fontWeight={500}>
              Categories
            </Typography>
            {availableCategories.length === 0 && (
              <Tooltip title="Select concepts/shops first">
                <ErrorOutline sx={{ ml: 1, fontSize: 16, color: 'warning.main' }} />
              </Tooltip>
            )}
          </Box>
          <Autocomplete
            multiple
            size="small"
            options={availableCategories}
            value={selectedCategories}
            onChange={(e, newValue) => setSelectedCategories(newValue)}
            disabled={availableCategories.length === 0}
            renderInput={(params) => (
              <TextField
                {...params}
                placeholder={availableCategories.length === 0 ? "No categories available" : selectedCategories.length === 0 ? "All categories selected" : "Select categories"}
                size="small"
                error={availableCategories.length === 0}
              />
            )}
            renderTags={(value, getTagProps) =>
              value.map((option, index) => (
                <Chip
                  label={option}
                  size="small"
                  {...getTagProps({ index })}
                />
              ))
            }
            ChipProps={{ size: 'small' }}
          />
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 0.5 }}>
            <Typography variant="caption" sx={{ color: availableCategories.length === 0 ? 'error.main' : 'text.secondary' }}>
              {availableCategories.length} available • {selectedCategories.length === 0 ? 'All selected' : `${selectedCategories.length} selected`}
            </Typography>
            {availableCategories.length > 0 && (
              <Box sx={{ display: 'flex', gap: 0.5 }}>
                <Button 
                  size="small" 
                  onClick={() => selectAll(availableCategories, setSelectedCategories)}
                  sx={{ fontSize: '0.7rem', minWidth: 'auto', px: 1, py: 0.25 }}
                >
                  All
                </Button>
                <Button 
                  size="small" 
                  onClick={() => deselectAll(setSelectedCategories)}
                  sx={{ fontSize: '0.7rem', minWidth: 'auto', px: 1, py: 0.25 }}
                >
                  Clear
                </Button>
              </Box>
            )}
          </Box>
        </Box>
      </motion.div>

      {/* Product Filter */}
      {availableProducts.length > 0 && (
        <motion.div variants={itemVariants}>
          <Box sx={{ mb: 3 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
              <Inventory sx={{ mr: 1, fontSize: 18, color: 'primary.main' }} />
              <Typography variant="body2" fontWeight={500}>
                Products
              </Typography>
            </Box>
            <Autocomplete
              multiple
              size="small"
              options={availableProducts}
              value={selectedProducts}
              onChange={(e, newValue) => setSelectedProducts(newValue)}
              renderInput={(params) => (
                <TextField
                  {...params}
                  placeholder={selectedProducts.length === 0 ? "All products selected" : "Select products"}
                  size="small"
                />
              )}
              renderTags={(value, getTagProps) =>
                value.map((option, index) => (
                  <Chip
                    label={option}
                    size="small"
                    {...getTagProps({ index })}
                  />
                ))
              }
              ChipProps={{ size: 'small' }}
            />
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 0.5 }}>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {availableProducts.length} available • {selectedProducts.length === 0 ? 'All selected' : `${selectedProducts.length} selected`}
              </Typography>
              <Box sx={{ display: 'flex', gap: 0.5 }}>
                <Button 
                  size="small" 
                  onClick={() => selectAll(availableProducts, setSelectedProducts)}
                  sx={{ fontSize: '0.7rem', minWidth: 'auto', px: 1, py: 0.25 }}
                >
                  All
                </Button>
                <Button 
                  size="small" 
                  onClick={() => deselectAll(setSelectedProducts)}
                  sx={{ fontSize: '0.7rem', minWidth: 'auto', px: 1, py: 0.25 }}
                >
                  Clear
                </Button>
              </Box>
            </Box>
          </Box>
        </motion.div>
      )}

      <Divider sx={{ my: 2 }} />

      {/* Date Range Filter */}
      <motion.div variants={itemVariants}>
        <Box sx={{ mb: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
            <CalendarToday sx={{ mr: 1, fontSize: 18, color: 'primary.main' }} />
            <Typography variant="body2" fontWeight={500}>
              Date Range
            </Typography>
          </Box>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
            Available: {allOptions.dateRange.min || 'N/A'} to {allOptions.dateRange.max || 'N/A'}
          </Typography>
          <Box sx={{ display: 'flex', gap: 1.5 }}>
            <TextField
              fullWidth
              size="small"
              type="date"
              label="Start Date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              inputProps={{
                min: allOptions.dateRange.min,
                max: allOptions.dateRange.max
              }}
            />
            <TextField
              fullWidth
              size="small"
              type="date"
              label="End Date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              inputProps={{
                min: allOptions.dateRange.min,
                max: allOptions.dateRange.max
              }}
            />
          </Box>
          {startDate && endDate && startDate > endDate && (
            <Alert severity="error" sx={{ mt: 1, py: 0, fontSize: '0.75rem' }}>
              End date must be after start date
            </Alert>
          )}
        </Box>
      </motion.div>
    </motion.div>
  );
}

function DashboardContent() {
  const [darkMode, setDarkMode] = useState(true);
  const [tabValue, setTabValue] = useState(0);
  const [data, setData] = useState([]);
  const [kpis, setKpis] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [error, setError] = useState(null);
  const [dbInfo, setDbInfo] = useState(null);
  const [healthStatus, setHealthStatus] = useState(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  
  // Pagination state
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const pageSize = 10000;

  // Analysis Filter state - using cascading filters
  const [filters, setFilters] = useState({
    concepts: [],
    shops: [],
    categories: [],
    products: [],
    start_date: '',
    end_date: ''
  });

  // Forecasting state
  const [forecastSelections, setForecastSelections] = useState({ 
    store: '', 
    category: 'All Categories', 
    product: 'All Products', 
    months: 3, 
    aggregation_scale: 'D' 
  });
  
  const [forecastAdvSettings, setForecastAdvSettings] = useState({ 
    include_holidays: true, 
    seasonality_mode: 'multiplicative', 
    confidence_interval: 0.8, 
    changepoint_prior: 0.05, 
    include_historical: true 
  });
  
  const [forecastFilters, setForecastFilters] = useState({ 
    stores: [], 
    categories: ['All Categories'], 
    all_products: ['All Products'], 
    products_by_category: {} 
  });

  // Debounce timer
  const [filterTimeout, setFilterTimeout] = useState(null);

  // Reduced motion check
  const prefersReducedMotion = typeof window !== 'undefined' 
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches 
    : false;

  // Create theme based on mode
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
      MuiCard: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            boxShadow: darkMode 
              ? '0 4px 20px rgba(0,0,0,0.5)' 
              : '0 2px 12px rgba(0,0,0,0.08)',
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            textTransform: 'none',
            fontWeight: 600,
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
          },
        },
      },
    },
  });

  // Consistent colors for KPI cards
  const kpiCardBg = darkMode ? 'rgba(0,217,255,0.1)' : '#e3f2fd';
  const kpiIconBg = darkMode ? 'rgba(0,217,255,0.2)' : 'rgba(25,118,210,0.1)';
  const kpiTextColor = 'primary.main';

  // Animation variants for KPI cards
  const cardVariants = {
    hidden: { opacity: 0, y: 100 },
    visible: (i) => ({
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.8,
        ease: [0.25, 0.46, 0.45, 0.94],
        delay: prefersReducedMotion ? 0 : i * 0.15 + 0.2,
      },
    }),
  };

  // Interaction animations (hover/tap)
  const interactionVariants = {
    whileHover: { 
      scale: 1.02, 
      y: -5, 
      transition: { 
        duration: 0.2, 
        ease: "easeOut" 
      } 
    },
    whileTap: { 
      scale: 0.98, 
      transition: { 
        duration: 0.1 
      } 
    },
  };

  // ==================== DATA LOADING FUNCTIONS ====================
  
  const checkHealth = async () => {
    try {
      const response = await axios.get(`${API_URL}/health`);
      setHealthStatus(response.data);
    } catch (error) {
      console.error('Health check failed:', error);
      setHealthStatus({ status: 'error', database: 'disconnected' });
    }
  };

  const loadFilteredData = async () => {
    setDataLoading(true);
    setError(null);
    
    try {
      const params = new URLSearchParams();
      
      // Only add filters if they have values (empty arrays = fetch all data)
      if (filters.concepts && filters.concepts.length > 0) {
        filters.concepts.forEach(c => params.append('concepts', c));
      }
      
      if (filters.shops && filters.shops.length > 0) {
        filters.shops.forEach(s => params.append('shops', s));
      }
      
      if (filters.categories && filters.categories.length > 0) {
        filters.categories.forEach(cat => params.append('categories', cat));
      }
      
      if (filters.products && filters.products.length > 0) {
        filters.products.forEach(prod => params.append('products', prod));
      }
      
      // Only add date filters if they're explicitly set and different from defaults
      if (filters.start_date && filters.start_date.trim() !== '') {
        params.append('start_date', filters.start_date);
      }
      if (filters.end_date && filters.end_date.trim() !== '') {
        params.append('end_date', filters.end_date);
      }
      
      params.append('page', page);
      params.append('page_size', pageSize);
      
      console.log('Fetching data with params:', params.toString());
      
      const dataResponse = await axios.get(`${API_URL}/analysis/data?${params.toString()}`);
      setData(dataResponse.data.data || []);
      setTotalRecords(dataResponse.data.total_records || 0);
      setTotalPages(dataResponse.data.total_pages || 1);
      
      await loadKPIs();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load data');
      console.error('Error loading filtered data:', err);
    } finally {
      setDataLoading(false);
    }
  };

  const loadKPIs = async () => {
    try {
      // Build filter payload - only include non-empty filters
      const filterPayload = {
        filters: {}
      };
      
      if (filters.concepts && filters.concepts.length > 0) {
        filterPayload.filters.concepts = filters.concepts;
      }
      
      if (filters.shops && filters.shops.length > 0) {
        filterPayload.filters.shops = filters.shops;
      }
      
      if (filters.categories && filters.categories.length > 0) {
        filterPayload.filters.categories = filters.categories;
      }
      
      if (filters.products && filters.products.length > 0) {
        filterPayload.filters.products = filters.products;
      }
      
      if (filters.start_date && filters.start_date.trim() !== '') {
        filterPayload.filters.start_date = filters.start_date;
      }
      
      if (filters.end_date && filters.end_date.trim() !== '') {
        filterPayload.filters.end_date = filters.end_date;
      }
      
      console.log('Loading KPIs with filters:', filterPayload);
      
      const response = await axios.post(`${API_URL}/analysis/kpi`, filterPayload);
      setKpis(response.data);
    } catch (err) {
      console.error('Error loading KPIs:', err);
    }
  };

  const loadInitialData = async () => {
    setLoading(true);
    setError(null);
    
    try {
      await loadFilteredData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load initial data');
      console.error('Load initial data error:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadForecastFilters = async () => {
    try {
      const response = await axios.get(`${FORECAST_API_URL}/filters`);
      setForecastFilters(response.data);
    } catch (err) {
      console.error('Error loading forecast filters:', err);
      setForecastFilters({
        stores: [],
        categories: ['All Categories'],
        all_products: ['All Products'],
        products_by_category: {}
      });
    }
  };

  // ==================== HANDLER FUNCTIONS ====================
  
  const handleCascadingFilterChange = (newFilters) => {
    console.log('Cascading filters changed:', newFilters);
    setFilters(newFilters);
    setPage(1);
    
    if (filterTimeout) {
      clearTimeout(filterTimeout);
    }
    
    const timeout = setTimeout(() => {
      if (tabValue === 0) {
        loadFilteredData();
      }
    }, 500);
    
    setFilterTimeout(timeout);
  };

  const clearAllFilters = () => {
    const clearedFilters = {
      concepts: [],
      shops: [],
      categories: [],
      products: [],
      start_date: '',
      end_date: ''
    };
    setFilters(clearedFilters);
    setPage(1);
    if (tabValue === 0) {
      setTimeout(() => loadFilteredData(), 100);
    }
  };

  const handleForecastSelectionChange = (key, value) => {
    setForecastSelections(prev => ({ ...prev, [key]: value }));
    if (key === 'category' && value !== 'All Categories') {
      setForecastSelections(prev => ({ ...prev, product: 'All Products' }));
    }
  };

  const handleForecastAdvSettingChange = (key, value) => {
    setForecastAdvSettings(prev => ({ ...prev, [key]: value }));
  };

  const handleTabChange = (event, newValue) => {
    setTabValue(newValue);
    setError(null);
    setIsSidebarOpen(true);
  };

  const formatNumber = (num) => {
    if (!num) return '0';
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
    return Math.round(num).toLocaleString();
  };

  const getGrowthColor = (growth) => {
    if (!growth?.has_data) return 'text.secondary';
    return growth.growth >= 0 ? 'success.main' : 'error.main';
  };

  const getGrowthBgColor = (growth, darkMode) => {
    if (!growth?.has_data) return darkMode ? 'rgba(0,0,0,0.1)' : 'rgba(0,0,0,0.05)';
    const isPositive = growth.growth >= 0;
    return darkMode 
      ? (isPositive ? 'rgba(76,175,80,0.1)' : 'rgba(244,67,54,0.1)')
      : (isPositive ? '#e8f5e9' : '#ffebee');
  };

  const getGrowthIconBgColor = (growth, darkMode) => {
    if (!growth?.has_data) return darkMode ? 'rgba(0,0,0,0.2)' : 'rgba(0,0,0,0.1)';
    const isPositive = growth.growth >= 0;
    return darkMode 
      ? (isPositive ? 'rgba(76,175,80,0.2)' : 'rgba(244,67,54,0.2)')
      : (isPositive ? 'rgba(76,175,80,0.1)' : 'rgba(244,67,54,0.1)');
  };

  // ==================== USEEFFECT HOOKS ====================
  
  useEffect(() => {
    loadInitialData();
    checkHealth();
    loadForecastFilters();
  }, []);

  useEffect(() => {
    if (!loading && tabValue === 0) {
      loadFilteredData();
    }
  }, [page]);

  const handleLogout = async () => {
    try {
      await axios.post(`${AUTH_URL}/logout`, {}, { withCredentials: true });
      window.location.href = '/login';
    } catch (err) {
      console.error('Logout error:', err);
      window.location.href = '/login';
    }
  };

  if (loading) {
    return (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Box sx={{ 
          display: 'flex', 
          justifyContent: 'center', 
          alignItems: 'center', 
          minHeight: '100vh',
          flexDirection: 'column',
        }}>
          <CircularProgress size={60} />
          <Typography variant="h6" sx={{ mt: 2 }}>
            Loading Sales Dashboard...
          </Typography>
        </Box>
      </ThemeProvider>
    );
  }

  const activeFilterCount = 
    (filters.concepts && filters.concepts.length > 0 ? filters.concepts.length : 0) + 
    (filters.shops && filters.shops.length > 0 ? filters.shops.length : 0) + 
    (filters.categories && filters.categories.length > 0 ? filters.categories.length : 0) + 
    (filters.products && filters.products.length > 0 ? filters.products.length : 0) +
    (filters.start_date && filters.start_date.trim() !== '' ? 1 : 0) + 
    (filters.end_date && filters.end_date.trim() !== '' ? 1 : 0);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box sx={{ display: 'flex', minHeight: '100vh' }}>
        {/* Left Sidebar */}
        <Box sx={{ 
          width: 280, 
          bgcolor: 'background.paper',
          borderRight: 1,
          borderColor: 'divider',
          position: 'fixed',
          height: '100vh',
          display: 'flex',
          flexDirection: 'column',
          zIndex: 1000,
          transform: isSidebarOpen ? 'translateX(0)' : 'translateX(-100%)',
          transition: 'transform 0.3s ease-in-out',
          boxShadow: darkMode ? '2px 0 20px rgba(0,0,0,0.5)' : '2px 0 10px rgba(0,0,0,0.1)'
        }}>
          {/* Fixed Header */}
          <Box sx={{ 
            p: 2, 
            borderBottom: 1,
            borderColor: 'divider',
            bgcolor: darkMode ? 'rgba(0,217,255,0.05)' : 'rgba(25,118,210,0.05)',
            flexShrink: 0
          }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                {tabValue === 0 ? (
                  <>
                    <FilterList sx={{ mr: 1, color: 'primary.main' }} />
                    <Typography variant="h6" fontWeight={600} color="primary">
                      Smart Filters
                    </Typography>
                  </>
                ) : (
                  <>
                    <AutoAwesome sx={{ mr: 1, color: 'primary.main' }} />
                    <Typography variant="h6" fontWeight={600} color="primary">
                      Forecast Config
                    </Typography>
                  </>
                )}
              </Box>
              <IconButton onClick={() => setIsSidebarOpen(false)} size="small">
                <ChevronLeft />
              </IconButton>
            </Box>
            
            {tabValue === 0 && activeFilterCount > 0 && (
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                <Chip 
                  label={`${activeFilterCount} active`} 
                  size="small" 
                  color="primary" 
                />
                <Button 
                  variant="text" 
                  size="small"
                  onClick={clearAllFilters}
                  startIcon={<Clear />}
                  sx={{ fontSize: '0.75rem' }}
                >
                  Clear All
                </Button>
              </Box>
            )}

            {tabValue === 0 && (
              <>
                <Box sx={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  mb: 1,
                  p: 1,
                  bgcolor: healthStatus?.database === 'connected' 
                    ? (darkMode ? 'rgba(76,175,80,0.2)' : '#e8f5e9')
                    : (darkMode ? 'rgba(244,67,54,0.2)' : '#ffebee'),
                  borderRadius: 1
                }}>
                  <Box sx={{ 
                    width: 8, 
                    height: 8, 
                    borderRadius: '50%',
                    bgcolor: healthStatus?.database === 'connected' ? '#4caf50' : '#f44336',
                    mr: 1,
                    animation: healthStatus?.database === 'connected' ? 'pulse 2s infinite' : 'none'
                  }} />
                  <Typography variant="caption" color={healthStatus?.database === 'connected' ? 'success.main' : 'error.main'}>
                    {healthStatus?.database === 'connected' ? 'DB Connected' : 'DB Disconnected'}
                  </Typography>
                </Box>
                
                {dataLoading && (
                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                    <CircularProgress size={16} sx={{ mr: 1 }} />
                    <Typography variant="caption" color="primary">
                      Loading data...
                    </Typography>
                  </Box>
                )}
              </>
            )}
          </Box>

          {/* Scrollable Content Area */}
          <Box sx={{ flexGrow: 1, overflowY: 'hidden', display: 'flex', flexDirection: 'column' }}>
            {tabValue === 0 && (
              <>
                {/* Scrollable Cascading Filters */}
                <Box sx={{ 
                  flexGrow: 1,
                  overflowY: 'auto',
                  p: 2,
                  '&::-webkit-scrollbar': {
                    width: '8px',
                  },
                  '&::-webkit-scrollbar-track': {
                    bgcolor: darkMode ? 'rgba(0,0,0,0.2)' : 'rgba(0,0,0,0.05)',
                    borderRadius: '4px',
                  },
                  '&::-webkit-scrollbar-thumb': {
                    bgcolor: darkMode ? 'rgba(0,217,255,0.3)' : 'rgba(25,118,210,0.3)',
                    borderRadius: '4px',
                    '&:hover': {
                      bgcolor: darkMode ? 'rgba(0,217,255,0.5)' : 'rgba(25,118,210,0.5)',
                    },
                  },
                }}>
                  <CascadingFilters onFilterChange={handleCascadingFilterChange} />
                </Box>

                {/* Fixed Data Summary at Bottom */}
                <Box sx={{ p: 2, borderTop: 1, borderColor: 'divider', flexShrink: 0 }}>
                  <Card sx={{ 
                    bgcolor: darkMode ? 'rgba(0,217,255,0.1)' : '#e3f2fd', 
                    border: 1,
                    borderColor: 'primary.main',
                  }}>
                    <CardContent sx={{ p: 2 }}>
                      <Typography variant="body2" color="primary.main" fontWeight={500}>
                        Data Summary
                      </Typography>
                      <Typography variant="body2" sx={{ mt: 1 }}>
                        <strong>{totalRecords.toLocaleString()}</strong> total records
                      </Typography>
                      {activeFilterCount > 0 ? (
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                          Filtered from original dataset
                        </Typography>
                      ) : (
                        <Typography variant="caption" color="success.main" sx={{ display: 'block', mt: 0.5, fontWeight: 500 }}>
                          ✓ Showing complete dataset
                        </Typography>
                      )}
                    </CardContent>
                  </Card>
                </Box>
              </>
            )}

            {tabValue === 1 && (
              <>
                {/* Scrollable Forecasting Filters */}
                <Box sx={{ 
                  flexGrow: 1,
                  overflowY: 'auto',
                  p: 2,
                  '&::-webkit-scrollbar': {
                    width: '8px',
                  },
                  '&::-webkit-scrollbar-track': {
                    bgcolor: darkMode ? 'rgba(0,0,0,0.2)' : 'rgba(0,0,0,0.05)',
                    borderRadius: '4px',
                  },
                  '&::-webkit-scrollbar-thumb': {
                    bgcolor: darkMode ? 'rgba(0,217,255,0.3)' : 'rgba(25,118,210,0.3)',
                    borderRadius: '4px',
                    '&:hover': {
                      bgcolor: darkMode ? 'rgba(0,217,255,0.5)' : 'rgba(25,118,210,0.5)',
                    },
                  },
                }}>
                  {/* Store Selection */}
                  <Box sx={{ mb: 3 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <StoreIcon sx={{ mr: 1, fontSize: 20, color: 'primary.main' }} />
                      <Typography variant="body2" fontWeight={500}>
                        Store ({forecastFilters.stores.length || 0})
                      </Typography>
                    </Box>
                    <FormControl fullWidth size="small" sx={{ mb: 2 }}>
                      <InputLabel>Select Store</InputLabel>
                      <Select
                        value={forecastSelections.store}
                        onChange={(e) => handleForecastSelectionChange('store', e.target.value)}
                        input={<OutlinedInput label="Select Store" />}
                      >
                        <MenuItem value="">
                          <em>Select a store</em>
                        </MenuItem>
                        {forecastFilters.stores.map((store) => (
                          <MenuItem key={store} value={store}>
                            {store}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Box>

                  {/* Category Selection */}
                  <Box sx={{ mb: 3 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <Category sx={{ mr: 1, fontSize: 20, color: 'primary.main' }} />
                      <Typography variant="body2" fontWeight={500}>
                        Category ({forecastFilters.categories.length || 0})
                      </Typography>
                    </Box>
                    <FormControl fullWidth size="small" sx={{ mb: 2 }}>
                      <InputLabel>Select Category</InputLabel>
                      <Select
                        value={forecastSelections.category}
                        onChange={(e) => handleForecastSelectionChange('category', e.target.value)}
                        input={<OutlinedInput label="Select Category" />}
                      >
                        {forecastFilters.categories.map((cat) => (
                          <MenuItem key={cat} value={cat}>
                            {cat}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Box>

                  {/* Product Selection */}
                  <Box sx={{ mb: 3 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <Inventory sx={{ mr: 1, fontSize: 20, color: 'primary.main' }} />
                      <Typography variant="body2" fontWeight={500}>
                        Product
                      </Typography>
                    </Box>
                    <FormControl fullWidth size="small" sx={{ mb: 2 }}>
                      <InputLabel>Select Product</InputLabel>
                      <Select
                        value={forecastSelections.product}
                        onChange={(e) => handleForecastSelectionChange('product', e.target.value)}
                        input={<OutlinedInput label="Select Product" />}
                      >
                        {forecastSelections.category === 'All Categories' 
                          ? forecastFilters.all_products.map((prod) => (
                              <MenuItem key={prod} value={prod}>
                                {prod}
                              </MenuItem>
                            ))
                          : (forecastFilters.products_by_category[forecastSelections.category] || []).map((prod) => (
                              <MenuItem key={prod} value={prod}>
                                {prod}
                              </MenuItem>
                            ))
                        }
                      </Select>
                    </FormControl>
                  </Box>

                  {/* Forecast Horizon */}
                  <Box sx={{ mb: 3 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <CalendarToday sx={{ mr: 1, fontSize: 20, color: 'primary.main' }} />
                      <Typography variant="body2" fontWeight={500}>
                        Forecast Horizon (Months)
                      </Typography>
                    </Box>
                    <Box sx={{ px: 2 }}>
                      <Slider
                        value={forecastSelections.months}
                        onChange={(_, value) => handleForecastSelectionChange('months', value)}
                        min={1}
                        max={12}
                        step={1}
                        marks
                        valueLabelDisplay="auto"
                        sx={{ color: 'primary.main' }}
                      />
                      <Typography variant="body2" align="center">
                        {forecastSelections.months} months
                      </Typography>
                    </Box>
                  </Box>

                  {/* Aggregation Scale */}
                  <Box sx={{ mb: 3 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <ShowChart sx={{ mr: 1, fontSize: 20, color: 'primary.main' }} />
                      <Typography variant="body2" fontWeight={500}>
                        Aggregation Scale
                      </Typography>
                    </Box>
                    <FormControl fullWidth size="small">
                      <InputLabel>Select Scale</InputLabel>
                      <Select
                        value={forecastSelections.aggregation_scale}
                        onChange={(e) => handleForecastSelectionChange('aggregation_scale', e.target.value)}
                        input={<OutlinedInput label="Select Scale" />}
                      >
                        <MenuItem value="D">Daily</MenuItem>
                        <MenuItem value="W">Weekly</MenuItem>
                        <MenuItem value="M">Monthly</MenuItem>
                      </Select>
                    </FormControl>
                  </Box>

                  {/* Advanced Settings Accordion */}
                  <Accordion sx={{ mb: 3 }}>
                    <AccordionSummary expandIcon={<ExpandMore />}>
                      <Settings sx={{ mr: 1, color: 'primary.main' }} />
                      <Typography variant="body2" fontWeight={500}>
                        Advanced Settings
                      </Typography>
                    </AccordionSummary>
                    <AccordionDetails>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <FormControlLabel
                          control={
                            <Checkbox
                              checked={forecastAdvSettings.include_holidays}
                              onChange={(e) => handleForecastAdvSettingChange('include_holidays', e.target.checked)}
                            />
                          }
                          label="Include Holidays"
                        />
                        <FormControl size="small" fullWidth>
                          <InputLabel>Seasonality Mode</InputLabel>
                          <Select
                            value={forecastAdvSettings.seasonality_mode}
                            onChange={(e) => handleForecastAdvSettingChange('seasonality_mode', e.target.value)}
                            input={<OutlinedInput label="Seasonality Mode" />}
                          >
                            <MenuItem value="additive">Additive</MenuItem>
                            <MenuItem value="multiplicative">Multiplicative</MenuItem>
                          </Select>
                        </FormControl>
                        <Box>
                          <Typography variant="body2" gutterBottom>Confidence Interval (%)</Typography>
                          <Slider
                            value={forecastAdvSettings.confidence_interval * 100}
                            onChange={(_, value) => handleForecastAdvSettingChange('confidence_interval', value / 100)}
                            min={50}
                            max={95}
                            step={5}
                            valueLabelDisplay="auto"
                            sx={{ color: 'primary.main' }}
                          />
                        </Box>
                        <FormControlLabel
                          control={
                            <Checkbox
                              checked={forecastAdvSettings.include_historical}
                              onChange={(e) => handleForecastAdvSettingChange('include_historical', e.target.checked)}
                            />
                          }
                          label="Include Historical Data in Plot"
                        />
                      </Box>
                    </AccordionDetails>
                  </Accordion>
                </Box>

                {/* Fixed Current Config at Bottom */}
                <Box sx={{ p: 2, borderTop: 1, borderColor: 'divider', flexShrink: 0 }}>
                  <Card sx={{ 
                    bgcolor: darkMode ? 'rgba(0,217,255,0.1)' : '#e3f2fd', 
                    border: 1,
                    borderColor: 'primary.main',
                  }}>
                    <CardContent sx={{ p: 2 }}>
                      <Typography variant="body2" color="primary.main" fontWeight={500}>
                        Current Config
                      </Typography>
                      <Typography variant="body2" sx={{ mt: 1 }}>
                        Store: <strong>{forecastSelections.store || 'Not selected'}</strong>
                      </Typography>
                      <Typography variant="body2">
                        Category: <strong>{forecastSelections.category}</strong>
                      </Typography>
                      <Typography variant="body2">
                        Product: <strong>{forecastSelections.product}</strong>
                      </Typography>
                      <Typography variant="body2">
                        Horizon: <strong>{forecastSelections.months} months</strong>
                      </Typography>
                    </CardContent>
                  </Card>
                </Box>
              </>
            )}
          </Box>
        </Box>

        {/* Toggle Sidebar Button */}
        {!isSidebarOpen && (
          <Fab 
            color="primary" 
            onClick={() => setIsSidebarOpen(true)} 
            sx={{ 
              position: 'fixed', 
              top: 20, 
              left: 20, 
              zIndex: 1100 
            }}
          >
            <Menu />
          </Fab>
        )}

        {/* Main Content Area */}
        <Box sx={{ 
          flexGrow: 1, 
          ml: isSidebarOpen ? '280px' : 0, 
          transition: 'margin-left 0.3s ease-in-out',
          minHeight: '100vh', 
        }}>
          {/* Header */}
          <Box sx={{ 
            bgcolor: 'background.paper',
            borderBottom: 2,
            borderColor: 'divider',
            p: 3,
            position: 'sticky',
            top: 0,
            zIndex: 999,
            boxShadow: darkMode ? '0 2px 20px rgba(0,0,0,0.5)' : '0 2px 10px rgba(0,0,0,0.1)'
          }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Box sx={{ 
                display: 'flex', 
                flexDirection: 'row', 
                alignItems: 'center', 
                gap: 2, 
                mr: 4 
              }}>
                <img 
                  src="/lopera.png" 
                  alt="Lopera Logo" 
                  style={{ 
                    width: 150, 
                    height: 'auto',
                    borderRadius: '4px',
                    background: 'transparent'
                  }} 
                />
                <Typography variant="h4" fontWeight={600} color="text.primary">
                  Sales Analysis & Forecasting Platform
                </Typography>
              </Box>
              
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <Button 
                  variant="outlined" 
                  startIcon={<PowerSettingsNew />} 
                  onClick={handleLogout}
                  sx={{ color: 'error.main' }}
                >
                  Logout
                </Button>
                <Typography variant="body2" color="text.secondary">
                  {darkMode ? 'Dark Mode' : 'Light Mode'}
                </Typography>
                <Switch
                  checked={darkMode}
                  onChange={() => setDarkMode(!darkMode)}
                  icon={<Brightness7 />}
                  checkedIcon={<Brightness4 />}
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
            </Box>
            
            <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
              <Tabs 
                value={tabValue} 
                onChange={handleTabChange}
                sx={{
                  '& .MuiTabs-indicator': {
                    backgroundColor: 'primary.main',
                    height: 3
                  }
                }}
              >
                <Tab 
                  icon={<BarChart />}
                  iconPosition="start"
                  label="Sales Analysis" 
                  sx={{ 
                    textTransform: 'none',
                    fontSize: '1rem',
                    fontWeight: 600
                  }}
                />
                <Tab 
                  icon={<TrendingUp />}
                  iconPosition="start"
                  label="Sales Forecasting" 
                  sx={{ 
                    textTransform: 'none',
                    fontSize: '1rem',
                    fontWeight: 600
                  }}
                />
              </Tabs>
            </Box>
          </Box>

          {/* Error Alert */}
          {error && (
            <Box sx={{ p: 2 }}>
              <Alert severity="error" onClose={() => setError(null)} sx={{ borderRadius: 2 }}>
                {error}
              </Alert>
            </Box>
          )}

          {/* Content Container */}
          <Container maxWidth={false} sx={{ p: 3 }}>
            {tabValue === 0 && (
              <>
                {/* Info Banner when no filters are applied */}
                {activeFilterCount === 0 && (
                  <Alert 
                    severity="info" 
                    sx={{ 
                      mb: 3, 
                      borderRadius: 2,
                      bgcolor: darkMode ? 'rgba(33,150,243,0.1)' : '#e3f2fd',
                      '& .MuiAlert-icon': {
                        color: 'primary.main'
                      }
                    }}
                  >
                    <Typography variant="body2" fontWeight={500}>
                      Showing complete dataset - All data is displayed
                    </Typography>
                    <Typography variant="caption">
                      Use the filters in the left sidebar to narrow down your analysis
                    </Typography>
                  </Alert>
                )}

                <Typography variant="h5" fontWeight={600} sx={{ mb: 3 }} color="primary">
                  Sales Analysis Dashboard
                </Typography>

                {/* KPI Cards */}
                {kpis && (
                  <AnimatePresence>
                    <Grid container spacing={2} sx={{ mb: 4 }}>
                      {/* Total Revenue Card */}
                      <Grid item xs={12} sm={6} md={4} lg={3} key="revenue">
                        <motion.div
                          variants={cardVariants}
                          initial="hidden"
                          animate="visible"
                          custom={0}
                          exit="hidden"
                          layout
                          {...interactionVariants}
                        >
                          <Card sx={{ 
                            bgcolor: kpiCardBg,
                            backdropFilter: 'blur(10px)',
                            height: 120,
                            boxShadow: darkMode ? '0 8px 32px rgba(0, 0, 0, 0.4)' : '0 4px 20px rgba(0, 0, 0, 0.12)',
                            transition: 'all 0.3s ease',
                            cursor: 'pointer'
                          }}>
                            <CardContent sx={{ p: 2 }}>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                                <Typography variant="caption" color="text.secondary" fontWeight={500}>
                                  Total Revenue
                                </Typography>
                                <ElectricBolt sx={{ fontSize: 20, color: kpiTextColor }} />
                              </Box>
                              <motion.div
                                initial={{ scale: 0.5, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ 
                                  duration: 1, 
                                  delay: prefersReducedMotion ? 0 : 0.4,
                                  type: "spring",
                                  stiffness: 300
                                }}
                              >
                                <Typography variant="h5" fontWeight="bold" color={kpiTextColor}>
                                  ₹{formatNumber(kpis.total_revenue)}
                                </Typography>
                              </motion.div>
                            </CardContent>
                          </Card>
                        </motion.div>
                      </Grid>

                      {/* Total Quantity */}
                      <Grid item xs={12} sm={6} md={4} lg={3} key="quantity">
                        <motion.div
                          variants={cardVariants}
                          initial="hidden"
                          animate="visible"
                          custom={1}
                          exit="hidden"
                          layout
                          {...interactionVariants}
                        >
                          <Card sx={{ 
                            bgcolor: kpiCardBg,
                            backdropFilter: 'blur(10px)',
                            height: 120,
                            boxShadow: darkMode ? '0 8px 32px rgba(0, 0, 0, 0.4)' : '0 4px 20px rgba(0, 0, 0, 0.12)',
                            transition: 'all 0.3s ease',
                            cursor: 'pointer'
                          }}>
                            <CardContent sx={{ p: 2 }}>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                                <Typography variant="caption" color="text.secondary" fontWeight={500}>
                                  Total Quantity
                                </Typography>
                                <WaterDrop sx={{ fontSize: 20, color: kpiTextColor }} />
                              </Box>
                              <motion.div
                                initial={{ scale: 0.5, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ 
                                  duration: 1, 
                                  delay: prefersReducedMotion ? 0 : 0.5,
                                  type: "spring",
                                  stiffness: 300
                                }}
                              >
                                <Typography variant="h5" fontWeight="bold" color={kpiTextColor}>
                                  {formatNumber(kpis.total_quantity)}
                                </Typography>
                              </motion.div>
                            </CardContent>
                          </Card>
                        </motion.div>
                      </Grid>

                      {/* Avg Transaction */}
                      <Grid item xs={12} sm={6} md={4} lg={3} key="transaction">
                        <motion.div
                          variants={cardVariants}
                          initial="hidden"
                          animate="visible"
                          custom={2}
                          exit="hidden"
                          layout
                          {...interactionVariants}
                        >
                          <Card sx={{ 
                            bgcolor: kpiCardBg,
                            backdropFilter: 'blur(10px)',
                            height: 120,
                            boxShadow: darkMode ? '0 8px 32px rgba(0, 0, 0, 0.4)' : '0 4px 20px rgba(0, 0, 0, 0.12)',
                            transition: 'all 0.3s ease',
                            cursor: 'pointer'
                          }}>
                            <CardContent sx={{ p: 2 }}>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                                <Typography variant="caption" color="text.secondary" fontWeight={500}>
                                  Avg Transaction
                                </Typography>
                                <AccessTime sx={{ fontSize: 20, color: kpiTextColor }} />
                              </Box>
                              <motion.div
                                initial={{ scale: 0.5, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ 
                                  duration: 1, 
                                  delay: prefersReducedMotion ? 0 : 0.6,
                                  type: "spring",
                                  stiffness: 300
                                }}
                              >
                                <Typography variant="h5" fontWeight="bold" color={kpiTextColor}>
                                  ₹{formatNumber(kpis.avg_transaction)}
                                </Typography>
                              </motion.div>
                            </CardContent>
                          </Card>
                        </motion.div>
                      </Grid>

                      {/* Total Products */}
                      <Grid item xs={12} sm={6} md={4} lg={3} key="products">
                        <motion.div
                          variants={cardVariants}
                          initial="hidden"
                          animate="visible"
                          custom={3}
                          exit="hidden"
                          layout
                          {...interactionVariants}
                        >
                          <Card sx={{ 
                            bgcolor: kpiCardBg,
                            backdropFilter: 'blur(10px)',
                            height: 120,
                            boxShadow: darkMode ? '0 8px 32px rgba(0, 0, 0, 0.4)' : '0 4px 20px rgba(0, 0, 0, 0.12)',
                            transition: 'all 0.3s ease',
                            cursor: 'pointer'
                          }}>
                            <CardContent sx={{ p: 2 }}>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                                <Typography variant="caption" color="text.secondary" fontWeight={500}>
                                  Total Products
                                </Typography>
                                <Layers sx={{ fontSize: 20, color: kpiTextColor }} />
                              </Box>
                              <motion.div
                                initial={{ scale: 0.5, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ 
                                  duration: 1, 
                                  delay: prefersReducedMotion ? 0 : 0.7,
                                  type: "spring",
                                  stiffness: 300
                                }}
                              >
                                <Typography variant="h5" fontWeight="bold" color={kpiTextColor}>
                                  {kpis.total_products}
                                </Typography>
                              </motion.div>
                            </CardContent>
                          </Card>
                        </motion.div>
                      </Grid>

                      {/* Total Stores */}
                      <Grid item xs={12} sm={6} md={4} lg={3} key="stores">
                        <motion.div
                          variants={cardVariants}
                          initial="hidden"
                          animate="visible"
                          custom={4}
                          exit="hidden"
                          layout
                          {...interactionVariants}
                        >
                          <Card sx={{ 
                            bgcolor: kpiCardBg,
                            backdropFilter: 'blur(10px)',
                            height: 120,
                            boxShadow: darkMode ? '0 8px 32px rgba(0, 0, 0, 0.4)' : '0 4px 20px rgba(0, 0, 0, 0.12)',
                            transition: 'all 0.3s ease',
                            cursor: 'pointer'
                          }}>
                            <CardContent sx={{ p: 2 }}>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                                <Typography variant="caption" color="text.secondary" fontWeight={500}>
                                  Total Stores
                                </Typography>
                                <StoreIcon sx={{ fontSize: 20, color: kpiTextColor }} />
                              </Box>
                              <motion.div
                                initial={{ scale: 0.5, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ 
                                  duration: 1, 
                                  delay: prefersReducedMotion ? 0 : 0.8,
                                  type: "spring",
                                  stiffness: 300
                                }}
                              >
                                <Typography variant="h5" fontWeight="bold" color={kpiTextColor}>
                                  {kpis.total_stores}
                                </Typography>
                              </motion.div>
                            </CardContent>
                          </Card>
                        </motion.div>
                      </Grid>

                      {/* Avg Daily Sales */}
                      <Grid item xs={12} sm={6} md={4} lg={3} key="daily-sales">
                        <motion.div
                          variants={cardVariants}
                          initial="hidden"
                          animate="visible"
                          custom={5}
                          exit="hidden"
                          layout
                          {...interactionVariants}
                        >
                          <Card sx={{ 
                            bgcolor: kpiCardBg,
                            backdropFilter: 'blur(10px)',
                            height: 120,
                            boxShadow: darkMode ? '0 8px 32px rgba(0, 0, 0, 0.4)' : '0 4px 20px rgba(0, 0, 0, 0.12)',
                            transition: 'all 0.3s ease',
                            cursor: 'pointer'
                          }}>
                            <CardContent sx={{ p: 2 }}>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                                <Typography variant="caption" color="text.secondary" fontWeight={500}>
                                  Avg Daily Sales
                                </Typography>
                                <TrendingUp sx={{ fontSize: 20, color: kpiTextColor }} />
                              </Box>
                              <motion.div
                                initial={{ scale: 0.5, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ 
                                  duration: 1, 
                                  delay: prefersReducedMotion ? 0 : 0.9,
                                  type: "spring",
                                  stiffness: 300
                                }}
                              >
                                <Typography variant="h5" fontWeight="bold" color={kpiTextColor}>
                                  ₹{formatNumber(kpis.avg_daily_sales)}
                                </Typography>
                              </motion.div>
                            </CardContent>
                          </Card>
                        </motion.div>
                      </Grid>

                      {/* Avg Monthly Sales */}
                      <Grid item xs={12} sm={6} md={4} lg={3} key="monthly-sales">
                        <motion.div
                          variants={cardVariants}
                          initial="hidden"
                          animate="visible"
                          custom={6}
                          exit="hidden"
                          layout
                          {...interactionVariants}
                        >
                          <Card sx={{ 
                            bgcolor: kpiCardBg,
                            backdropFilter: 'blur(10px)',
                            height: 120,
                            boxShadow: darkMode ? '0 8px 32px rgba(0, 0, 0, 0.4)' : '0 4px 20px rgba(0, 0, 0, 0.12)',
                            transition: 'all 0.3s ease',
                            cursor: 'pointer'
                          }}>
                            <CardContent sx={{ p: 2 }}>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                                <Typography variant="caption" color="text.secondary" fontWeight={500}>
                                  Avg Monthly Sales
                                </Typography>
                                <CalendarToday sx={{ fontSize: 20, color: kpiTextColor }} />
                              </Box>
                              <motion.div
                                initial={{ scale: 0.5, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ 
                                  duration: 1, 
                                  delay: prefersReducedMotion ? 0 : 1.0,
                                  type: "spring",
                                  stiffness: 300
                                }}
                              >
                                <Typography variant="h5" fontWeight="bold" color={kpiTextColor}>
                                  ₹{formatNumber(kpis.avg_monthly_sales)}
                                </Typography>
                              </motion.div>
                            </CardContent>
                          </Card>
                        </motion.div>
                      </Grid>

                      {/* YoY Growth */}
                      <Grid item xs={12} sm={6} md={4} lg={3} key="yoy">
                        <motion.div
                          variants={cardVariants}
                          initial="hidden"
                          animate="visible"
                          custom={7}
                          exit="hidden"
                          layout
                          {...interactionVariants}
                        >
                          <Card sx={{ 
                            bgcolor: getGrowthBgColor(kpis.yoy_growth, darkMode),
                            backdropFilter: 'blur(10px)',
                            height: 120,
                            boxShadow: darkMode ? '0 8px 32px rgba(0, 0, 0, 0.4)' : '0 4px 20px rgba(0, 0, 0, 0.12)',
                            transition: 'all 0.3s ease',
                            cursor: 'pointer'
                          }}>
                            <CardContent sx={{ p: 2 }}>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                                <Typography variant="caption" color="text.secondary" fontWeight={500}>
                                  YoY Growth
                                </Typography>
                                <FiberManualRecord sx={{ fontSize: 16, color: getGrowthColor(kpis.yoy_growth) }} />
                              </Box>
                              <motion.div
                                initial={{ scale: 0.5, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ 
                                  duration: 1, 
                                  delay: prefersReducedMotion ? 0 : 1.1,
                                  type: "spring",
                                  stiffness: 300
                                }}
                              >
                                <Typography variant="h5" fontWeight="bold" color={getGrowthColor(kpis.yoy_growth)}>
                                  {kpis.yoy_growth?.has_data 
                                    ? `${kpis.yoy_growth.growth.toFixed(1)}%` 
                                    : 'N/A'}
                                </Typography>
                              </motion.div>
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                                {kpis.yoy_growth?.has_data 
                                  ? `${kpis.yoy_growth.previous_year} vs ${kpis.yoy_growth.current_year}` 
                                  : 'Insufficient data'}
                              </Typography>
                            </CardContent>
                          </Card>
                        </motion.div>
                      </Grid>
                    </Grid>
                  </AnimatePresence>
                )}

                {/* Database Inspector */}
                <Accordion sx={{ 
                  mb: 3, 
                  bgcolor: 'background.paper',
                  boxShadow: darkMode ? '0 4px 20px rgba(0,0,0,0.5)' : '0 2px 12px rgba(0,0,0,0.08)'
                }}>
                  <AccordionSummary 
                    expandIcon={<ExpandMore />}
                    sx={{ bgcolor: darkMode ? 'rgba(0,217,255,0.05)' : '#f8f9fa' }}
                  >
                    <Typography variant="h6" color="primary" fontWeight={600}>
                      Database Inspector
                    </Typography>
                  </AccordionSummary>
                  <AccordionDetails>
                    <Button 
                      variant="contained" 
                      onClick={async () => {
                        try {
                          const response = await axios.get(`${API_URL}/analysis/database/inspect`);
                          setDbInfo(response.data);
                        } catch (err) {
                          setError('Failed to inspect database');
                        }
                      }}
                      sx={{ mb: 2 }}
                    >
                      Inspect Database Structure
                    </Button>
                    {dbInfo && (
                      <Box sx={{ mt: 2, maxHeight: 300, overflow: 'auto' }}>
                        <Typography variant="body2" component="pre" sx={{ 
                          bgcolor: darkMode ? 'rgba(0,0,0,0.3)' : '#f5f5f5',
                          p: 2, 
                          fontSize: '0.75rem',
                          borderRadius: 1,
                          border: 1,
                          borderColor: 'divider',
                          color: 'text.primary'
                        }}>
                          {JSON.stringify(dbInfo, null, 2)}
                        </Typography>
                      </Box>
                    )}
                  </AccordionDetails>
                </Accordion>

                {/* Analysis Dashboard Component */}
                <AnalysisDashboard 
                  data={data} 
                  formatNumber={formatNumber} 
                  filters={filters} 
                />
              </>
            )}

            {tabValue === 1 && (
              <ForecastingDashboard 
                selections={forecastSelections} 
                advSettings={forecastAdvSettings} 
                filters={forecastFilters} 
              />
            )}
          </Container>

          {/* Footer */}
          <Box sx={{ 
            bgcolor: 'background.paper',
            borderTop: 1,
            borderColor: 'divider',
            p: 2,
            textAlign: 'center',
            mt: 'auto'
          }}>
            
          </Box>
        </Box>
      </Box>

      <style>
        {`
          @keyframes pulse {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.5; }
          }
        `}
      </style>
    </ThemeProvider>
  );
}

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loginOpen, setLoginOpen] = useState(true);

  useEffect(() => {
    axios.get(`${AUTH_URL}/me`, { withCredentials: true })
      .then(() => {
        setIsAuthenticated(true);
        setLoginOpen(false);
      })
      .catch(() => {
        setIsAuthenticated(false);
        setLoginOpen(true);
      });
  }, []);

  const handleLogin = () => {
    setIsAuthenticated(true);
  };

  return (
    <Router>
      <Routes>
        <Route 
          path="/login" 
          element={
            <Box sx={{ 
              display: 'flex', 
              justifyContent: 'center', 
              alignItems: 'center', 
              minHeight: '100vh',
              bgcolor: 'background.default',
              p: 2
            }}>
              <LoginDialog 
                open={true} 
                onClose={() => {}} 
                onLogin={handleLogin} 
              />
            </Box>
          } 
        />
        <Route 
          path="/dashboard" 
          element={
            <ProtectedRoute isAuthenticated={isAuthenticated}>
              <DashboardContent />
            </ProtectedRoute>
          } 
        />
        <Route path="/" element={<Navigate to={isAuthenticated ? "/dashboard" : "/login"} replace />} />
      </Routes>
      {!isAuthenticated && loginOpen && (
        <LoginDialog 
          open={loginOpen} 
          onClose={() => setLoginOpen(false)} 
          onLogin={handleLogin} 
        />
      )}
    </Router>
  );
}

export default App;