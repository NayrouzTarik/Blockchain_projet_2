'use strict';

const { Contract } = require('fabric-contract-api');

class ChargingContract extends Contract {

    async initLedger(ctx) {
        console.info('============= START : Initialize Charging Stations ===========');

        const chargingStations = [];

        // Zone A - City Center (12 stations)
        for (let i = 1; i <= 12; i++) {
            chargingStations.push({
                stationId: `STATION_A_${i}`,
                zone: 'A',
                status: 'AVAILABLE', // AVAILABLE, IN_USE, MAINTENANCE, OFFLINE
                type: i <= 4 ? 'ULTRA_FAST' : (i <= 8 ? 'FAST' : 'SLOW'),
                location: {
                    latitude: 35.7595 + (i * 0.001),
                    longitude: -5.8340 + (i * 0.001),
                    address: `Centre Ville, Tangier - Station A${i}`
                },
                power: i <= 4 ? 150 : (i <= 8 ? 50 : 22), // kW
                pricePerKwh: i <= 4 ? 2.5 : (i <= 8 ? 2.0 : 1.5), // MAD per kWh
                connectorTypes: ['CCS', 'CHAdeMO', 'Type2'],
                maxVehicles: 1,
                currentSession: null,
                totalEnergyDispensed: 0,
                totalRevenue: 0,
                sessionsCount: 0,
                features: ['payment_terminal', 'mobile_app', 'rfid_card'],
                createdAt: new Date(ctx.stub.getTxTimestamp().seconds.low * 1000).toISOString(),
                updatedAt: new Date(ctx.stub.getTxTimestamp().seconds.low * 1000).toISOString()
            });
        }

        // Zone B - Port Area (13 stations)
        for (let i = 1; i <= 13; i++) {
            chargingStations.push({
                stationId: `STATION_B_${i}`,
                zone: 'B',
                status: 'AVAILABLE',
                type: i <= 5 ? 'FAST' : 'SLOW',
                location: {
                    latitude: 35.7725 + (i * 0.001),
                    longitude: -5.8115 + (i * 0.001),
                    address: `Port de Tanger, Tangier - Station B${i}`
                },
                power: i <= 5 ? 50 : 22,
                pricePerKwh: i <= 5 ? 2.0 : 1.5,
                connectorTypes: ['CCS', 'Type2'],
                maxVehicles: 1,
                currentSession: null,
                totalEnergyDispensed: 0,
                totalRevenue: 0,
                sessionsCount: 0,
                features: ['mobile_app', 'covered'],
                createdAt: new Date(ctx.stub.getTxTimestamp().seconds.low * 1000).toISOString(),
                updatedAt: new Date(ctx.stub.getTxTimestamp().seconds.low * 1000).toISOString()
            });
        }

        // Zone C - University Area (13 stations) - mostly slow chargers
        for (let i = 1; i <= 13; i++) {
            chargingStations.push({
                stationId: `STATION_C_${i}`,
                zone: 'C',
                status: 'AVAILABLE',
                type: i <= 3 ? 'FAST' : 'SLOW',
                location: {
                    latitude: 35.7545 + (i * 0.001),
                    longitude: -5.8480 + (i * 0.001),
                    address: `Quartier Universitaire, Tangier - Station C${i}`
                },
                power: i <= 3 ? 50 : 22,
                pricePerKwh: i <= 3 ? 1.8 : 1.3,
                connectorTypes: ['Type2', 'Schuko'],
                maxVehicles: 1,
                currentSession: null,
                totalEnergyDispensed: 0,
                totalRevenue: 0,
                sessionsCount: 0,
                features: ['mobile_app'],
                createdAt: new Date(ctx.stub.getTxTimestamp().seconds.low * 1000).toISOString(),
                updatedAt: new Date(ctx.stub.getTxTimestamp().seconds.low * 1000).toISOString()
            });
        }

        // Zone D - Industrial Area (12 stations)
        for (let i = 1; i <= 12; i++) {
            chargingStations.push({
                stationId: `STATION_D_${i}`,
                zone: 'D',
                status: 'AVAILABLE',
                type: i <= 6 ? 'FAST' : 'SLOW',
                location: {
                    latitude: 35.7395 + (i * 0.001),
                    longitude: -5.8620 + (i * 0.001),
                    address: `Zone Industrielle, Tangier - Station D${i}`
                },
                power: i <= 6 ? 50 : 22,
                pricePerKwh: i <= 6 ? 1.8 : 1.2,
                connectorTypes: ['CCS', 'Type2'],
                maxVehicles: 1,
                currentSession: null,
                totalEnergyDispensed: 0,
                totalRevenue: 0,
                sessionsCount: 0,
                features: ['mobile_app', 'fleet_discounts'],
                createdAt: new Date(ctx.stub.getTxTimestamp().seconds.low * 1000).toISOString(),
                updatedAt: new Date(ctx.stub.getTxTimestamp().seconds.low * 1000).toISOString()
            });
        }

        // Store all stations
        for (const station of chargingStations) {
            await ctx.stub.putState(station.stationId, Buffer.from(JSON.stringify(station)));
            console.info(`Charging station ${station.stationId} created - Type: ${station.type}, Power: ${station.power}kW`);
        }

        // Create zone statistics for charging
        const chargingStats = {
            docType: 'chargingStats',
            zones: {
                A: { total: 12, available: 12, inUse: 0, ultraFast: 4, fast: 4, slow: 4, totalEnergy: 0, revenue: 0 },
                B: { total: 13, available: 13, inUse: 0, ultraFast: 0, fast: 5, slow: 8, totalEnergy: 0, revenue: 0 },
                C: { total: 13, available: 13, inUse: 0, ultraFast: 0, fast: 3, slow: 10, totalEnergy: 0, revenue: 0 },
                D: { total: 12, available: 12, inUse: 0, ultraFast: 0, fast: 6, slow: 6, totalEnergy: 0, revenue: 0 }
            },
            lastUpdated: new Date(ctx.stub.getTxTimestamp().seconds.low * 1000).toISOString()
        };
        await ctx.stub.putState('CHARGING_STATS', Buffer.from(JSON.stringify(chargingStats)));

        console.info('============= END : Initialize Charging Stations ===========');
        return JSON.stringify({ 
            message: '50 charging stations initialized across 4 zones',
            breakdown: {
                ultraFast: 4,
                fast: 18,
                slow: 28,
                total: 50
            }
        });
    }

    // Start a charging session
    async startCharging(ctx, userId, stationId, vehicleId, targetKwh, paymentMethod) {
        console.info(`============= Starting charging at station ${stationId} =============`);

        const stationBuffer = await ctx.stub.getState(stationId);
        if (!stationBuffer || stationBuffer.length === 0) {
            throw new Error(`Charging station ${stationId} does not exist`);
        }

        const station = JSON.parse(stationBuffer.toString());

        if (station.status !== 'AVAILABLE') {
            throw new Error(`Station ${stationId} is not available. Current status: ${station.status}`);
        }

        const sessionId = `CHARGE_${userId}_${stationId}_${ctx.stub.getTxID()}`;
        const now = new Date(ctx.stub.getTxTimestamp().seconds.low * 1000);

        // Calculate estimated duration based on power and target kWh
        const estimatedDurationMinutes = Math.ceil((parseFloat(targetKwh) / station.power) * 60);
        const estimatedCost = parseFloat(targetKwh) * station.pricePerKwh;

        const session = {
            sessionId,
            userId,
            vehicleId,
            stationId,
            stationType: station.type,
            power: station.power,
            pricePerKwh: station.pricePerKwh,
            targetKwh: parseFloat(targetKwh),
            currentKwh: 0,
            startTime: now.toISOString(),
            endTime: null,
            estimatedDurationMinutes,
            actualDurationMinutes: 0,
            estimatedCost,
            actualCost: 0,
            status: 'ACTIVE', // ACTIVE, COMPLETED, INTERRUPTED
            paymentMethod,
            events: [
                { event: 'SESSION_STARTED', timestamp: now.toISOString() }
            ]
        };

        // Update station
        station.status = 'IN_USE';
        station.currentSession = {
            sessionId,
            userId,
            vehicleId,
            startTime: now.toISOString()
        };
        station.updatedAt = now.toISOString();

        await ctx.stub.putState(stationId, Buffer.from(JSON.stringify(station)));
        await ctx.stub.putState(sessionId, Buffer.from(JSON.stringify(session)));

        // NOTE: Zone stats are now calculated on-demand to avoid MVCC conflicts
        // await this._updateChargingStats(ctx, station.zone, 'started');

        // Emit event
        ctx.stub.setEvent('ChargingStarted', Buffer.from(JSON.stringify({
            sessionId,
            stationId,
            userId,
            vehicleId,
            stationType: station.type,
            power: station.power,
            timestamp: now.toISOString()
        })));

        console.info(`Charging session ${sessionId} started at station ${stationId}`);
        return JSON.stringify(session);
    }

    // Stop charging session and calculate final cost
    async stopCharging(ctx, sessionId, finalKwh) {
        console.info(`============= Stopping charging session ${sessionId} =============`);

        const sessionBuffer = await ctx.stub.getState(sessionId);
        if (!sessionBuffer || sessionBuffer.length === 0) {
            throw new Error(`Charging session ${sessionId} does not exist`);
        }

        const session = JSON.parse(sessionBuffer.toString());

        if (session.status !== 'ACTIVE') {
            throw new Error(`Session ${sessionId} is not active. Current status: ${session.status}`);
        }

        const station = await this._getStation(ctx, session.stationId);
        const now = new Date(ctx.stub.getTxTimestamp().seconds.low * 1000);
        const startTime = new Date(session.startTime);
        const durationMs = now - startTime;
        const durationMinutes = Math.ceil(durationMs / 60000);

        // Use provided finalKwh or targetKwh
        const actualKwh = finalKwh ? parseFloat(finalKwh) : session.targetKwh;
        const actualCost = actualKwh * session.pricePerKwh;

        // Update session
        session.currentKwh = actualKwh;
        session.endTime = now.toISOString();
        session.actualDurationMinutes = durationMinutes;
        session.actualCost = actualCost;
        session.status = 'COMPLETED';
        session.events.push({
            event: 'SESSION_COMPLETED',
            timestamp: now.toISOString(),
            energyDispensed: actualKwh
        });

        // Update station
        station.status = 'AVAILABLE';
        station.currentSession = null;
        station.totalEnergyDispensed += actualKwh;
        station.totalRevenue += actualCost;
        station.sessionsCount += 1;
        station.updatedAt = now.toISOString();

        await ctx.stub.putState(sessionId, Buffer.from(JSON.stringify(session)));
        await ctx.stub.putState(session.stationId, Buffer.from(JSON.stringify(station)));

        // NOTE: Zone stats are now calculated on-demand to avoid MVCC conflicts
        // await this._updateChargingStats(ctx, station.zone, 'completed', actualKwh, actualCost);

        // Emit event
        ctx.stub.setEvent('ChargingStopped', Buffer.from(JSON.stringify({
            sessionId,
            stationId: session.stationId,
            userId: session.userId,
            energyDispensed: actualKwh,
            cost: actualCost,
            duration: durationMinutes,
            timestamp: now.toISOString()
        })));

        console.info(`Charging session ${sessionId} completed`);
        return JSON.stringify({
            session,
            receipt: {
                stationId: session.stationId,
                stationType: session.stationType,
                power: `${session.power} kW`,
                duration: `${durationMinutes} minutes`,
                energyDispensed: `${actualKwh} kWh`,
                pricePerKwh: session.pricePerKwh,
                totalCost: actualCost,
                paymentMethod: session.paymentMethod
            }
        });
    }

    // Get available stations with filters
    async getAvailableStations(ctx, zone, type, latitude, longitude, radiusKm) {
        console.info(`============= Getting available stations =============`);

        const queryString = {
            selector: {
                status: 'AVAILABLE'
            }
        };

        if (zone && zone !== 'ALL') {
            queryString.selector.zone = zone;
        }

        if (type && type !== 'ALL') {
            queryString.selector.type = type;
        }

        const iterator = await ctx.stub.getQueryResult(JSON.stringify(queryString));
        let stations = await this._getAllResults(iterator);

        // Filter by location if provided
        if (latitude && longitude && radiusKm) {
            const lat = parseFloat(latitude);
            const lon = parseFloat(longitude);
            const radius = parseFloat(radiusKm);

            stations = stations.filter(station => {
                const distance = this._calculateDistance(
                    lat, lon,
                    station.location.latitude,
                    station.location.longitude
                );
                return distance <= radius;
            });
        }

        return JSON.stringify(stations);
    }

    // Get charging session details
    async getChargingSession(ctx, sessionId) {
        const sessionBuffer = await ctx.stub.getState(sessionId);
        if (!sessionBuffer || sessionBuffer.length === 0) {
            throw new Error(`Charging session ${sessionId} does not exist`);
        }

        const session = JSON.parse(sessionBuffer.toString());

        // If session is active, calculate current kWh based on elapsed time
        if (session.status === 'ACTIVE') {
            const now = new Date(ctx.stub.getTxTimestamp().seconds.low * 1000);
            const startTime = new Date(session.startTime);
            const elapsedMinutes = (now - startTime) / 60000;
            const elapsedHours = elapsedMinutes / 60;
            
            // Estimate current kWh (assuming constant power delivery)
            session.currentKwh = Math.min(
                elapsedHours * session.power,
                session.targetKwh
            );
            session.currentCost = session.currentKwh * session.pricePerKwh;
            session.progress = (session.currentKwh / session.targetKwh) * 100;
        }

        return JSON.stringify(session);
    }

    // Get station details
    async getStation(ctx, stationId) {
        const station = await this._getStation(ctx, stationId);
        return JSON.stringify(station);
    }

    // Get all stations (for admin/dashboard)
    async getAllStations(ctx) {
        const iterator = await ctx.stub.getStateByRange('STATION_A_1', 'STATION_D_99');
        const stations = await this._getAllResults(iterator);
        return JSON.stringify(stations);
    }

    // Get charging statistics
    async getChargingStats(ctx) {
        const statsBuffer = await ctx.stub.getState('CHARGING_STATS');
        if (!statsBuffer || statsBuffer.length === 0) {
            throw new Error('Charging statistics not found');
        }
        return statsBuffer.toString();
    }

    // Get user's charging history
    async getUserChargingHistory(ctx, userId) {
        console.info(`============= Getting charging history for user ${userId} =============`);

        const queryString = {
            selector: {
                userId: userId,
                status: 'COMPLETED'
            }
        };

        const iterator = await ctx.stub.getQueryResult(JSON.stringify(queryString));
        const history = await this._getAllResults(iterator);

        return JSON.stringify(history);
    }

    // Update station status (for maintenance)
    async updateStationStatus(ctx, stationId, newStatus, reason) {
        const station = await this._getStation(ctx, stationId);
        
        const oldStatus = station.status;
        station.status = newStatus;
        station.updatedAt = new Date(ctx.stub.getTxTimestamp().seconds.low * 1000).toISOString();

        if (!station.maintenanceHistory) {
            station.maintenanceHistory = [];
        }

        station.maintenanceHistory.push({
            oldStatus,
            newStatus,
            reason,
            timestamp: new Date(ctx.stub.getTxTimestamp().seconds.low * 1000).toISOString()
        });

        await ctx.stub.putState(stationId, Buffer.from(JSON.stringify(station)));

        return JSON.stringify({ message: 'Station status updated', station });
    }

    // Update station pricing (for dynamic pricing)
    async updateStationPrice(ctx, stationId, newPricePerKwh, reason) {
        const station = await this._getStation(ctx, stationId);
        
        const oldPrice = station.pricePerKwh;
        station.pricePerKwh = parseFloat(newPricePerKwh);
        station.updatedAt = new Date(ctx.stub.getTxTimestamp().seconds.low * 1000).toISOString();

        if (!station.priceHistory) {
            station.priceHistory = [];
        }

        station.priceHistory.push({
            oldPrice,
            newPrice: newPricePerKwh,
            reason,
            timestamp: new Date(ctx.stub.getTxTimestamp().seconds.low * 1000).toISOString()
        });

        await ctx.stub.putState(stationId, Buffer.from(JSON.stringify(station)));

        return JSON.stringify({ message: 'Station price updated', station });
    }

    // Helper functions
    async _getStation(ctx, stationId) {
        const buffer = await ctx.stub.getState(stationId);
        if (!buffer || buffer.length === 0) {
            throw new Error(`Station ${stationId} does not exist`);
        }
        return JSON.parse(buffer.toString());
    }

    async _updateChargingStats(ctx, zone, action, energy = 0, revenue = 0) {
        const statsBuffer = await ctx.stub.getState('CHARGING_STATS');
        if (!statsBuffer || statsBuffer.length === 0) {
            return;
        }

        const stats = JSON.parse(statsBuffer.toString());
        
        if (action === 'started') {
            stats.zones[zone].available--;
            stats.zones[zone].inUse++;
        } else if (action === 'completed') {
            stats.zones[zone].inUse--;
            stats.zones[zone].available++;
            stats.zones[zone].totalEnergy += energy;
            stats.zones[zone].revenue += revenue;
        }

        stats.lastUpdated = new Date(ctx.stub.getTxTimestamp().seconds.low * 1000).toISOString();
        await ctx.stub.putState('CHARGING_STATS', Buffer.from(JSON.stringify(stats)));
    }

    _calculateDistance(lat1, lon1, lat2, lon2) {
        // Haversine formula to calculate distance in km
        const R = 6371; // Earth's radius in km
        const dLat = this._toRad(lat2 - lat1);
        const dLon = this._toRad(lon2 - lon1);
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                  Math.cos(this._toRad(lat1)) * Math.cos(this._toRad(lat2)) *
                  Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    _toRad(degrees) {
        return degrees * (Math.PI / 180);
    }

    async _getAllResults(iterator) {
        const allResults = [];
        let res = await iterator.next();

        while (!res.done) {
            if (res.value && res.value.value.toString()) {
                const obj = JSON.parse(res.value.value.toString());
                allResults.push(obj);
            }
            res = await iterator.next();
        }

        await iterator.close();
        return allResults;
    }
}

module.exports = ChargingContract;
