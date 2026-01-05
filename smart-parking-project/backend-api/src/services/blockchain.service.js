'use strict';

const grpc = require('@grpc/grpc-js');
const { connect, signers } = require('@hyperledger/fabric-gateway');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const config = require('../config');
const logger = require('../utils/logger');
const EventEmitter = require('events');

/**
 * Safely parse Fabric transaction result
 * Handles Uint8Array, Buffer, and string inputs
 * Extracts valid JSON from potentially malformed responses
 */
function safeParseResult(result, defaultValue = {}) {
    if (!result) return defaultValue;

    try {
        // Convert to string if needed
        let str;
        if (result instanceof Uint8Array || Buffer.isBuffer(result)) {
            str = Buffer.from(result).toString('utf8');
        } else if (typeof result === 'string') {
            str = result;
        } else if (typeof result.toString === 'function') {
            str = result.toString('utf8');
        } else {
            return defaultValue;
        }

        // Trim whitespace
        str = str.trim();

        if (!str || str.length === 0) {
            return defaultValue;
        }

        // Find JSON boundaries - look for { or [ at start
        let jsonStart = -1;
        let jsonEnd = -1;

        for (let i = 0; i < str.length; i++) {
            if (str[i] === '{' || str[i] === '[') {
                jsonStart = i;
                break;
            }
        }

        if (jsonStart === -1) {
            // No JSON structure found, return as string
            return str;
        }

        // Find matching end bracket
        const isArray = str[jsonStart] === '[';
        const openBracket = isArray ? '[' : '{';
        const closeBracket = isArray ? ']' : '}';
        let depth = 0;
        let inString = false;
        let escapeNext = false;

        for (let i = jsonStart; i < str.length; i++) {
            const char = str[i];

            if (escapeNext) {
                escapeNext = false;
                continue;
            }

            if (char === '\\') {
                escapeNext = true;
                continue;
            }

            if (char === '"') {
                inString = !inString;
                continue;
            }

            if (!inString) {
                if (char === openBracket) depth++;
                else if (char === closeBracket) {
                    depth--;
                    if (depth === 0) {
                        jsonEnd = i;
                        break;
                    }
                }
            }
        }

        if (jsonEnd === -1) {
            // Couldn't find end, try parsing anyway
            jsonEnd = str.length - 1;
        }

        const jsonStr = str.substring(jsonStart, jsonEnd + 1);
        return JSON.parse(jsonStr);

    } catch (err) {
        logger.warn(`safeParseResult failed: ${err.message}`);
        return defaultValue;
    }
}

class BlockchainService extends EventEmitter {
    constructor() {
        super();
        this.gateway = null;
        this.client = null;
        this.parkingContract = null;
        this.chargingContract = null;
        this.connected = false;

        // Transaction queue for sequential processing
        this.transactionQueue = [];
        this.isProcessingQueue = false;

        // Metrics for experimentation
        this.metrics = {
            totalTransactions: 0,
            successfulTransactions: 0,
            failedTransactions: 0,
            transactionLatencies: [],
            blocksCreated: 0,
            lastBlockTime: null,
            tpsHistory: [],
            latencyHistory: []
        };

        // Start metrics collection
        this.startMetricsCollection();
    }

    async connect() {
        try {
            logger.info('Connecting to Fabric network...');

            const networkPath = config.fabric.networkPath;
            const cryptoPath = path.join(networkPath, config.fabric.cryptoPath);

            // Load credentials
            const certPath = path.join(cryptoPath, config.fabric.certDirectoryPath);
            const keyPath = path.join(cryptoPath, config.fabric.keyDirectoryPath);
            const tlsCertPath = path.join(cryptoPath, config.fabric.tlsCertPath);

            // Get certificate
            const certFiles = fs.readdirSync(certPath);
            const cert = fs.readFileSync(path.join(certPath, certFiles[0]));

            // Get private key
            const keyFiles = fs.readdirSync(keyPath);
            const key = fs.readFileSync(path.join(keyPath, keyFiles[0]));

            // Get TLS certificate
            const tlsCert = fs.readFileSync(tlsCertPath);

            // Create gRPC client
            const tlsCredentials = grpc.credentials.createSsl(tlsCert);
            this.client = new grpc.Client(
                config.fabric.peerEndpoint,
                tlsCredentials,
                {
                    'grpc.ssl_target_name_override': config.fabric.peerHostAlias,
                    'grpc.default_authority': config.fabric.peerHostAlias
                }
            );

            // Create identity and signer
            const identity = {
                mspId: config.fabric.mspId,
                credentials: cert
            };

            const privateKey = crypto.createPrivateKey(key);
            const signer = signers.newPrivateKeySigner(privateKey);

            // Connect to gateway with increased timeouts for high-load scenarios
            this.gateway = connect({
                client: this.client,
                identity,
                signer,
                evaluateOptions: () => ({ deadline: Date.now() + 60000 }),   // 60s for queries
                endorseOptions: () => ({ deadline: Date.now() + 120000 }),  // 120s for endorsement
                submitOptions: () => ({ deadline: Date.now() + 120000 }),   // 120s for submit
                commitStatusOptions: () => ({ deadline: Date.now() + 300000 }) // 5min for commit
            });

            // Get network and contracts
            const network = this.gateway.getNetwork(config.fabric.channelName);
            this.parkingContract = network.getContract(config.fabric.parkingChaincode);
            this.chargingContract = network.getContract(config.fabric.chargingChaincode);

            this.connected = true;
            logger.info('Successfully connected to Fabric network');

            // Start listening for events
            this.startEventListening(network);

            return true;
        } catch (error) {
            logger.error('Failed to connect to Fabric network:', error);
            this.connected = false;
            throw error;
        }
    }

    async startEventListening(network) {
        try {
            // Listen for block events
            const blockEvents = await network.getBlockEvents();

            (async () => {
                for await (const event of blockEvents) {
                    this.metrics.blocksCreated++;
                    this.metrics.lastBlockTime = new Date();

                    const blockData = {
                        blockNumber: event.blockNumber.toString(),
                        transactionCount: event.blockData?.data?.data?.length || 0,
                        timestamp: new Date().toISOString()
                    };

                    logger.info(`New block: ${blockData.blockNumber} with ${blockData.transactionCount} transactions`);
                    this.emit('block', blockData);
                }
            })();

            logger.info('Started listening for block events');
        } catch (error) {
            logger.warn('Could not start event listening:', error.message);
        }
    }

    startMetricsCollection() {
        // Calculate TPS every second
        setInterval(() => {
            const now = Date.now();
            const oneSecondAgo = now - 1000;

            // Count transactions in the last second
            const recentLatencies = this.metrics.transactionLatencies.filter(
                t => t.timestamp > oneSecondAgo
            );

            const tps = recentLatencies.length;
            const avgLatency = recentLatencies.length > 0
                ? recentLatencies.reduce((sum, t) => sum + t.latency, 0) / recentLatencies.length
                : 0;

            this.metrics.tpsHistory.push({
                timestamp: now,
                tps,
                avgLatency
            });

            // Keep only last 5 minutes of history
            const fiveMinutesAgo = now - 300000;
            this.metrics.tpsHistory = this.metrics.tpsHistory.filter(
                t => t.timestamp > fiveMinutesAgo
            );
            this.metrics.transactionLatencies = this.metrics.transactionLatencies.filter(
                t => t.timestamp > fiveMinutesAgo
            );

            // Emit metrics update
            this.emit('metrics', this.getMetrics());
        }, 1000);
    }

    async executeTransaction(contract, functionName, ...args) {
        const startTime = Date.now();

        try {
            this.metrics.totalTransactions++;

            const result = await contract.submitTransaction(functionName, ...args);

            const latency = Date.now() - startTime;
            this.metrics.successfulTransactions++;
            this.metrics.transactionLatencies.push({
                timestamp: Date.now(),
                latency,
                function: functionName
            });

            this.emit('transaction', {
                type: 'submit',
                function: functionName,
                status: 'success',
                latency,
                timestamp: new Date().toISOString()
            });

            return safeParseResult(result, {});
        } catch (error) {
            this.metrics.failedTransactions++;

            this.emit('transaction', {
                type: 'submit',
                function: functionName,
                status: 'failed',
                error: error.message,
                timestamp: new Date().toISOString()
            });

            throw error;
        }
    }

    /**
     * Generic submit transaction method for simulator
     * Uses queuing to prevent gRPC stream overwhelming
     * @param {string} contractName - 'parkingContract' or 'chargingContract'
     * @param {string} functionName - The function to call
     * @param {Array} args - Arguments for the function
     */
    async submitTransaction(contractName, functionName, args = []) {
        return new Promise((resolve, reject) => {
            // Add to queue
            this.transactionQueue.push({
                contractName,
                functionName,
                args,
                resolve,
                reject,
                startTime: Date.now()
            });

            // Process queue if not already processing
            this.processTransactionQueue();
        });
    }

    async processTransactionQueue() {
        if (this.isProcessingQueue || this.transactionQueue.length === 0) {
            return;
        }

        this.isProcessingQueue = true;

        while (this.transactionQueue.length > 0) {
            const tx = this.transactionQueue.shift();
            const { contractName, functionName, args, resolve, reject, startTime } = tx;

            try {
                // Get the right contract
                const contract = contractName === 'chargingContract'
                    ? this.chargingContract
                    : this.parkingContract;

                if (!contract) {
                    throw new Error(`Contract ${contractName} not initialized. Is blockchain connected?`);
                }

                this.metrics.totalTransactions++;

                const result = await contract.submitTransaction(functionName, ...args);

                const latency = Date.now() - startTime;
                this.metrics.successfulTransactions++;
                this.metrics.transactionLatencies.push({
                    timestamp: Date.now(),
                    latency,
                    function: functionName
                });

                this.emit('transaction', {
                    type: 'submit',
                    contract: contractName,
                    function: functionName,
                    status: 'success',
                    latency,
                    timestamp: new Date().toISOString()
                });

                logger.debug(`TX ${contractName}.${functionName} completed in ${latency}ms`);

                resolve({
                    success: true,
                    latency,
                    data: safeParseResult(result, {})
                });

                // Small delay between transactions to prevent gRPC overwhelming
                await new Promise(r => setTimeout(r, 50));

            } catch (error) {
                const latency = Date.now() - startTime;
                this.metrics.failedTransactions++;

                this.emit('transaction', {
                    type: 'submit',
                    contract: contractName,
                    function: functionName,
                    status: 'failed',
                    error: error.message,
                    latency,
                    timestamp: new Date().toISOString()
                });

                logger.error(`TX ${contractName}.${functionName} failed: ${error.message}`);

                resolve({
                    success: false,
                    latency,
                    error: error.message
                });
            }
        }

        this.isProcessingQueue = false;
    }

    async evaluateTransaction(contract, functionName, ...args) {
        const startTime = Date.now();

        // Handle case where contract is passed as string name
        let actualContract = contract;
        if (typeof contract === 'string') {
            actualContract = contract === 'chargingContract' ? this.chargingContract : this.parkingContract;
        }

        try {
            const result = await actualContract.evaluateTransaction(functionName, ...args);

            const latency = Date.now() - startTime;

            this.emit('transaction', {
                type: 'query',
                function: functionName,
                status: 'success',
                latency,
                timestamp: new Date().toISOString()
            });

            // Use safe parser for all results
            return safeParseResult(result, []);
        } catch (error) {
            this.emit('transaction', {
                type: 'query',
                function: functionName,
                status: 'failed',
                error: error.message,
                timestamp: new Date().toISOString()
            });

            throw error;
        }
    }

    // ==================== PARKING OPERATIONS ====================

    async getAllParkingSpots() {
        return this.evaluateTransaction(this.parkingContract, 'getAllSpots');
    }

    async getParkingSpot(spotId) {
        return this.evaluateTransaction(this.parkingContract, 'getSpot', spotId);
    }

    async queryAvailableSpots(zone = '', features = '') {
        return this.evaluateTransaction(this.parkingContract, 'queryAvailableSpots', zone, features);
    }

    async reserveSpot(userId, spotId, duration, paymentMethod) {
        return this.executeTransaction(
            this.parkingContract,
            'reserveSpot',
            userId,
            spotId,
            duration.toString(),
            paymentMethod
        );
    }

    // vehicleType: 'EV' or 'NORMAL' - encoded in vehicleInfo JSON for chaincode
    async occupySpot(reservationId, vehicleId, vehicleType = 'NORMAL') {
        // Encode vehicleId and vehicleType as JSON string for chaincode
        const vehicleInfo = JSON.stringify({
            vehicleId: vehicleId,
            vehicleType: vehicleType.toUpperCase()
        });
        return this.executeTransaction(
            this.parkingContract,
            'occupySpot',
            reservationId,
            vehicleInfo
        );
    }

    async liberateSpot(spotId, userId) {
        return this.executeTransaction(
            this.parkingContract,
            'liberateSpot',
            spotId,
            userId
        );
    }

    async markMalGare(spotId, agentId, photoUrl, description) {
        return this.executeTransaction(
            this.parkingContract,
            'markMalGare',
            spotId,
            agentId,
            photoUrl,
            description
        );
    }

    async getZoneStats() {
        return this.evaluateTransaction(this.parkingContract, 'getZoneStats');
    }

    // ==================== CHARGING OPERATIONS ====================

    async getAllChargingStations() {
        return this.evaluateTransaction(this.chargingContract, 'getAllStations');
    }

    async getChargingStation(stationId) {
        return this.evaluateTransaction(this.chargingContract, 'getStation', stationId);
    }

    async queryAvailableStations(zone = '', chargerType = '') {
        return this.evaluateTransaction(this.chargingContract, 'queryAvailableStations', zone, chargerType);
    }

    async startCharging(userId, stationId, vehicleId, targetKwh, paymentMethod) {
        return this.executeTransaction(
            this.chargingContract,
            'startCharging',
            userId,
            stationId,
            vehicleId,
            targetKwh.toString(),
            paymentMethod
        );
    }

    async stopCharging(sessionId, finalKwh = '30') {
        return this.executeTransaction(
            this.chargingContract,
            'stopCharging',
            sessionId,
            finalKwh.toString()
        );
    }

    async getChargingSession(sessionId) {
        return this.evaluateTransaction(this.chargingContract, 'getChargingSession', sessionId);
    }

    async getChargingStats() {
        return this.evaluateTransaction(this.chargingContract, 'getChargingStats');
    }

    // ==================== METRICS & EXPERIMENTATION ====================

    getMetrics() {
        const now = Date.now();
        const lastMinute = this.metrics.tpsHistory.filter(t => t.timestamp > now - 60000);

        const avgTps = lastMinute.length > 0
            ? lastMinute.reduce((sum, t) => sum + t.tps, 0) / lastMinute.length
            : 0;

        const avgLatency = lastMinute.length > 0
            ? lastMinute.reduce((sum, t) => sum + t.avgLatency, 0) / lastMinute.length
            : 0;

        const recentLatencies = this.metrics.transactionLatencies.slice(-100);
        const sortedLatencies = recentLatencies.map(t => t.latency).sort((a, b) => a - b);

        return {
            totalTransactions: this.metrics.totalTransactions,
            successfulTransactions: this.metrics.successfulTransactions,
            failedTransactions: this.metrics.failedTransactions,
            successRate: this.metrics.totalTransactions > 0
                ? parseFloat((this.metrics.successfulTransactions / this.metrics.totalTransactions * 100).toFixed(2))
                : 100,
            blocksCreated: this.metrics.blocksCreated,
            lastBlockTime: this.metrics.lastBlockTime,
            // Standardized names for frontend
            tps: parseFloat(avgTps.toFixed(2)),
            averageLatency: parseFloat(avgLatency.toFixed(2)),
            currentTps: parseFloat(avgTps.toFixed(2)),
            avgLatency: parseFloat(avgLatency.toFixed(2)),
            p50Latency: sortedLatencies.length > 0
                ? sortedLatencies[Math.floor(sortedLatencies.length * 0.5)]
                : 0,
            p95Latency: sortedLatencies.length > 0
                ? sortedLatencies[Math.floor(sortedLatencies.length * 0.95)]
                : 0,
            p99Latency: sortedLatencies.length > 0
                ? sortedLatencies[Math.floor(sortedLatencies.length * 0.99)]
                : 0,
            minLatency: sortedLatencies.length > 0 ? sortedLatencies[0] : 0,
            maxLatency: sortedLatencies.length > 0 ? sortedLatencies[sortedLatencies.length - 1] : 0,
            tpsHistory: this.metrics.tpsHistory.slice(-60), // Last 60 seconds
            uptime: Math.floor(process.uptime()),
            timestamp: new Date().toISOString()
        };
    }

    resetMetrics() {
        this.metrics = {
            totalTransactions: 0,
            successfulTransactions: 0,
            failedTransactions: 0,
            transactionLatencies: [],
            blocksCreated: 0,
            lastBlockTime: null,
            tpsHistory: [],
            latencyHistory: []
        };
        logger.info('Metrics reset');
    }

    isConnected() {
        return this.connected;
    }

    disconnect() {
        if (this.gateway) {
            this.gateway.close();
        }
        if (this.client) {
            this.client.close();
        }
        this.connected = false;
        logger.info('Disconnected from Fabric network');
    }
}

// Singleton instance
const blockchainService = new BlockchainService();

module.exports = blockchainService;
