'use strict';

const blockchainService = require('../services/blockchain.service');
const experimentService = require('../services/experiment.service');
const websocketService = require('../services/websocket.service');
const logger = require('../utils/logger');

class ExperimentController {
    /**
     * GET /api/experiments/metrics
     * Get current blockchain metrics
     */
    async getMetrics(req, res) {
        try {
            const metrics = blockchainService.getMetrics();
            res.json({
                success: true,
                data: metrics
            });
        } catch (error) {
            logger.error('Error getting metrics:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * POST /api/experiments/metrics/reset
     * Reset metrics counters
     */
    async resetMetrics(req, res) {
        try {
            blockchainService.resetMetrics();
            res.json({
                success: true,
                message: 'Metrics reset successfully'
            });
        } catch (error) {
            logger.error('Error resetting metrics:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * GET /api/experiments/config
     * Get current blockchain configuration
     */
    async getConfig(req, res) {
        try {
            const config = await experimentService.getCurrentConfig();
            res.json({
                success: true,
                data: config
            });
        } catch (error) {
            logger.error('Error getting config:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * POST /api/experiments/config
     * Modify blockchain configuration (batch size, timeout, etc.)
     */
    async modifyConfig(req, res) {
        try {
            const { batchTimeout, maxMessageCount, absoluteMaxBytes } = req.body;
            
            const newConfig = await experimentService.modifyBlockchainConfig({
                batchTimeout,
                maxMessageCount,
                absoluteMaxBytes
            });
            
            // Broadcast config change event
            websocketService.broadcast({
                type: 'config.changed',
                data: newConfig,
                timestamp: new Date().toISOString()
            });
            
            res.json({
                success: true,
                data: newConfig,
                message: 'Configuration modified. Note: In simulation mode.'
            });
        } catch (error) {
            logger.error('Error modifying config:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * POST /api/experiments/baseline
     * Record baseline metrics before experiment
     */
    async recordBaseline(req, res) {
        try {
            const currentMetrics = blockchainService.getMetrics();
            const baseline = experimentService.recordBaseline(currentMetrics);
            
            res.json({
                success: true,
                data: baseline,
                message: 'Baseline metrics recorded'
            });
        } catch (error) {
            logger.error('Error recording baseline:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * POST /api/experiments/start
     * Start a new experiment
     */
    async startExperiment(req, res) {
        try {
            const { name, description, blockchainConfig } = req.body;
            
            if (!name) {
                return res.status(400).json({
                    success: false,
                    error: 'Experiment name is required'
                });
            }
            
            // Reset metrics for clean experiment
            blockchainService.resetMetrics();
            
            const experiment = await experimentService.startExperiment({
                name,
                description,
                blockchainConfig
            });
            
            // Broadcast experiment started
            websocketService.broadcast({
                type: 'experiment.started',
                data: experiment,
                timestamp: new Date().toISOString()
            });
            
            res.json({
                success: true,
                data: experiment,
                message: 'Experiment started'
            });
        } catch (error) {
            logger.error('Error starting experiment:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * POST /api/experiments/complete
     * Complete current experiment and record results
     */
    async completeExperiment(req, res) {
        try {
            const currentMetrics = blockchainService.getMetrics();
            const experiment = experimentService.completeExperiment(currentMetrics);
            
            // Broadcast experiment completed
            websocketService.broadcast({
                type: 'experiment.completed',
                data: experiment,
                timestamp: new Date().toISOString()
            });
            
            res.json({
                success: true,
                data: experiment,
                message: 'Experiment completed'
            });
        } catch (error) {
            logger.error('Error completing experiment:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * GET /api/experiments
     * Get all experiments
     */
    async getAllExperiments(req, res) {
        try {
            const experiments = experimentService.getAllExperiments();
            res.json({
                success: true,
                count: experiments.length,
                data: experiments
            });
        } catch (error) {
            logger.error('Error getting experiments:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * GET /api/experiments/:id
     * Get specific experiment
     */
    async getExperiment(req, res) {
        try {
            const { id } = req.params;
            const experiment = experimentService.getExperiment(id);
            
            if (!experiment) {
                return res.status(404).json({
                    success: false,
                    error: 'Experiment not found'
                });
            }
            
            res.json({
                success: true,
                data: experiment
            });
        } catch (error) {
            logger.error('Error getting experiment:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * GET /api/experiments/current
     * Get current running experiment
     */
    async getCurrentExperiment(req, res) {
        try {
            const experiment = experimentService.getCurrentExperiment();
            res.json({
                success: true,
                data: experiment,
                isRunning: experiment !== null
            });
        } catch (error) {
            logger.error('Error getting current experiment:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * POST /api/experiments/:id/export
     * Export experiment results
     */
    async exportExperiment(req, res) {
        try {
            const { id } = req.params;
            const exported = experimentService.exportResults(id);
            
            res.json({
                success: true,
                data: exported
            });
        } catch (error) {
            logger.error('Error exporting experiment:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * DELETE /api/experiments/current
     * Cancel current experiment
     */
    async cancelExperiment(req, res) {
        try {
            const cancelled = experimentService.cancelExperiment();
            
            if (!cancelled) {
                return res.status(404).json({
                    success: false,
                    error: 'No experiment running'
                });
            }
            
            // Broadcast experiment cancelled
            websocketService.broadcast({
                type: 'experiment.cancelled',
                data: cancelled,
                timestamp: new Date().toISOString()
            });
            
            res.json({
                success: true,
                data: cancelled,
                message: 'Experiment cancelled'
            });
        } catch (error) {
            logger.error('Error cancelling experiment:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * GET /api/experiments/results/all
     * Load all saved experiment result JSON files
     */
    async getAllResults(req, res) {
        try {
            const fs = require('fs');
            const path = require('path');
            
            // Try multiple paths for experiments
            const possiblePaths = [
                path.join(__dirname, '../../../experiments'),  // smart-parking-project/experiments
                path.join(__dirname, '../../../../experiment-scripts'),  // experiment-scripts/
            ];
            
            let experimentsDir = null;
            for (const p of possiblePaths) {
                if (fs.existsSync(p)) {
                    const files = fs.readdirSync(p);
                    if (files.some(f => f.startsWith('results_') && f.endsWith('.json'))) {
                        experimentsDir = p;
                        break;
                    }
                }
            }
            
            if (!experimentsDir) {
                return res.json({
                    success: true,
                    count: 0,
                    data: [],
                    message: 'No experiments directory found. Run tests first.'
                });
            }
            
            logger.info(`Loading experiments from: ${experimentsDir}`);
            
            // Results pattern: results_*.json
            const files = fs.readdirSync(experimentsDir);
            const resultFiles = files.filter(f => f.startsWith('results_') && f.endsWith('.json'));
            
            const results = [];
            
            for (const file of resultFiles) {
                try {
                    const filePath = path.join(experimentsDir, file);
                    const content = fs.readFileSync(filePath, 'utf8');
                    const rawData = JSON.parse(content);
                    
                    // Extract config name from filename: results_small_fast.json -> small_fast
                    const configName = file.replace('results_', '').replace('.json', '');
                    
                    // Transform data to expected format for UI
                    const transformedData = {
                        tps: rawData.metrics?.overall?.tps || 0,
                        writeTps: rawData.metrics?.write?.tps || 0,
                        readTps: rawData.metrics?.read?.tps || 0,
                        avgLatency: parseFloat(rawData.metrics?.overall?.avgLatency) || 0,
                        p50Latency: rawData.latency?.p50 || 0,
                        p95Latency: rawData.latency?.p95 || 0,
                        p99Latency: rawData.latency?.p99 || 0,
                        minLatency: rawData.latency?.min || 0,
                        maxLatency: rawData.latency?.max || 0,
                        successRate: parseFloat(rawData.metrics?.overall?.successRate) || 0,
                        totalTransactions: rawData.metrics?.overall?.count || 0,
                        successCount: rawData.metrics?.overall?.successCount || 0,
                        failCount: rawData.metrics?.overall?.failCount || 0,
                        durationSec: rawData.durationSec || 0,
                        batchTimeout: rawData.configDetails?.batchTimeout || 'N/A',
                        maxMessageCount: rawData.configDetails?.maxMessageCount || 0,
                        description: rawData.configDetails?.description || configName,
                        errors: rawData.errors || [],
                        timestamp: rawData.startTime
                    };
                    
                    results.push({
                        config: configName,
                        file: file,
                        data: transformedData,
                        rawData: rawData
                    });
                } catch (err) {
                    logger.warn(`Failed to read result file ${file}:`, err.message);
                }
            }
            
            // Sort by TPS descending (best first)
            results.sort((a, b) => (b.data.tps || 0) - (a.data.tps || 0));
            
            res.json({
                success: true,
                count: results.length,
                data: results,
                source: experimentsDir
            });
        } catch (error) {
            logger.error('Error loading experiment results:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }
}

module.exports = new ExperimentController();
