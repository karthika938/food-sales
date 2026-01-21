// src/components/HolidayAnalysis.jsx
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, Spin, Alert } from 'antd';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const HolidayAnalysis = ({ filters = {} }) => {
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchHolidayData = async () => {
      try {
        setLoading(true);
        setError(null);
        const response = await axios.post('/api/analysis/holiday', { filters });
        setData(response.data);
      } catch (err) {
        setError(err.message || 'Failed to fetch holiday data');
      } finally {
        setLoading(false);
      }
    };

    fetchHolidayData();
  }, [filters]);

  if (loading) {
    return (
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: '400px'
      }}>
        <Spin size="large" />
      </div>
    );
  }

  if (error) {
    return (
      <Alert
        message="Error"
        description={error}
        type="error"
        showIcon
        style={{ margin: '20px' }}
      />
    );
  }

  // Aggregate data by holiday_name, summing total_revenue across years/filters
  const aggregatedData = {};
  (data.holiday_comparison || []).forEach(item => {
    const name = item.holiday_name;
    const revenue = parseFloat(item.total_revenue || 0);
    if (!aggregatedData[name]) {
      aggregatedData[name] = { holiday_name: name, total_revenue: 0 };
    }
    aggregatedData[name].total_revenue += revenue;
  });

  // Convert to array and sort by total_revenue descending
  const chartData = Object.values(aggregatedData).sort((a, b) => b.total_revenue - a.total_revenue);

  // Custom tooltip to format revenue
  const CustomTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      return (
        <div style={{
          backgroundColor: 'white',
          padding: '10px',
          border: '1px solid #ccc',
          borderRadius: '5px'
        }}>
          <p style={{ margin: 0, fontWeight: 'bold' }}>{payload[0].payload.holiday_name}</p>
          <p style={{ margin: '5px 0 0 0', color: '#8884d8' }}>
            Revenue: ₹{payload[0].value.toLocaleString()}
          </p>
          {Object.keys(filters).length > 0 && filters.year && Array.isArray(filters.year) && filters.year.length > 1 && (
            <p style={{ margin: '5px 0 0 0', color: '#666', fontSize: '12px' }}>
              (Across {filters.year.length} selected years)
            </p>
          )}
        </div>
      );
    }
    return null;
  };

  return (
    <div style={{ padding: '20px' }}>
      <Card 
        title="Holiday Revenue Analysis" 
        style={{ 
          borderRadius: '8px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
        }}
      >
        {chartData.length > 0 ? (
          <ResponsiveContainer width="100%" height={500}>
            <BarChart 
              data={chartData}
              margin={{ top: 20, right: 30, left: 20, bottom: 100 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis 
                dataKey="holiday_name" 
                angle={-45}
                textAnchor="end"
                height={100}
                tick={{ fontSize: 12 }}
              />
              <YAxis 
                tick={{ fontSize: 12 }}
                tickFormatter={(value) => `₹${(value / 1000).toFixed(0)}K`}
                label={{ value: 'Total Revenue (₹)', angle: -90, position: 'insideLeft' }}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend 
                wrapperStyle={{ paddingTop: '20px' }}
                formatter={() => 'Total Revenue'}
              />
              <Bar 
                dataKey="total_revenue" 
                fill="#1976d2" 
                name="Total Revenue"
                radius={[8, 8, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div style={{
            textAlign: 'center',
            padding: '60px 20px',
            color: '#999'
          }}>
            <p style={{ fontSize: '16px' }}>No holiday data available</p>
            <p style={{ fontSize: '14px' }}>Try adjusting your filters or check if holiday data exists</p>
          </div>
        )}
      </Card>
      
      {/* Summary Statistics */}
      {chartData.length > 0 && (
        <Card 
          title="Summary Statistics" 
          style={{ 
            marginTop: '20px',
            borderRadius: '8px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
          }}
        >
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '20px'
          }}>
            <div style={{
              padding: '15px',
              backgroundColor: '#f0f7ff',
              borderRadius: '8px',
              textAlign: 'center'
            }}>
              <p style={{ margin: 0, color: '#666', fontSize: '14px' }}>Total Holidays</p>
              <p style={{ margin: '8px 0 0 0', fontSize: '28px', fontWeight: 'bold', color: '#1976d2' }}>
                {chartData.length}
              </p>
            </div>
            
            <div style={{
              padding: '15px',
              backgroundColor: '#f0f7ff',
              borderRadius: '8px',
              textAlign: 'center'
            }}>
              <p style={{ margin: 0, color: '#666', fontSize: '14px' }}>Total Revenue</p>
              <p style={{ margin: '8px 0 0 0', fontSize: '28px', fontWeight: 'bold', color: '#1976d2' }}>
                ₹{chartData.reduce((sum, item) => sum + item.total_revenue, 0).toLocaleString()}
              </p>
            </div>
            
            <div style={{
              padding: '15px',
              backgroundColor: '#e8f5e9',
              borderRadius: '8px',
              textAlign: 'center'
            }}>
              <p style={{ margin: 0, color: '#666', fontSize: '14px' }}>Top Holiday</p>
              <p style={{ margin: '8px 0 0 0', fontSize: '18px', fontWeight: 'bold', color: '#4caf50' }}>
                {chartData[0].holiday_name}
              </p>
            </div>
            
            <div style={{
              padding: '15px',
              backgroundColor: '#e8f5e9',
              borderRadius: '8px',
              textAlign: 'center'
            }}>
              <p style={{ margin: 0, color: '#666', fontSize: '14px' }}>Top Revenue</p>
              <p style={{ margin: '8px 0 0 0', fontSize: '28px', fontWeight: 'bold', color: '#4caf50' }}>
                ₹{Math.max(...chartData.map(item => item.total_revenue)).toLocaleString()}
              </p>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
};

export default HolidayAnalysis;