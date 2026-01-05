'use strict';

const { llmCompletion } = require('./utils/llm');

/**
 * Recommendation Engine for Smart Parking AI Agent
 * Provides recommendations for blockchain configuration and parking optimization
 */
class RecommendationEngine {
    constructor() {
        // Default configuration profiles
        this.configProfiles = {
            lowLatency: {
                name: 'Low Latency',
                description: 'Optimisé pour une latence minimale',
                batchTimeout: '500ms',
                maxMessageCount: 5,
                absoluteMaxBytes: '256 KB',
                targetTps: 5,
                expectedLatency: 100
            },
            balanced: {
                name: 'Balanced',
                description: 'Équilibre entre latence et débit',
                batchTimeout: '2s',
                maxMessageCount: 10,
                absoluteMaxBytes: '512 KB',
                targetTps: 10,
                expectedLatency: 250
            },
            highThroughput: {
                name: 'High Throughput',
                description: 'Optimisé pour un débit maximum',
                batchTimeout: '5s',
                maxMessageCount: 50,
                absoluteMaxBytes: '2 MB',
                targetTps: 30,
                expectedLatency: 500
            },
            burstCapable: {
                name: 'Burst Capable',
                description: 'Capable de gérer des pics de charge',
                batchTimeout: '1s',
                maxMessageCount: 100,
                absoluteMaxBytes: '1 MB',
                targetTps: 50,
                expectedLatency: 400
            }
        };
    }

    /**
     * Recommend blockchain configuration based on requirements
     */
    async recommendBlockchainConfig(requirements) {
        const { targetTps, maxLatency } = requirements;
        
        // Find best matching profile
        let bestProfile = null;
        let bestScore = -1;
        
        for (const [key, profile] of Object.entries(this.configProfiles)) {
            let score = 0;
            
            // Score based on TPS capability
            if (profile.targetTps >= targetTps) {
                score += 50 * (1 - Math.abs(profile.targetTps - targetTps) / Math.max(profile.targetTps, targetTps));
            }
            
            // Score based on latency
            if (profile.expectedLatency <= maxLatency) {
                score += 50 * (1 - profile.expectedLatency / maxLatency);
            }
            
            if (score > bestScore) {
                bestScore = score;
                bestProfile = { key, ...profile };
            }
        }

        // Generate custom recommendation if no good match
        const customConfig = this.generateCustomConfig(targetTps, maxLatency);

        const result = {
            recommendation: bestProfile || customConfig,
            matchScore: bestScore.toFixed(0),
            allProfiles: Object.entries(this.configProfiles).map(([key, profile]) => ({
                key,
                ...profile,
                suitability: this.calculateSuitability(profile, targetTps, maxLatency)
            })),
            customConfig,
            explanation: await this.generateExplanation(targetTps, maxLatency, bestProfile),
            implementationSteps: [
                '1. Modifier configtx.yaml avec les nouveaux paramètres',
                '2. Redéployer le réseau avec ./network.sh down && ./network.sh up',
                '3. Redéployer les chaincodes',
                '4. Exécuter des tests de validation'
            ]
        };

        // Optionally use LLM for advanced explanation
        if (process.env.ENABLE_OPENAI === 'true') {
            try {
                const prompt = `You are a blockchain expert. Given the requirements: TPS=${requirements.targetTps}, max latency=${requirements.maxLatency}ms, recommend the best Fabric config (batchTimeout, maxMessageCount, absoluteMaxBytes) and explain why.`;
                const llmExplanation = await llmCompletion(prompt, { max_tokens: 256 });
                if (llmExplanation) {
                    result.llmExplanation = llmExplanation.trim();
                }
            } catch (e) {
                // Fallback to default explanation
            }
        }

        return result;
    }

    /**
     * Generate custom configuration based on requirements
     */
    generateCustomConfig(targetTps, maxLatency) {
        let batchTimeout, maxMessageCount, absoluteMaxBytes;
        
        if (maxLatency <= 100) {
            batchTimeout = '500ms';
            maxMessageCount = Math.min(10, Math.ceil(targetTps / 2));
            absoluteMaxBytes = '256 KB';
        } else if (maxLatency <= 300) {
            batchTimeout = '1s';
            maxMessageCount = Math.min(20, Math.ceil(targetTps));
            absoluteMaxBytes = '512 KB';
        } else if (maxLatency <= 500) {
            batchTimeout = '2s';
            maxMessageCount = Math.min(50, Math.ceil(targetTps * 2));
            absoluteMaxBytes = '1 MB';
        } else {
            batchTimeout = '5s';
            maxMessageCount = Math.min(100, Math.ceil(targetTps * 3));
            absoluteMaxBytes = '2 MB';
        }

        return {
            name: 'Custom',
            description: `Configuration personnalisée pour ${targetTps} TPS et ${maxLatency}ms max latence`,
            batchTimeout,
            maxMessageCount,
            absoluteMaxBytes,
            targetTps,
            expectedLatency: maxLatency * 0.7
        };
    }

    /**
     * Calculate suitability score for a profile
     */
    calculateSuitability(profile, targetTps, maxLatency) {
        let score = 0;
        
        if (profile.targetTps >= targetTps) score += 30;
        if (profile.expectedLatency <= maxLatency) score += 30;
        
        // Bonus for being close to target
        score += 20 * (1 - Math.abs(profile.targetTps - targetTps) / Math.max(profile.targetTps, targetTps, 1));
        score += 20 * (1 - Math.abs(profile.expectedLatency - maxLatency) / Math.max(profile.expectedLatency, maxLatency, 1));
        
        return Math.round(Math.max(0, Math.min(100, score)));
    }

    /**
     * Generate explanation for recommendation
     */
    async generateExplanation(targetTps, maxLatency, profile) {
        if (!profile) {
            return 'Aucun profil standard ne correspond parfaitement à vos besoins. Une configuration personnalisée est recommandée.';
        }

        const explanations = [];
        
        if (profile.key === 'lowLatency') {
            explanations.push('Profil Low Latency sélectionné pour minimiser le temps de réponse.');
            explanations.push('Batch timeout court (500ms) pour une confirmation rapide des transactions.');
        } else if (profile.key === 'balanced') {
            explanations.push('Profil Balanced offrant un bon compromis entre latence et débit.');
            explanations.push('Configuration standard adaptée à la plupart des cas d\'usage.');
        } else if (profile.key === 'highThroughput') {
            explanations.push('Profil High Throughput pour maximiser le nombre de transactions.');
            explanations.push('Batch size élevé pour une meilleure efficacité réseau.');
        } else if (profile.key === 'burstCapable') {
            explanations.push('Profil Burst Capable pour gérer les pics de charge.');
            explanations.push('Max message count élevé avec timeout modéré.');
        }

        return explanations.join(' ');
    }

    /**
     * Recommend optimal parking spot
     */
    async recommendParkingSpot(spots) {
        if (!spots || spots.length === 0) {
            return {
                recommendation: 'no_data',
                message: 'Aucune place de parking disponible'
            };
        }

        // Filter available spots
        const availableSpots = spots.filter(s => s.status === 'DISPONIBLE');
        
        if (availableSpots.length === 0) {
            // Find spots that might become available soon (reserved)
            const reservedSpots = spots.filter(s => s.status === 'RESERVE');
            
            return {
                recommendation: 'wait',
                message: 'Aucune place disponible actuellement',
                reservedCount: reservedSpots.length,
                suggestion: reservedSpots.length > 0 
                    ? 'Des places réservées pourraient se libérer bientôt'
                    : 'Attendez qu\'une place se libère',
                estimatedWaitTime: this.estimateWaitTime(spots)
            };
        }

        // Group by zone and find optimal zone
        const zoneStats = {};
        
        for (const spot of availableSpots) {
            const zone = spot.zone || 'Unknown';
            if (!zoneStats[zone]) {
                zoneStats[zone] = { count: 0, spots: [] };
            }
            zoneStats[zone].count++;
            zoneStats[zone].spots.push(spot);
        }

        // Recommend zone with most availability (easier to find)
        const bestZone = Object.entries(zoneStats)
            .sort((a, b) => b[1].count - a[1].count)[0];

        // Pick a specific spot (prefer lower numbers for convenience)
        const recommendedSpot = bestZone[1].spots.sort((a, b) => {
            const numA = parseInt(a.spotId?.split('_').pop()) || 0;
            const numB = parseInt(b.spotId?.split('_').pop()) || 0;
            return numA - numB;
        })[0];

        return {
            recommendation: 'available',
            recommendedSpot: recommendedSpot.spotId,
            recommendedZone: bestZone[0],
            availableInZone: bestZone[1].count,
            totalAvailable: availableSpots.length,
            alternativeZones: Object.entries(zoneStats)
                .filter(([zone]) => zone !== bestZone[0])
                .map(([zone, stats]) => ({
                    zone,
                    available: stats.count
                })),
            message: `Place recommandée: ${recommendedSpot.spotId} (Zone ${bestZone[0]} - ${bestZone[1].count} places disponibles)`
        };
    }

    /**
     * Estimate wait time based on current status
     */
    estimateWaitTime(spots) {
        const occupied = spots.filter(s => s.status === 'OCCUPE').length;
        const total = spots.length;
        const occupancyRate = occupied / total;
        
        // Simple estimation: higher occupancy = longer wait
        if (occupancyRate < 0.5) return '< 5 minutes';
        if (occupancyRate < 0.7) return '5-10 minutes';
        if (occupancyRate < 0.9) return '10-20 minutes';
        return '> 20 minutes';
    }

    /**
     * Recommend charging station
     */
    async recommendChargingStation(stations) {
        if (!stations || stations.length === 0) {
            return {
                recommendation: 'no_data',
                message: 'Aucune borne de recharge disponible'
            };
        }

        const availableStations = stations.filter(s => s.status === 'DISPONIBLE');
        
        if (availableStations.length === 0) {
            return {
                recommendation: 'wait',
                message: 'Aucune borne disponible actuellement',
                chargingCount: stations.filter(s => s.status === 'EN_CHARGE').length
            };
        }

        // Prefer stations with higher power (if available)
        const sorted = availableStations.sort((a, b) => 
            (parseFloat(b.power) || 22) - (parseFloat(a.power) || 22)
        );

        return {
            recommendation: 'available',
            recommendedStation: sorted[0].stationId,
            power: sorted[0].power || 22,
            totalAvailable: availableStations.length,
            message: `Borne recommandée: ${sorted[0].stationId} (${sorted[0].power || 22} kW)`
        };
    }
}

module.exports = RecommendationEngine;
