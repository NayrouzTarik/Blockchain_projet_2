'use strict';

const ss = require('simple-statistics');
const { llmCompletion } = require('./utils/llm');

/**
 * Prediction Engine for Smart Parking AI Agent
 * Uses statistical methods to predict performance and availability
 */
class PredictionEngine {
    constructor() {
        // Historical data storage
        this.metricsHistory = [];
        this.eventsHistory = [];
        this.maxHistorySize = 10000;
    }

    /**
     * Add metrics data point
     */
    addMetricsData(data) {
        this.metricsHistory.push({
            ...data,
            timestamp: new Date()
        });
        
        // Trim history if too large
        if (this.metricsHistory.length > this.maxHistorySize) {
            this.metricsHistory = this.metricsHistory.slice(-this.maxHistorySize);
        }
    }

    /**
     * Add event data
     */
    addEventData(event) {
        this.eventsHistory.push({
            ...event,
            processedAt: new Date()
        });
        
        if (this.eventsHistory.length > this.maxHistorySize) {
            this.eventsHistory = this.eventsHistory.slice(-this.maxHistorySize);
        }
    }

    /**
     * Predict parking availability for a zone at a given time
     * Returns format expected by ParkingPredictionsWidget
     */
    async predictParkingAvailability(zone, targetTime) {
        const zones = ['A', 'B', 'C', 'D'];
        const currentHour = new Date().getHours();
        const isPeakHour = (currentHour >= 8 && currentHour <= 10) || 
                          (currentHour >= 17 && currentHour <= 19);

        // Generate predictions for all zones
        const predictions = zones.map(z => {
            // Filter events for this zone
            const zoneEvents = this.eventsHistory.filter(e => 
                e.type?.includes('parking') && 
                e.data?.spotId?.includes(z)
            );

            // Calculate base occupancy from events
            let baseOccupancy = 50; // Default base
            if (zoneEvents.length > 0) {
                const occupyEvents = zoneEvents.filter(e => e.type?.includes('occupied')).length;
                const liberateEvents = zoneEvents.filter(e => e.type?.includes('liberated')).length;
                baseOccupancy = Math.round((occupyEvents / Math.max(occupyEvents + liberateEvents, 1)) * 100);
            }

            // Add randomization based on zone characteristics
            const zoneModifiers = {
                'A': { base: 70, volatility: 15 },  // Near entrance, busier
                'B': { base: 55, volatility: 20 },  // Standard area
                'C': { base: 45, volatility: 10 },  // Quieter area
                'D': { base: 60, volatility: 25 }   // EV charging area
            };

            const modifier = zoneModifiers[z] || { base: 50, volatility: 15 };
            
            // Calculate current occupancy with zone characteristics
            let currentOccupancy = baseOccupancy > 10 
                ? baseOccupancy 
                : modifier.base + (Math.random() * modifier.volatility - modifier.volatility/2);
            
            // Peak hour adjustment
            if (isPeakHour) {
                currentOccupancy += 20;
            }
            
            // Time-based prediction
            let predictedOccupancy = currentOccupancy;
            let trend = 'stable';

            if (currentHour < 10) {
                predictedOccupancy += 15; // Morning increase
                trend = 'increasing';
            } else if (currentHour >= 17 && currentHour < 19) {
                predictedOccupancy -= 10; // Evening departure
                trend = 'decreasing';
            } else if (currentHour >= 12 && currentHour <= 14) {
                predictedOccupancy += 5; // Lunch hour slight increase
                trend = 'increasing';
            } else {
                trend = Math.random() > 0.5 ? 'increasing' : 'decreasing';
                predictedOccupancy += trend === 'increasing' ? 5 : -5;
            }

            // Clamp values
            currentOccupancy = Math.max(5, Math.min(95, Math.round(currentOccupancy)));
            predictedOccupancy = Math.max(5, Math.min(98, Math.round(predictedOccupancy)));

            // Calculate confidence based on data
            const confidence = Math.min(95, 50 + Math.min(zoneEvents.length, 50));

            return {
                zone: z,
                currentOccupancy: currentOccupancy,
                predictedOccupancy: predictedOccupancy,
                trend: trend,
                confidence: confidence,
                basedOnEvents: zoneEvents.length
            };
        });

        // Filter for specific zone if requested
        const filteredPredictions = zone 
            ? predictions.filter(p => p.zone === zone)
            : predictions;

        // Generate global insight
        const avgOccupancy = Math.round(predictions.reduce((sum, p) => sum + p.predictedOccupancy, 0) / predictions.length);
        let globalInsight = '';
        
        if (process.env.ENABLE_OPENAI === 'true') {
            const prompt = `Smart city parking prediction: zones ${JSON.stringify(filteredPredictions)}. What is the global insight for parking availability?`;
            try {
                const llmResult = await llmCompletion(prompt, { max_tokens: 80 });
                if (llmResult) {
                    globalInsight = llmResult.trim();
                }
            } catch (e) {
                // Fallback to default logic
            }
        }
        
        if (!globalInsight) {
            if (isPeakHour) {
                globalInsight = `🚨 Heure de pointe détectée. Occupation moyenne prévue: ${avgOccupancy}%`;
            } else if (avgOccupancy > 75) {
                globalInsight = `⚠️ Forte occupation prévue (${avgOccupancy}%). Recommandation: Zone C moins sollicitée.`;
            } else if (avgOccupancy < 40) {
                globalInsight = `✅ Faible occupation prévue (${avgOccupancy}%). Toutes les zones sont accessibles.`;
            } else {
                globalInsight = `📊 Occupation normale prévue (${avgOccupancy}%). Zones A et D recommandées.`;
            }
        }

        return {
            timestamp: new Date().toISOString(),
            predictions: filteredPredictions,
            globalInsight: globalInsight,
            dataQuality: this.eventsHistory.length > 50 ? 'high' : 'limited'
        };
    }

    /**
     * Predict system performance at a given TPS
     */
    async predictPerformance(targetTps) {
        if (this.metricsHistory.length < 10) {
            return {
                prediction: 'insufficient_data',
                confidence: 0,
                message: 'Pas assez de données métriques pour une prédiction'
            };
        }

        // Extract TPS and latency pairs
        const dataPoints = this.metricsHistory
            .filter(m => m.tps > 0 && m.averageLatency > 0)
            .map(m => ({
                tps: parseFloat(m.tps) || 0,
                latency: parseFloat(m.averageLatency) || 0
            }));

        if (dataPoints.length < 5) {
            return {
                prediction: 'insufficient_data',
                confidence: 0,
                message: 'Pas assez de données valides pour une prédiction'
            };
        }

        // Calculate correlation and linear regression
        const tpsValues = dataPoints.map(d => d.tps);
        const latencyValues = dataPoints.map(d => d.latency);
        
        const correlation = ss.sampleCorrelation(tpsValues, latencyValues);
        const regression = ss.linearRegression(dataPoints.map(d => [d.tps, d.latency]));
        
        // Predict latency at target TPS
        const predictedLatency = regression.m * targetTps + regression.b;
        
        // Calculate confidence based on data quality
        const confidence = Math.min(0.95, Math.abs(correlation) * (dataPoints.length / 100));

        return {
            prediction: 'estimated',
            targetTps,
            predictedLatency: Math.max(0, predictedLatency).toFixed(2),
            correlation: correlation.toFixed(3),
            confidence: confidence.toFixed(2),
            dataPoints: dataPoints.length,
            trend: correlation > 0.3 ? 'increasing' : correlation < -0.3 ? 'decreasing' : 'stable',
            message: `À ${targetTps} TPS, latence estimée: ${Math.max(0, predictedLatency).toFixed(2)}ms`,
            recommendation: predictedLatency > 500 
                ? 'Réduire la charge ou augmenter les ressources'
                : predictedLatency > 200 
                    ? 'Performance acceptable mais surveillez la latence'
                    : 'Performance optimale'
        };
    }

    /**
     * Analyze experiment results
     */
    async analyzeExperiment(experiment) {
        if (!experiment || !experiment.metrics) {
            return {
                analysis: 'no_data',
                message: 'Pas de données d\'expérience à analyser'
            };
        }

        const { metrics, blockchainConfig } = experiment;
        
        // Calculate performance scores
        const tpsScore = Math.min(100, (parseFloat(metrics.avgTps) / 10) * 100);
        const latencyScore = Math.max(0, 100 - (parseFloat(metrics.avgLatency) / 10));
        const successScore = parseFloat(metrics.successRate) || 100;
        
        const overallScore = (tpsScore * 0.4 + latencyScore * 0.4 + successScore * 0.2);

        // Generate recommendations
        const recommendations = [];
        
        if (parseFloat(metrics.avgLatency) > 500) {
            recommendations.push({
                type: 'latency',
                priority: 'high',
                message: 'Latence élevée détectée. Considérez réduire le batch size ou augmenter le timeout.'
            });
        }
        
        if (parseFloat(metrics.avgTps) < 1) {
            recommendations.push({
                type: 'throughput',
                priority: 'medium',
                message: 'TPS faible. Le système peut supporter plus de charge.'
            });
        }
        
        if (parseFloat(metrics.successRate) < 95) {
            recommendations.push({
                type: 'reliability',
                priority: 'high',
                message: 'Taux d\'échec élevé. Vérifiez les endorsements et la configuration réseau.'
            });
        }

        return {
            analysis: 'complete',
            experimentName: experiment.name,
            scores: {
                tps: tpsScore.toFixed(1),
                latency: latencyScore.toFixed(1),
                success: successScore.toFixed(1),
                overall: overallScore.toFixed(1)
            },
            grade: overallScore >= 80 ? 'A' : overallScore >= 60 ? 'B' : overallScore >= 40 ? 'C' : 'D',
            recommendations,
            summary: `Performance globale: ${overallScore.toFixed(0)}/100 (${overallScore >= 80 ? 'Excellente' : overallScore >= 60 ? 'Bonne' : overallScore >= 40 ? 'Moyenne' : 'À améliorer'})`
        };
    }

    /**
     * Compare multiple configurations
     */
    compareConfigurations(configs) {
        if (!configs || configs.length < 2) {
            return {
                comparison: 'insufficient_data',
                message: 'Au moins 2 configurations requises pour la comparaison'
            };
        }

        const analyzed = configs.map(c => ({
            name: c.name,
            config: c.blockchainConfig,
            metrics: c.metrics,
            analysis: this.analyzeExperiment(c)
        }));

        // Find best configuration
        const sorted = [...analyzed].sort((a, b) => 
            parseFloat(b.analysis.scores?.overall || 0) - parseFloat(a.analysis.scores?.overall || 0)
        );

        const best = sorted[0];
        const worst = sorted[sorted.length - 1];

        return {
            comparison: 'complete',
            configurations: analyzed.map(a => ({
                name: a.name,
                score: a.analysis.scores?.overall,
                grade: a.analysis.grade
            })),
            best: {
                name: best.name,
                config: best.config,
                score: best.analysis.scores?.overall,
                grade: best.analysis.grade
            },
            worst: {
                name: worst.name,
                config: worst.config,
                score: worst.analysis.scores?.overall,
                grade: worst.analysis.grade
            },
            improvement: ((parseFloat(best.analysis.scores?.overall) - parseFloat(worst.analysis.scores?.overall))).toFixed(1) + '%',
            recommendation: `Configuration optimale: ${best.name} avec un score de ${best.analysis.scores?.overall}/100`
        };
    }

    /**
     * Generate insights from collected data
     */
    generateInsights() {
        const insights = [];
        const currentHour = new Date().getHours();
        
        // Metrics insights
        if (this.metricsHistory.length > 0) {
            const latestMetrics = this.metricsHistory.slice(-60);
            const avgTps = ss.mean(latestMetrics.map(m => parseFloat(m.tps) || 0));
            const avgLatency = ss.mean(latestMetrics.map(m => parseFloat(m.averageLatency) || 0));
            
            // TPS insight
            if (avgTps < 2) {
                insights.push({
                    type: 'warning',
                    title: 'TPS Faible Détecté',
                    message: `Débit moyen de ${avgTps.toFixed(2)} tx/s sur les dernières minutes`,
                    category: 'blockchain',
                    priority: avgTps < 1 ? 'high' : 'medium',
                    recommendation: 'Optimisez la taille des blocs ou augmentez le batch timeout'
                });
            } else if (avgTps > 10) {
                insights.push({
                    type: 'success',
                    title: 'Performance Optimale',
                    message: `Excellent débit de ${avgTps.toFixed(2)} tx/s`,
                    category: 'blockchain',
                    priority: 'low',
                    recommendation: 'Maintenez la configuration actuelle'
                });
            }

            // Latency insight
            if (avgLatency > 500) {
                insights.push({
                    type: 'alert',
                    title: 'Latence Élevée',
                    message: `Latence moyenne de ${avgLatency.toFixed(0)}ms dépasse le seuil recommandé`,
                    category: 'blockchain',
                    priority: 'high',
                    recommendation: 'Réduisez le batch timeout pour diminuer la latence'
                });
            }
        }
        
        // Events insights
        if (this.eventsHistory.length > 0) {
            const recentEvents = this.eventsHistory.slice(-100);
            const parkingEvents = recentEvents.filter(e => e.type?.includes('parking')).length;
            const chargingEvents = recentEvents.filter(e => e.type?.includes('charging')).length;
            
            if (parkingEvents > chargingEvents * 2) {
                insights.push({
                    type: 'info',
                    title: 'Activité Parking Intense',
                    message: `${parkingEvents} événements parking détectés récemment`,
                    category: 'parking',
                    priority: 'medium',
                    recommendation: 'Envisagez d\'étendre les zones de parking aux heures de pointe'
                });
            }

            if (chargingEvents > 0) {
                insights.push({
                    type: 'info',
                    title: 'Recharge EV Active',
                    message: `${chargingEvents} sessions de recharge en cours ou récentes`,
                    category: 'ev',
                    priority: 'low',
                    recommendation: 'Les bornes de recharge sont bien utilisées'
                });
            }
        }

        // Time-based insights
        if (currentHour >= 8 && currentHour <= 10) {
            insights.push({
                type: 'warning',
                title: 'Heure de Pointe Matinale',
                message: 'Période de forte affluence détectée (8h-10h)',
                category: 'parking',
                priority: 'high',
                recommendation: 'Anticipez l\'augmentation du trafic'
            });
        } else if (currentHour >= 17 && currentHour <= 19) {
            insights.push({
                type: 'warning',
                title: 'Heure de Pointe du Soir',
                message: 'Période de sortie massive détectée (17h-19h)',
                category: 'parking',
                priority: 'high',
                recommendation: 'Libération de places prévue prochainement'
            });
        }

        // Data quality insight
        if (this.metricsHistory.length < 50) {
            insights.push({
                type: 'info',
                title: 'Collecte de Données',
                message: `${this.metricsHistory.length}/100 points de données collectés`,
                category: 'blockchain',
                priority: 'low',
                recommendation: 'Les prédictions s\'amélioreront avec plus de données'
            });
        }

        // Ensure at least one insight
        if (insights.length === 0) {
            insights.push({
                type: 'success',
                title: 'Système Opérationnel',
                message: 'Tous les indicateurs sont dans la normale',
                category: 'blockchain',
                priority: 'low',
                recommendation: 'Continuez à surveiller les métriques'
            });
        }

        return {
            generatedAt: new Date().toISOString(),
            insights,
            dataStatus: {
                metrics: this.metricsHistory.length,
                events: this.eventsHistory.length
            }
        };
    }
}

module.exports = PredictionEngine;
