import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000, // 30 seconds
});

// Request interceptor
api.interceptors.request.use(
  (config) => {
    // You can add auth tokens here if needed
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response) {
      // Server responded with error
      console.error('API Error:', error.response.data);
    } else if (error.request) {
      // Request made but no response
      console.error('Network Error:', error.message);
    }
    return Promise.reject(error);
  }
);

// Health check
export const healthCheck = async () => {
  const response = await api.get('/health');
  return response.data;
};

// Analysis endpoints
export const analysisAPI = {
  getData: async (filters) => {
    const params = new URLSearchParams();
    if (filters.concepts) filters.concepts.forEach(c => params.append('concepts', c));
    if (filters.shops) filters.shops.forEach(s => params.append('shops', s));
    if (filters.categories) filters.categories.forEach(c => params.append('categories', c));
    if (filters.startDate) params.append('start_date', filters.startDate);
    if (filters.endDate) params.append('end_date', filters.endDate);
    
    const response = await api.get(`/analysis/data?${params.toString()}`);
    return response.data;
  },

  getFilters: async () => {
    const response = await api.get('/analysis/filters');
    return response.data;
  },

  calculateKPIs: async (records) => {
    const response = await api.post('/analysis/kpi', { records });
    return response.data;
  },

  timeSeriesAnalysis: async (records) => {
    const response = await api.post('/analysis/time-series', { records });
    return response.data;
  },

  productAnalysis: async (records) => {
    const response = await api.post('/analysis/products', { records });
    return response.data;
  },

  shopAnalysis: async (records) => {
    const response = await api.post('/analysis/shops', { records });
    return response.data;
  },

  hourlyAnalysis: async (records) => {
    const response = await api.post('/analysis/hourly', { records });
    return response.data;
  },

  exportData: async (records) => {
    const response = await api.post('/analysis/export', { records });
    return response.data;
  },
};

// Forecasting endpoints
export const forecastingAPI = {
  getData: async (store, category, product) => {
    const params = new URLSearchParams();
    if (store) params.append('store', store);
    if (category) params.append('category', category);
    if (product) params.append('product', product);
    
    const response = await api.get(`/forecasting/data?${params.toString()}`);
    return response.data;
  },

  getOptions: async () => {
    const response = await api.get('/forecasting/options');
    return response.data;
  },

  generateForecast: async (config) => {
    const response = await api.post('/forecasting/generate', config);
    return response.data;
  },

  getDatabaseInfo: async () => {
    const response = await api.get('/forecasting/database-info');
    return response.data;
  },
};

export default api;