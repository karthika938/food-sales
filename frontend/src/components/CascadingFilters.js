import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  OutlinedInput,
  Autocomplete,
  TextField,
  CircularProgress,
  Alert,
  IconButton,
  Tooltip,
  Button,
  Divider
} from '@mui/material';
import {
  Info as InfoIcon,
  Business,
  Store as StoreIcon,
  Category,
  Inventory,
  CalendarToday,
  Clear as ClearIcon,
  CheckCircle,
  ErrorOutline
} from '@mui/icons-material';
import { motion } from 'framer-motion';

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

export default CascadingFilters;