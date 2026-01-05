'use strict';

const blockchainService = require('../services/blockchain.service');
const websocketService = require('../services/websocket.service');
const logger = require('../utils/logger');

class SimulatorController {
    constructor() {
        this.isRunning = false;
        this.simulationInterval = null;
        this.simulationStats = {
            totalEvents: 0,
            parkingEvents: 0,
            chargingEvents: 0,
            startTime: null,
            endTime: null
        };
        this.config = {
            eventsPerSecond: 1,
            parkingProbability: 0.7,    // 70% parking, 30% charging
            reserveProbability: 0.3,    // 30% reserve, 40% occupy, 30% liberate
            occupyProbability: 0.4,
            liberateProbability: 0.3,
            chargingStartProbability: 0.5,
            chargingStopProbability: 0.5
        };
        
        // Track active reservations and sessions for proper state management
        this.activeReservations = new Map(); // spotId -> { reservationId, userId }
        this.occupiedSpots = new Map();      // spotId -> { userId, vehicleId }
        this.activeChargingSessions = new Map(); // stationId -> { sessionId, userId }
        
        // Track pending transactions to prevent concurrent operations on same resource
        this.pendingSpots = new Set();      // spots with in-flight transactions
        this.pendingStations = new Set();   // stations with in-flight transactions
    }

    /**
     * GET /api/simulator/status
     * Get simulator status
     */
    async getStatus(req, res) {
        try {
            res.json({
                success: true,
                data: {
                    isRunning: this.isRunning,
                    config: this.config,
                    stats: this.simulationStats,
                    uptime: this.simulationStats.startTime 
                        ? (Date.now() - new Date(this.simulationStats.startTime).getTime()) / 1000
                        : 0
                }
            });
        } catch (error) {
            logger.error('Error getting simulator status:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * POST /api/simulator/start
     * Start the simulator
     */
    async start(req, res) {
        try {
            if (this.isRunning) {
                return res.status(400).json({
                    success: false,
                    error: 'Simulator is already running'
                });
            }

            const { eventsPerSecond, parkingProbability, duration } = req.body;
            
            if (eventsPerSecond) this.config.eventsPerSecond = Math.min(eventsPerSecond, 50);
            if (parkingProbability) this.config.parkingProbability = parkingProbability;

            // Reset stats
            this.simulationStats = {
                totalEvents: 0,
                parkingEvents: 0,
                chargingEvents: 0,
                startTime: new Date().toISOString(),
                endTime: null
            };

            this.isRunning = true;
            
            // Start simulation loop
            const intervalMs = 1000 / this.config.eventsPerSecond;
            this.simulationInterval = setInterval(() => this.generateEvent(), intervalMs);

            // Auto-stop after duration (if specified)
            if (duration && duration > 0) {
                setTimeout(() => this.stopSimulation(), duration * 1000);
            }

            // Broadcast simulator started
            websocketService.broadcast({
                type: 'simulator.started',
                data: {
                    config: this.config,
                    startTime: this.simulationStats.startTime
                },
                timestamp: new Date().toISOString()
            });

            logger.info('Simulator started', { config: this.config });

            res.json({
                success: true,
                message: 'Simulator started',
                data: {
                    config: this.config,
                    stats: this.simulationStats
                }
            });
        } catch (error) {
            logger.error('Error starting simulator:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * POST /api/simulator/stop
     * Stop the simulator
     */
    async stop(req, res) {
        try {
            if (!this.isRunning) {
                return res.status(400).json({
                    success: false,
                    error: 'Simulator is not running'
                });
            }

            this.stopSimulation();

            res.json({
                success: true,
                message: 'Simulator stopped',
                data: {
                    stats: this.simulationStats
                }
            });
        } catch (error) {
            logger.error('Error stopping simulator:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * POST /api/simulator/config
     * Update simulator configuration
     */
    async updateConfig(req, res) {
        try {
            const { 
                eventsPerSecond, 
                parkingProbability,
                reserveProbability,
                occupyProbability,
                liberateProbability
            } = req.body;

            if (eventsPerSecond !== undefined) this.config.eventsPerSecond = Math.max(0.1, Math.min(eventsPerSecond, 50));
            if (parkingProbability !== undefined) this.config.parkingProbability = parkingProbability;
            if (reserveProbability !== undefined) this.config.reserveProbability = reserveProbability;
            if (occupyProbability !== undefined) this.config.occupyProbability = occupyProbability;
            if (liberateProbability !== undefined) this.config.liberateProbability = liberateProbability;

            // If running, restart with new config
            if (this.isRunning) {
                clearInterval(this.simulationInterval);
                const intervalMs = 1000 / this.config.eventsPerSecond;
                this.simulationInterval = setInterval(() => this.generateEvent(), intervalMs);
            }

            // Broadcast config update
            websocketService.broadcast({
                type: 'simulator.configUpdated',
                data: this.config,
                timestamp: new Date().toISOString()
            });

            res.json({
                success: true,
                data: this.config
            });
        } catch (error) {
            logger.error('Error updating simulator config:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * POST /api/simulator/burst
     * Generate a burst of events for load testing
     */
    async generateBurst(req, res) {
        try {
            const { count = 10, type = 'mixed' } = req.body;
            const maxCount = 100;
            const eventCount = Math.min(count, maxCount);
            
            const results = [];
            
            for (let i = 0; i < eventCount; i++) {
                const result = await this.generateSingleEvent(type);
                results.push(result);
                
                // Small delay to prevent overwhelming
                await new Promise(resolve => setTimeout(resolve, 10));
            }

            const successful = results.filter(r => r.success).length;
            
            // Broadcast burst completed
            websocketService.broadcast({
                type: 'simulator.burstCompleted',
                data: {
                    total: eventCount,
                    successful,
                    failed: eventCount - successful
                },
                timestamp: new Date().toISOString()
            });

            res.json({
                success: true,
                data: {
                    requested: count,
                    executed: eventCount,
                    successful,
                    failed: eventCount - successful,
                    results: results.slice(0, 10) // Return first 10 for reference
                }
            });
        } catch (error) {
            logger.error('Error generating burst:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * GET /api/simulator/stats
     * Get detailed simulation statistics
     */
    async getStats(req, res) {
        try {
            const metrics = blockchainService.getMetrics();
            
            res.json({
                success: true,
                data: {
                    simulator: this.simulationStats,
                    blockchain: {
                        totalTransactions: metrics.totalTransactions,
                        successfulTransactions: metrics.successfulTransactions,
                        failedTransactions: metrics.failedTransactions,
                        tps: metrics.tps,
                        averageLatency: metrics.averageLatency
                    },
                    config: this.config,
                    isRunning: this.isRunning
                }
            });
        } catch (error) {
            logger.error('Error getting simulator stats:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * POST /api/simulator/reset
     * Reset simulator stats
     */
    async resetStats(req, res) {
        try {
            this.simulationStats = {
                totalEvents: 0,
                parkingEvents: 0,
                chargingEvents: 0,
                startTime: null,
                endTime: null
            };

            // CRITICAL: Clear in-memory state
            this.activeReservations.clear();
            this.occupiedSpots.clear();
            this.activeChargingSessions.clear();
            this.pendingSpots.clear();
            this.pendingStations.clear();

            // Re-sync in-memory state from ledger to avoid stale collisions
            try {
                const spotsRaw = await blockchainService.getAllParkingSpots();
                const spots = typeof spotsRaw === 'string' ? JSON.parse(spotsRaw) : spotsRaw;

                spots.forEach((spot) => {
                    if (spot.status === 'RESERVED' && spot.currentReservation) {
                        this.activeReservations.set(spot.spotId, {
                            reservationId: spot.currentReservation.reservationId,
                            userId: spot.currentReservation.userId
                        });
                    }
                    if (spot.status === 'OCCUPIED' && spot.currentOccupant) {
                        this.occupiedSpots.set(spot.spotId, {
                            userId: spot.currentOccupant.userId,
                            vehicleId: spot.currentOccupant.vehicleId || 'UNKNOWN'
                        });
                    }
                });
            } catch (err) {
                logger.warn('Could not resync parking spots from ledger:', err.message);
            }

            try {
                const stationsRaw = await blockchainService.getAllChargingStations();
                const stations = typeof stationsRaw === 'string' ? JSON.parse(stationsRaw) : stationsRaw;

                stations.forEach((station) => {
                    if (station.status === 'IN_USE' && station.currentSession) {
                        this.activeChargingSessions.set(station.stationId, {
                            sessionId: station.currentSession.sessionId,
                            userId: station.currentSession.userId
                        });
                    }
                });
            } catch (err) {
                logger.warn('Could not resync charging stations from ledger:', err.message);
            }

            res.json({
                success: true,
                message: 'Simulator stats reset',
                data: this.simulationStats
            });
        } catch (error) {
            logger.error('Error resetting simulator stats:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // Internal methods
    stopSimulation() {
        if (this.simulationInterval) {
            clearInterval(this.simulationInterval);
            this.simulationInterval = null;
        }
        this.isRunning = false;
        this.simulationStats.endTime = new Date().toISOString();

        // Broadcast simulator stopped
        websocketService.broadcast({
            type: 'simulator.stopped',
            data: this.simulationStats,
            timestamp: new Date().toISOString()
        });

        logger.info('Simulator stopped', { stats: this.simulationStats });
    }

    async generateEvent() {
        try {
            const isParking = Math.random() < this.config.parkingProbability;
            const result = await this.generateSingleEvent(isParking ? 'parking' : 'charging');
            
            this.simulationStats.totalEvents++;
            if (isParking) {
                this.simulationStats.parkingEvents++;
            } else {
                this.simulationStats.chargingEvents++;
            }
        } catch (error) {
            logger.error('Error generating event:', error);
        }
    }

    async generateSingleEvent(type) {
        try {
            if (type === 'parking' || type === 'mixed' && Math.random() < this.config.parkingProbability) {
                return await this.generateParkingEvent();
            } else {
                return await this.generateChargingEvent();
            }
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    async generateParkingEvent() {
        const zones = ['A', 'B', 'C', 'D'];
        const zone = zones[Math.floor(Math.random() * zones.length)];
        const spotNum = Math.floor(Math.random() * 25) + 1;
        const spotId = `SPOT_${zone}_${spotNum}`;
        const userId = `USER_${Math.floor(Math.random() * 1000)}`;
        const vehicleId = `VEH_${userId}_${Math.floor(Math.random() * 100)}`;

        // Skip if there's already a pending transaction on this spot
        if (this.pendingSpots.has(spotId)) {
            return { success: false, action: 'skipped', spotId, error: 'Transaction pending' };
        }

        let action, result;

        // Check current state of spot to decide action
        const hasReservation = this.activeReservations.has(spotId);
        const isOccupied = this.occupiedSpots.has(spotId);

        // Mark spot as having a pending transaction
        this.pendingSpots.add(spotId);

        try {
            if (isOccupied) {
                // Spot is occupied - try to liberate
                action = 'liberate';
                const occupant = this.occupiedSpots.get(spotId);
                result = await blockchainService.submitTransaction('parkingContract', 'liberateSpot', [
                    spotId,
                    occupant.userId
                ]);
                if (result.success) {
                    this.occupiedSpots.delete(spotId);
                }
            } else if (hasReservation) {
                // Spot is reserved - try to occupy
                action = 'occupy';
                const reservation = this.activeReservations.get(spotId);
                result = await blockchainService.submitTransaction('parkingContract', 'occupySpot', [
                    reservation.reservationId,
                    vehicleId
                ]);
                if (result.success) {
                    this.activeReservations.delete(spotId);
                    this.occupiedSpots.set(spotId, { userId: reservation.userId, vehicleId });
                }
            } else {
                // Spot is available - try to reserve
                action = 'reserve';
                const durationMinutes = String(Math.floor(Math.random() * 120) + 30); // 30-150 minutes
                const paymentMethod = ['CREDIT_CARD', 'MOBILE_PAY', 'CASH'][Math.floor(Math.random() * 3)];
                
                result = await blockchainService.submitTransaction('parkingContract', 'reserveSpot', [
                    userId,
                    spotId,
                    durationMinutes,
                    paymentMethod
                ]);
                
                if (result.success && result.data) {
                    try {
                        const resData = typeof result.data === 'string' ? JSON.parse(result.data) : result.data;
                        this.activeReservations.set(spotId, {
                            reservationId: resData.reservationId,
                            userId
                        });
                    } catch (e) {
                        logger.warn('Could not parse reservation result:', e);
                    }
                }
            }
        } finally {
            // Always remove from pending, even if transaction failed
            this.pendingSpots.delete(spotId);
        }

        // Broadcast event
        websocketService.broadcast({
            type: 'simulator.parkingEvent',
            data: {
                action,
                spotId,
                userId,
                success: result.success,
                latency: result.latency,
                error: result.error
            },
            timestamp: new Date().toISOString()
        });

        return { success: result.success, action, spotId, latency: result.latency };
    }

    async generateChargingEvent() {
        const zones = ['A', 'B', 'C', 'D'];
        const zone = zones[Math.floor(Math.random() * zones.length)];
        const stationNum = Math.floor(Math.random() * 12) + 1;
        const stationId = `STATION_${zone}_${stationNum}`;
        const userId = `USER_${Math.floor(Math.random() * 1000)}`;
        const vehicleId = `EV_${userId}_${Math.floor(Math.random() * 100)}`;

        let action, result;

        // Skip if station already has a pending transaction
        if (this.pendingStations.has(stationId)) {
            return { success: false, action: 'skipped', stationId, error: 'Transaction pending' };
        }

        // Check current state of station
        const hasActiveSession = this.activeChargingSessions.has(stationId);

        // Mark station as having a pending transaction
        this.pendingStations.add(stationId);

        try {
            if (hasActiveSession) {
                // Station has active session - try to stop
                action = 'stop';
                const session = this.activeChargingSessions.get(stationId);
                const finalKwh = String((Math.random() * 50 + 10).toFixed(2)); // 10-60 kWh
                
                result = await blockchainService.submitTransaction('chargingContract', 'stopCharging', [
                    session.sessionId,
                    finalKwh
                ]);
                
                if (result.success) {
                    this.activeChargingSessions.delete(stationId);
                }
            } else {
                // Station is available - try to start
                action = 'start';
                const targetKwh = String((Math.random() * 60 + 20).toFixed(2)); // 20-80 kWh
                const paymentMethod = ['CREDIT_CARD', 'MOBILE_PAY', 'RFID'][Math.floor(Math.random() * 3)];
                
                result = await blockchainService.submitTransaction('chargingContract', 'startCharging', [
                    userId,
                    stationId,
                    vehicleId,
                    targetKwh,
                    paymentMethod
                ]);
                
                if (result.success && result.data) {
                    try {
                        const sessionData = typeof result.data === 'string' ? JSON.parse(result.data) : result.data;
                        this.activeChargingSessions.set(stationId, {
                            sessionId: sessionData.sessionId,
                            userId
                        });
                    } catch (e) {
                        logger.warn('Could not parse charging session result:', e);
                    }
                }
            }
        } finally {
            // Always remove from pending, even if transaction failed
            this.pendingStations.delete(stationId);
        }

        // Broadcast event
        websocketService.broadcast({
            type: 'simulator.chargingEvent',
            data: {
                action,
                stationId,
                userId,
                success: result.success,
                latency: result.latency,
                error: result.error
            },
            timestamp: new Date().toISOString()
        });

        return { success: result.success, action, stationId, latency: result.latency };
    }
}

module.exports = new SimulatorController();
