'use strict';

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const WebSocket = require('ws');
const axios = require('axios');
const PredictionEngine = require('./prediction-engine');
const RecommendationEngine = require('./recommendation-engine');
// const ExperimentAnalyzer = require('./experiment-analyzer');

const app = express();
const PORT = process.env.PORT || 3002;
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3000';
const WS_URL = process.env.WS_URL || 'ws://localhost:3001';

// Middleware
app.use(cors());
app.use(express.json());

// Initialize engines
const predictionEngine = new PredictionEngine();
const recommendationEngine = new RecommendationEngine();
// const experimentAnalyzer = new ExperimentAnalyzer();

// WebSocket connection to backend
let ws;
let reconnectInterval;

function connectWebSocket() {
    console.log('Connecting to WebSocket:', WS_URL);
    
    ws = new WebSocket(WS_URL);
    
    ws.on('open', () => {
        console.log('✅ Connected to backend WebSocket');
        if (reconnectInterval) {
            clearInterval(reconnectInterval);
            reconnectInterval = null;
        }
    });
    
    ws.on('message', (data) => {
        try {
            const message = JSON.parse(data);
            handleMessage(message);
        } catch (error) {
            console.error('Error parsing message:', error);
        }
    });
    
    ws.on('close', () => {
        console.log('WebSocket disconnected, attempting reconnect...');
        if (!reconnectInterval) {
            reconnectInterval = setInterval(connectWebSocket, 5000);
        }
    });
    
    ws.on('error', (error) => {
        console.error('WebSocket error:', error.message);
    });
}

function handleMessage(message) {
    const { type, data, timestamp } = message;
    
    // Feed data to prediction engine
    if (type === 'metrics.update') {
        predictionEngine.addMetricsData(data);
    }
    
    if (type.includes('parking') || type.includes('charging')) {
        predictionEngine.addEventData({ type, data, timestamp });
    }
}

// API Endpoints

// Health check
app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        service: 'AI Agent',
        connected: ws?.readyState === WebSocket.OPEN
    });
});

// Get parking availability prediction
app.get('/api/predictions/parking', async (req, res) => {
    try {
        const { zone, time } = req.query;
        const prediction = await predictionEngine.predictParkingAvailability(zone, time);
        res.json({
            success: true,
            data: prediction
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get performance prediction
app.get('/api/predictions/performance', async (req, res) => {
    try {
        const { tps } = req.query;
        const prediction = await predictionEngine.predictPerformance(parseFloat(tps));
        res.json({
            success: true,
            data: prediction
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get blockchain config recommendation
app.get('/api/recommendations/blockchain', async (req, res) => {
    try {
        const { targetTps, maxLatency } = req.query;
        const recommendation = await recommendationEngine.recommendBlockchainConfig({
            targetTps: parseFloat(targetTps) || 10,
            maxLatency: parseFloat(maxLatency) || 500
        });
        res.json({
            success: true,
            data: recommendation
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get optimal parking spot recommendation
app.get('/api/recommendations/parking', async (req, res) => {
    try {
        // Fetch current parking data
        const response = await axios.get(`${BACKEND_URL}/api/parking/spots`);
        const spots = response.data.data || [];
        const recommendation = await recommendationEngine.recommendParkingSpot(spots);
        res.json({
            success: true,
            data: recommendation
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Experiment analysis - DISABLED
// app.post('/api/analysis/experiment', ...) 

// Get insights from collected data
app.get('/api/insights', async (req, res) => {
    try {
        const realtimeInsights = predictionEngine.generateInsights();
        
        res.json({
            success: true,
            data: realtimeInsights
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================
// EXPERIMENT ENDPOINTS - DISABLED
// ============================================

// Health check// Start server
app.listen(PORT, () => {
    console.log(`🤖 AI Agent running on port ${PORT}`);
    console.log('');
    console.log('📡 API Endpoints:');
    console.log(`   - Health:          http://localhost:${PORT}/health`);
    console.log(`   - Predictions:     http://localhost:${PORT}/api/predictions/*`);
    console.log(`   - Recommendations: http://localhost:${PORT}/api/recommendations/*`);
    console.log(`   - Analysis:        http://localhost:${PORT}/api/analysis/*`);
    console.log(`   - Insights:        http://localhost:${PORT}/api/insights`);
    console.log('');
    
    // Connect to backend WebSocket
    connectWebSocket();
});

module.exports = app;
