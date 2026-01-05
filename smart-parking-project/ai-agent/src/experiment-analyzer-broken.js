'use strict';

const fs = require('fs');
const path = require('path');
const { llmCompletion } = require('./utils/llm');

/**
 * Experiment Analyzer - Analyse les résultats des benchmarks blockchain
 * Lit le fichier experiments.json et génère des analyses détaillées
 */
class ExperimentAnalyzer {
    constructor() {
        // Chemin: ai-agent/src/ -> ../.. -> smart-parking-project/frontend-dashboard/public/
        this.experimentsPath = path.join(
            __dirname, 
            '../..', 
            'frontend-dashboard/public/experiments.json'
        );
        this.experiments = [];
        this.metadata = {};
        console.log(`📁 Looking for experiments at: ${this.experimentsPath}`);
        this.loadExperiments();
    }

    /**
     * Charger les expériences depuis le fichier JSON
     */
    loadExperiments() {
        try {
            if (fs.existsSync(this.experimentsPath)) {
                const data = JSON.parse(fs.readFileSync(this.experimentsPath, 'utf8'));
                this.experiments = data.experiments || [];
                this.metadata = data.metadata || {};
                console.log(`✅ Loaded ${this.experiments.length} experiments`);
            } else {
                console.log('⚠️ No experiments file found yet');
            }
        } catch (error) {
            console.error('Error loading experiments:', error.message);
            this.experiments = [];
        }
    }

    /**
     * Recharger les données (appelé périodiquement)
     */
    reload() {
        this.loadExperiments();
        return this.experiments.length;
    }

    /**
     * Obtenir toutes les expériences
     */
    getExperiments() {
        this.loadExperiments(); // Toujours recharger pour avoir les données fraîches
        return {
            experiments: this.experiments,
            metadata: this.metadata,
            count: this.experiments.length
        };
    }

    /**
     * Analyser l'impact de la taille des blocs
     */
    analyzeBlockSizeImpact() {
        if (this.experiments.length === 0) {
            return { error: 'Aucune expérience disponible' };
        }

        // Grouper par blockInterval pour isoler l'effet de la taille
        const byInterval = {};
        this.experiments.forEach(exp => {
            const interval = exp.blockInterval;
            if (!byInterval[interval]) byInterval[interval] = [];
            byInterval[interval].push(exp);
        });

        const analysis = [];
        
        for (const [interval, exps] of Object.entries(byInterval)) {
            const sorted = exps.sort((a, b) => a.blockSize - b.blockSize);
            
            if (sorted.length >= 2) {
                const smallest = sorted[0];
                const largest = sorted[sorted.length - 1];
                
                const tpsImprovement = ((largest.tps - smallest.tps) / smallest.tps * 100).toFixed(1);
                const latencyChange = ((largest.latencyMs - smallest.latencyMs) / smallest.latencyMs * 100).toFixed(1);
                
                analysis.push({
                    blockInterval: interval,
                    smallestBlockSize: smallest.blockSize,
                    largestBlockSize: largest.blockSize,
                    tpsImprovement: parseFloat(tpsImprovement),
                    latencyChange: parseFloat(latencyChange),
                    summary: `${interval}: TPS +${tpsImprovement}%, Latence +${latencyChange}%`,
                    recommendation: parseFloat(tpsImprovement) > 20 && parseFloat(latencyChange) < 50 
                        ? 'Augmenter la taille des blocs est bénéfique'
                        : 'Impact mitigé, évaluer selon les besoins'
                });
            }
        }

        return {
            title: 'Impact de la Taille des Blocs',
            analysis,
            conclusion: this.generateBlockSizeConclusion(analysis)
        };
    }

    /**
     * Analyser l'impact de la fréquence des blocs
     */
    analyzeBlockFrequencyImpact() {
        if (this.experiments.length === 0) {
            return { error: 'Aucune expérience disponible' };
        }

        // Grouper par blockSize pour isoler l'effet de la fréquence
        const bySize = {};
        this.experiments.forEach(exp => {
            const size = exp.blockSize;
            if (!bySize[size]) bySize[size] = [];
            bySize[size].push(exp);
        });

        const analysis = [];
        
        for (const [size, exps] of Object.entries(bySize)) {
            const sorted = exps.sort((a, b) => a.blockIntervalMs - b.blockIntervalMs);
            
            if (sorted.length >= 2) {
                const fastest = sorted[0];
                const slowest = sorted[sorted.length - 1];
                
                const tpsChange = ((fastest.tps - slowest.tps) / slowest.tps * 100).toFixed(1);
                const latencyImprovement = ((slowest.latencyMs - fastest.latencyMs) / slowest.latencyMs * 100).toFixed(1);
                
                analysis.push({
                    blockSize: parseInt(size),
                    fastestInterval: fastest.blockInterval,
                    slowestInterval: slowest.blockInterval,
                    tpsChange: parseFloat(tpsChange),
                    latencyImprovement: parseFloat(latencyImprovement),
                    summary: `${size} msgs: Latence -${latencyImprovement}% avec ${fastest.blockInterval}`,
                    recommendation: parseFloat(latencyImprovement) > 50 
                        ? 'Fréquence élevée recommandée pour basse latence'
                        : 'Fréquence peut être ajustée selon la charge'
                });
            }
        }

        return {
            title: 'Impact de la Fréquence des Blocs',
            analysis,
            conclusion: this.generateFrequencyConclusion(analysis)
        };
    }

    /**
     * Trouver la configuration optimale
     */
    findOptimalConfiguration(priority = 'balanced') {
        if (this.experiments.length === 0) {
            return { error: 'Aucune expérience disponible' };
        }

        let optimal;
        let reason;

        switch (priority) {
            case 'throughput':
                optimal = this.experiments.reduce((best, exp) => 
                    exp.tps > best.tps ? exp : best
                );
                reason = `Configuration avec le meilleur débit: ${optimal.tps} TPS`;
                break;
                
            case 'latency':
                optimal = this.experiments.reduce((best, exp) => 
                    exp.latencyMs < best.latencyMs ? exp : best
                );
                reason = `Configuration avec la latence minimale: ${optimal.latencyMs}ms`;
                break;
                
            case 'reliability':
                optimal = this.experiments.reduce((best, exp) => 
                    exp.successRate > best.successRate ? exp : best
                );
                reason = `Configuration avec la meilleure fiabilité: ${optimal.successRate}%`;
                break;
                
            default:
                const scored = this.experiments.map(exp => {
                    const tpsScore = exp.tps / Math.max(...this.experiments.map(e => e.tps));
                    const latencyScore = 1 - (exp.latencyMs / Math.max(...this.experiments.map(e => e.latencyMs)));
                    const reliabilityScore = exp.successRate / 100;
                    return {
                        ...exp,
                        score: (tpsScore * 0.4 + latencyScore * 0.4 + reliabilityScore * 0.2)
                    };
                });
                optimal = scored.reduce((best, exp) => 
                    exp.score > best.score ? exp : best
                );
                reason = `Meilleur équilibre TPS/Latence/Fiabilité (score: ${(optimal.score * 100).toFixed(0)}%)`;
        }

        return {
            priority,
            optimal: {
                blockInterval: optimal.blockInterval,
                blockSize: optimal.blockSize,
                tps: optimal.tps,
                latencyMs: optimal.latencyMs,
                p95Latency: optimal.p95Latency,
                successRate: optimal.successRate
            },
            reason,
            comparison: this.compareWithCurrent(optimal)
        };
    }

    /**
     * Comparer avec la configuration actuelle (par défaut 2s/10)
     */
    compareWithCurrent(optimal) {
        const current = this.experiments.find(e => 
            e.blockInterval === '2s' && e.blockSize === 10
        ) || this.experiments[0];

        if (!current || current === optimal) {
            return null;
        }

        return {
            currentConfig: {
                blockInterval: current.blockInterval,
                blockSize: current.blockSize,
                tps: current.tps,
                latencyMs: current.latencyMs
            },
            improvements: {
                tps: `${((optimal.tps - current.tps) / current.tps * 100).toFixed(1)}%`,
                latency: `${((current.latencyMs - optimal.latencyMs) / current.latencyMs * 100).toFixed(1)}%`
            }
        };
    }

    /**
     * Générer des insights basés sur les expériences
     */
    async generateInsights() {
        this.loadExperiments();
        
        if (this.experiments.length === 0) {
            return {
                generatedAt: new Date().toISOString(),
                basedOnExperiments: 0,
                metadata: this.metadata,
                insights: [{
                    type: 'warning',
                    title: 'Aucune expérience',
                    message: 'Aucune donnée d\'expérience disponible',
                    category: 'blockchain',
                    priority: 'high',
                    recommendation: 'Ajoutez des résultats de benchmark pour générer des insights.'
                }]
            };
        }

        const insights = [];
        const optimal = this.findOptimalConfiguration('balanced');
        let optimalMessage = `${optimal.optimal.blockInterval} / ${optimal.optimal.blockSize} msgs - TPS: ${optimal.optimal.tps}, Latence: ${optimal.optimal.latencyMs}ms`;
        let optimalRecommendation = optimal.reason;

        // Use LLM for advanced explanation if enabled
        if (process.env.ENABLE_OPENAI === 'true') {
            try {
                const prompt = `Smart city blockchain experiment results: ${JSON.stringify(this.experiments.slice(0, 10))}. What is the optimal configuration and why?`;
                const llmResult = await llmCompletion(prompt, { max_tokens: 200 });
                if (llmResult) {
                    optimalRecommendation = llmResult.trim();
                }
            } catch (e) {
                // fallback to default
            }
        }
        
        insights.push({
            type: 'success',
            title: 'Configuration Optimale Identifiée',
            message: optimalMessage,
            category: 'blockchain',
            priority: 'high',
            recommendation: optimalRecommendation
        });

        // Analyse de l'impact taille blocs
        const blockSizeImpact = this.analyzeBlockSizeImpact();
        if (blockSizeImpact.analysis?.length > 0) {
            let blockSizeRecommendation = blockSizeImpact.conclusion;
            if (process.env.ENABLE_OPENAI === 'true') {
                try {
                    const prompt = `Given these blockchain experiments: ${JSON.stringify(this.experiments.slice(0, 10))}, analyze the impact of block size on performance.`;
                    const llmResult = await llmCompletion(prompt, { max_tokens: 150 });
                    if (llmResult) {
                        blockSizeRecommendation = llmResult.trim();
                    }
                } catch (e) {}
            }
            insights.push({
                type: 'info',
                title: blockSizeImpact.title,
                message: blockSizeImpact.analysis[0]?.summary || '',
                category: 'blockchain',
                priority: 'medium',
                recommendation: blockSizeRecommendation
            });
        }

        // Analyse latence
        const lowestLatency = this.experiments.reduce((best, e) => e.latencyMs < best.latencyMs ? e : best);
        const highestLatency = this.experiments.reduce((worst, e) => e.latencyMs > worst.latencyMs ? e : worst);
        let latencyRecommendation = `Pour minimiser la latence, utilisez ${lowestLatency.blockInterval} avec ${lowestLatency.blockSize} messages max`;
        
        if (process.env.ENABLE_OPENAI === 'true') {
            try {
                const prompt = `Based on these experiments: ${JSON.stringify(this.experiments.slice(0, 10))}, what configuration minimizes latency and why?`;
                const llmResult = await llmCompletion(prompt, { max_tokens: 100 });
                if (llmResult) {
                    latencyRecommendation = llmResult.trim();
                }
            } catch (e) {}
        }
        
        insights.push({
            type: 'info',
            title: 'Plage de Latence',
            message: `De ${lowestLatency.latencyMs}ms (${lowestLatency.blockInterval}/${lowestLatency.blockSize}) à ${highestLatency.latencyMs}ms (${highestLatency.blockInterval}/${highestLatency.blockSize})`,
            category: 'blockchain',
            priority: 'low',
            recommendation: latencyRecommendation
        });

        // Fiabilité
        const avgSuccessRate = this.experiments.reduce((sum, e) => sum + e.successRate, 0) / this.experiments.length;
        let reliabilityRecommendation = avgSuccessRate > 97 
            ? 'La blockchain est fiable dans toutes les configurations testées'
            : 'Certaines configurations présentent des taux d\'échec élevés';
            
        if (process.env.ENABLE_OPENAI === 'true') {
            try {
                const prompt = `Given these experiments: ${JSON.stringify(this.experiments.slice(0, 10))}, analyze the reliability and suggest improvements.`;
                const llmResult = await llmCompletion(prompt, { max_tokens: 100 });
                if (llmResult) {
                    reliabilityRecommendation = llmResult.trim();
                }
            } catch (e) {}
        }
        
        insights.push({
            type: avgSuccessRate > 97 ? 'success' : 'warning',
            title: 'Fiabilité Globale',
            message: `Taux de succès moyen: ${avgSuccessRate.toFixed(1)}% sur ${this.experiments.length} configurations`,
            category: 'blockchain',
            priority: avgSuccessRate < 95 ? 'high' : 'low',
            recommendation: reliabilityRecommendation
        });

        return {
            generatedAt: new Date().toISOString(),
            basedOnExperiments: this.experiments.length,
            metadata: this.metadata,
            insights
        };
    }

    /**
     * Obtenir une analyse complète pour l'UI
     */
    getFullAnalysis() {
        this.loadExperiments();

        return {
            experiments: this.experiments,
            metadata: this.metadata,
            blockSizeImpact: this.analyzeBlockSizeImpact(),
            blockFrequencyImpact: this.analyzeBlockFrequencyImpact(),
            optimalConfigs: {
                balanced: this.findOptimalConfiguration('balanced'),
                throughput: this.findOptimalConfiguration('throughput'),
                latency: this.findOptimalConfiguration('latency'),
                reliability: this.findOptimalConfiguration('reliability')
            },
            statistics: this.calculateStatistics()
        };
    }

    /**
     * Calculer les statistiques globales
     */
    calculateStatistics() {
        if (this.experiments.length === 0) {
            return null;
        }

        const tpsValues = this.experiments.map(e => e.tps);
        const latencyValues = this.experiments.map(e => e.latencyMs);
        const successRates = this.experiments.map(e => e.successRate);

        return {
            tps: {
                min: Math.min(...tpsValues),
                max: Math.max(...tpsValues),
                avg: (tpsValues.reduce((a, b) => a + b, 0) / tpsValues.length).toFixed(2)
            },
            latency: {
                min: Math.min(...latencyValues),
                max: Math.max(...latencyValues),
                avg: (latencyValues.reduce((a, b) => a + b, 0) / latencyValues.length).toFixed(0)
            },
            successRate: {
                min: Math.min(...successRates).toFixed(2),
                max: Math.max(...successRates).toFixed(2),
                avg: (successRates.reduce((a, b) => a + b, 0) / successRates.length).toFixed(2)
            },
            totalTransactions: this.experiments.reduce((sum, e) => sum + e.totalTransactions, 0)
        };
    }

    /**
     * Générer la conclusion sur l'impact de la taille des blocs
     */
    generateBlockSizeConclusion(analysis) {
        if (!analysis || analysis.length === 0) {
            return 'Données insuffisantes pour analyser l\'impact de la taille des blocs.';
        }

        const avgTpsImprovement = analysis.reduce((sum, a) => sum + a.tpsImprovement, 0) / analysis.length;
        const avgLatencyChange = analysis.reduce((sum, a) => sum + a.latencyChange, 0) / analysis.length;

        if (avgTpsImprovement > 50 && avgLatencyChange < 30) {
            return `Augmenter la taille des blocs améliore significativement le TPS (+${avgTpsImprovement.toFixed(0)}%) avec impact latence modéré (+${avgLatencyChange.toFixed(0)}%).`;
        } else if (avgLatencyChange > 60) {
            return `Attention: l\'augmentation de taille augmente fortement la latence (+${avgLatencyChange.toFixed(0)}%). Privilégier des blocs plus petits.`;
        } else {
            return `Impact modéré de la taille des blocs. TPS: +${avgTpsImprovement.toFixed(0)}%, Latence: +${avgLatencyChange.toFixed(0)}%.`;
        }
    }

    /**
     * Générer la conclusion sur l'impact de la fréquence
     */
    generateFrequencyConclusion(analysis) {
        if (!analysis || analysis.length === 0) {
            return 'Données insuffisantes pour analyser l\'impact de la fréquence.';
        }

        const avgLatencyImprovement = analysis.reduce((sum, a) => sum + a.latencyImprovement, 0) / analysis.length;

        if (avgLatencyImprovement > 60) {
            return `Augmenter la fréquence (réduire l\'interval) réduit fortement la latence (-${avgLatencyImprovement.toFixed(0)}%). Recommandé pour applications temps-réel.`;
        } else if (avgLatencyImprovement < 20) {
            return `Impact faible de la fréquence sur la latence (-${avgLatencyImprovement.toFixed(0)}%). Autres facteurs plus importants.`;
        } else {
            return `Fréquence modérément impactante sur la latence (-${avgLatencyImprovement.toFixed(0)}%). Ajuster selon besoins.`;
        }
    }
}

module.exports = ExperimentAnalyzer;
