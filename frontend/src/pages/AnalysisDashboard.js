// AnalysisDashboard.jsx - Updated Code (Tab Download Button Removed)
import React, { useState, useMemo } from 'react';
import {
  Box,
  Typography,
  Tabs,
  Tab,
  Card,
  CardContent,
  CircularProgress,
  Button,
  useTheme
} from '@mui/material';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';
import {
  Timeline,
  Category,
  Store as StoreIcon,
  AccessTime
} from '@mui/icons-material';
import TimeSeriesAnalysis from '../components/TimeSeriesAnalysis';
import ProductAnalysis from '../components/ProductAnalysis';
import ShopAnalysis from '../components/ShopAnalysis';
import HourlyAnalysis from '../components/HourlyAnalysis';

const AnalysisDashboard = ({ data, formatNumber, filters }) => {
  const [activeTab, setActiveTab] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const theme = useTheme();

  const API_BASE = process.env.REACT_APP_API_BASE || 'http://localhost:5000/api';

  // Enhanced processedData to match TimeSeriesAnalysis expectations
  const processedData = useMemo(() => {
    if (!Array.isArray(data) || data.length === 0) return null;

    // Group data by date for time series
    const timeSeriesData = data.reduce((acc, row) => {
      const date = row.Full_Date ? new Date(row.Full_Date).toISOString().split('T')[0] : null;
      if (!date) return acc;
      
      if (!acc[date]) {
        acc[date] = {
          date,
          displayDate: new Date(date).toLocaleDateString(),
          fullDate: new Date(date),
          totalRevenue: 0,
          totalQuantity: 0,
          transactions: 0
        };
      }
      
      acc[date].totalRevenue += parseFloat(row.Total_Sales || 0);
      acc[date].totalQuantity += parseFloat(row.Quantity || 0);
      acc[date].transactions += 1;
      
      return acc;
    }, {});

    const timeSeriesArray = Object.values(timeSeriesData).sort((a, b) => new Date(a.date) - new Date(b.date));

    // Monthly aggregation
    const monthlyData = data.reduce((acc, row) => {
      const date = row.Full_Date ? new Date(row.Full_Date) : null;
      if (!date) return acc;
      
      const monthYear = `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}`;
      const monthName = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      
      if (!acc[monthYear]) {
        acc[monthYear] = {
          monthYear,
          monthName,
          totalRevenue: 0,
          totalQuantity: 0,
          transactions: 0,
          year: date.getFullYear(),
          month: date.getMonth() + 1
        };
      }
      
      acc[monthYear].totalRevenue += parseFloat(row.Total_Sales || 0);
      acc[monthYear].totalQuantity += parseFloat(row.Quantity || 0);
      acc[monthYear].transactions += 1;
      
      return acc;
    }, {});

    const monthlyArray = Object.values(monthlyData).sort((a, b) => new Date(a.monthYear) - new Date(b.monthYear));

    // Product analysis
    const productData = data.reduce((acc, row) => {
      const product = row.Item_Category_Code;
      if (!product) return acc;
      
      if (!acc[product]) {
        acc[product] = {
          product,
          totalRevenue: 0,
          totalQuantity: 0,
          transactions: 0
        };
      }
      
      acc[product].totalRevenue += parseFloat(row.Total_Sales || 0);
      acc[product].totalQuantity += parseFloat(row.Quantity || 0);
      acc[product].transactions += 1;
      
      return acc;
    }, {});

    const productArray = Object.values(productData)
      .sort((a, b) => b.totalRevenue - a.totalRevenue);

    // Shop analysis
    const shopData = data.reduce((acc, row) => {
      const shop = row.Store_No;
      if (!shop) return acc;
      
      if (!acc[shop]) {
        acc[shop] = {
          shop: `Store ${shop}`,
          totalRevenue: 0,
          totalQuantity: 0,
          transactions: 0,
          uniqueProducts: new Set()
        };
      }
      
      acc[shop].totalRevenue += parseFloat(row.Total_Sales || 0);
      acc[shop].totalQuantity += parseFloat(row.Quantity || 0);
      acc[shop].transactions += 1;
      if (row.Item_Category_Code) {
        acc[shop].uniqueProducts.add(row.Item_Category_Code);
      }
      
      return acc;
    }, {});

    const shopArray = Object.values(shopData).map(shop => ({
      ...shop,
      productVariety: shop.uniqueProducts.size,
      uniqueProducts: undefined
    })).sort((a, b) => b.totalRevenue - a.totalRevenue);

    // Hourly analysis
    const hourlyData = data.reduce((acc, row) => {
      const hour = parseInt(row.Hour);
      if (isNaN(hour)) return acc;
      
      if (!acc[hour]) {
        acc[hour] = {
          hour,
          hourDisplay: `${hour.toString().padStart(2, '0')}:00`,
          totalRevenue: 0,
          totalQuantity: 0,
          transactions: 0
        };
      }
      
      acc[hour].totalRevenue += parseFloat(row.Total_Sales || 0);
      acc[hour].totalQuantity += parseFloat(row.Quantity || 0);
      acc[hour].transactions += 1;
      
      return acc;
    }, {});

    const hourlyArray = Object.values(hourlyData).sort((a, b) => a.hour - b.hour);

    // NEW: Add time-series-specific aggregations
    const dailySales = timeSeriesArray.map(day => ({
      date: day.date,
      total_revenue: day.totalRevenue,
      // Add more fields if needed (e.g., from row data)
    }));

    const monthlySales = monthlyArray.map(month => ({
      month_name: month.monthName,
      total_revenue: month.totalRevenue,
      // Add more
    }));

    // Weekly pattern (group by weekday)
    const weeklyPattern = timeSeriesArray.reduce((acc, day) => {
      const weekday = new Date(day.date).toLocaleDateString('en-US', { weekday: 'long' });
      if (!acc[weekday]) acc[weekday] = { weekday, total_revenue: 0 };
      acc[weekday].total_revenue += day.totalRevenue;
      return acc;
    }, {});
    const weeklyPatternArray = Object.values(weeklyPattern);

    // Weekday vs Weekend
    const weekdayWeekend = timeSeriesArray.reduce((acc, day) => {
      const isWeekend = [0, 6].includes(new Date(day.date).getDay()); // Sun=0, Sat=6
      const type = isWeekend ? 'Weekend' : 'Weekday';
      if (!acc[type]) acc[type] = { day_type: type, total_revenue: 0 };
      acc[type].total_revenue += day.totalRevenue;
      return acc;
    }, {});
    const weekdayWeekendArray = Object.values(weekdayWeekend);

    // Seasonal (simplified—expand as needed)
    const seasonalRevenue = monthlyArray.reduce((acc, month) => {
      let season;
      const m = month.month; // 1-12
      if ([2, 3].includes(m)) season = 'Spring';
      else if ([4, 5, 6].includes(m)) season = 'Summer';
      else if ([7, 8, 9].includes(m)) season = 'Rainy';
      else if ([10, 11].includes(m)) season = 'Autumn';
      else season = 'Winter';
      if (!acc[season]) acc[season] = { season, total_revenue: 0 };
      acc[season].total_revenue += month.totalRevenue;
      return acc;
    }, {});
    const seasonalRevenueArray = Object.values(seasonalRevenue);

    // Best/weakest (derived)
    const bestSeason = seasonalRevenueArray.length > 0 ? [seasonalRevenueArray.reduce((a, b) => a.total_revenue > b.total_revenue ? a : b)] : [];
    const weakestSeason = seasonalRevenueArray.length > 0 ? [seasonalRevenueArray.reduce((a, b) => a.total_revenue < b.total_revenue ? a : b)] : [];
    const avgSeasonalRevenue = [{ average_revenue_per_season: seasonalRevenueArray.reduce((sum, s) => sum + s.total_revenue, 0) / seasonalRevenueArray.length }];

    // Quarterly
    const quarterlyRevenue = monthlyArray.reduce((acc, month) => {
      const q = Math.ceil(month.month / 3).toString();
      if (!acc[q]) acc[q] = { quarter: q, total_revenue: 0 };
      acc[q].total_revenue += month.totalRevenue;
      return acc;
    }, {});
    const quarterlyRevenueArray = Object.values(quarterlyRevenue);

    // Holiday (stub—fetch or compute if you have holiday dates in data)
    const holidayRevenue = []; // Placeholder: Compute if data has holiday flags, else fetch

    return {
      timeSeries: timeSeriesArray,
      monthly: monthlyArray,
      products: productArray,
      shops: shopArray,
      hourly: hourlyArray,
      // NEW: Time-series specifics
      daily_sales: dailySales,
      monthly_sales: monthlySales,
      weekly_pattern: weeklyPatternArray,
      weekday_weekend: weekdayWeekendArray,
      seasonal_revenue: seasonalRevenueArray,
      best_season: bestSeason,
      weakest_season: weakestSeason,
      avg_seasonal_revenue: avgSeasonalRevenue,
      quarterly_revenue: quarterlyRevenueArray,
      holiday_revenue: holidayRevenue, // Will fallback to API if empty
    };
  }, [data]);

  const downloadFullDataset = async () => {
    try {
      setIsProcessing(true);
      
      const requestBody = {
        filters: filters || {},
        export_type: 'all' // Default to full export; can be extended for other types like 'weekends_only'
      };

      const response = await fetch(`${API_BASE}/analysis/full-export`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `full_transaction_export_${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

    } catch (error) {
      console.error('Download failed:', error);
      // Optionally show a toast or alert to the user
      alert('Download failed. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  if (!processedData) {
    return (
      <Card sx={{ 
        bgcolor: theme.palette.mode === 'dark' ? 'rgba(244,67,54,0.1)' : '#ffebee',
        borderRadius: 2,
        p: 2,
        mb: 3
      }}>
        <CardContent>
          <Typography variant="body1" color="error.main">
            No data available for analysis. Please adjust your filters.
          </Typography>
        </CardContent>
      </Card>
    );
  }

  const tabs = [
    { 
      id: 0, 
      label: 'Time-Series Analysis', 
      icon: <Timeline />, 
      content: () => (
        <TimeSeriesAnalysis 
          timeSeriesData={processedData}  
          filters={filters} 
          formatNumber={formatNumber} 
          onDownload={downloadFullDataset}  
        /> 
      ) 
    },
    { 
      id: 1, 
      label: 'Product-Level Analysis', 
      icon: <Category />, 
      content: () => <ProductAnalysis filters={filters} formatNumber={formatNumber} />  // ← UPDATED: Added filters={filters}; removed unused productData
    },
    { 
      id: 2, 
      label: 'Shop/Branch Analysis', 
      icon: <StoreIcon />, 
      content: () => <ShopAnalysis filters={filters} formatNumber={formatNumber} /> 
    },
    { 
      id: 3, 
      label: 'Hourly/Time Analysis', 
      icon: <AccessTime />, 
      content: () => <HourlyAnalysis filters={filters} formatNumber={formatNumber} /> 
    }
  ];

  return (
    <Box sx={{ mt: 4 }}>
      {/* Full Dataset Download Button - Placed above tabs */}
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'flex-end' }}>
        <Button
          variant="outlined"
          onClick={downloadFullDataset}
          disabled={isProcessing}
          startIcon={isProcessing ? <CircularProgress size={20} /> : null}
          sx={{
            borderRadius: 8,
            textTransform: 'none',
            fontWeight: 600,
            mr: 2
          }}
        >
          {isProcessing ? 'Downloading...' : 'Download Full Dataset (CSV)'}
        </Button>
      </Box>

      {/* Tabs */}
      <Box sx={{ 
        borderBottom: 1, 
        borderColor: 'divider', 
        mb: 3,
        bgcolor: theme.palette.background.paper,
        borderRadius: 2,
        p: 1,
        boxShadow: theme.palette.mode === 'dark' 
          ? '0 2px 10px rgba(0,0,0,0.5)' 
          : '0 2px 5px rgba(0,0,0,0.1)'
      }}>
        <Tabs
          value={activeTab}
          onChange={(e, newValue) => setActiveTab(newValue)}
          sx={{
            '& .MuiTabs-indicator': {
              backgroundColor: 'primary.main',
              height: 3
            }
          }}
        >
          {tabs.map(tab => (
            <Tab
              key={tab.id}
              label={tab.label}
              icon={tab.icon}
              iconPosition="start"
              sx={{
                textTransform: 'none',
                fontSize: '1rem',
                fontWeight: 600,
                color: theme.palette.text.primary
              }}
            />
          ))}
        </Tabs>
      </Box>

      {/* Processing Indicator */}
      {isProcessing && (
        <Box sx={{ 
          height: 4, 
          bgcolor: 'rgba(0,0,0,0.1)', 
          overflow: 'hidden', 
          mb: 3,
          borderRadius: 2
        }}>
          <Box sx={{
            height: '100%',
            bgcolor: 'primary.main',
            animation: 'loading 2s ease-in-out infinite',
            width: '30%'
          }} />
        </Box>
      )}

      {/* Content Area */}
      <Card sx={{ 
        minHeight: 500,
        bgcolor: theme.palette.background.paper,
        borderRadius: 2,
        boxShadow: theme.palette.mode === 'dark' 
          ? '0 4px 20px rgba(0,0,0,0.5)' 
          : '0 2px 12px rgba(0,0,0,0.08)',
        p: 3
      }}>
        <CardContent>
          {tabs.find(tab => tab.id === activeTab)?.content()}
        </CardContent>
      </Card>

      <style>{`
        @keyframes loading {
          0% { transform: translateX(-100%); }
          50% { transform: translateX(300%); }
          100% { transform: translateX(-100%); }
        }
      `}</style>
    </Box>
  );
};

export default AnalysisDashboard;