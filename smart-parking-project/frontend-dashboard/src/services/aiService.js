/**
 * AI Agent Service - Communication avec le service AI (port 3002)
 * Ce service fournit des prédictions, recommandations et insights
 */

const AI_AGENT_URL = import.meta.env.VITE_AI_AGENT_URL || 'http://localhost:3002';

class AIService {
  constructor() {
    this.baseUrl = AI_AGENT_URL;
    this.cache = new Map();
    this.cacheTimeout = 30000; // 30 secondes
  }

  /**
   * Helper pour les requêtes avec cache
   */
  async fetchWithCache(endpoint, options = {}) {
    const cacheKey = `${endpoint}-${JSON.stringify(options)}`;
    const cached = this.cache.get(cacheKey);
    
    if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
      return cached.data;
    }

    try {
      const response = await fetch(`${this.baseUrl}${endpoint}`, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...options.headers
        }
      });

      if (!response.ok) {
        throw new Error(`AI Agent error: ${response.status}`);
      }

      const data = await response.json();
      
      this.cache.set(cacheKey, {
        data,
        timestamp: Date.now()
      });

      return data;
    } catch (error) {
      // Propagate error so UI can display it (no fallback)
      throw new Error('AI Agent non disponible: ' + error.message);
    }
  }

  /**
   * Vérifier la santé de l'AI Agent
   */
  async checkHealth() {
    try {
      const response = await fetch(`${this.baseUrl}/health`);
      return response.ok;
    } catch {
      return false;
    }
  }

  /**
   * Obtenir les prédictions de disponibilité parking
   */
  async getParkingPredictions(zone = 'all', time = null) {
    const params = new URLSearchParams();
    if (zone) params.append('zone', zone);
    if (time) params.append('time', time);
    
    return this.fetchWithCache(`/api/predictions/parking?${params}`);
  }

  /**
   * Obtenir les prédictions de performance blockchain
   */
  async getPerformancePredictions(currentTps = 10) {
    return this.fetchWithCache(`/api/predictions/performance?tps=${currentTps}`);
  }

  /**
   * Obtenir les recommandations de configuration blockchain
   */
  async getBlockchainRecommendations(targetTps = 10, maxLatency = 500) {
    return this.fetchWithCache(
      `/api/recommendations/blockchain?targetTps=${targetTps}&maxLatency=${maxLatency}`
    );
  }

  /**
   * Obtenir les recommandations de parking
   */
  async getParkingRecommendations() {
    return this.fetchWithCache('/api/recommendations/parking');
  }

  /**
   * Obtenir les insights généraux
   */
  async getInsights() {
    return this.fetchWithCache('/api/insights');
  }

  // ============================================
  // EXPERIMENT ANALYSIS (Real Data from benchmark)
  // ============================================

  /**
   * Obtenir les données brutes des expériences
   */
  async getExperiments() {
    return this.fetchWithCache('/api/experiments');
  }

  /**
   * Obtenir l'analyse complète des expériences
   */
  async getExperimentsAnalysis() {
    return this.fetchWithCache('/api/experiments/analysis');
  }

  /**
   * Obtenir l'analyse de l'impact de la taille des blocs
   */
  async getBlockSizeImpact() {
    return this.fetchWithCache('/api/experiments/block-size-impact');
  }

  /**
   * Obtenir l'analyse de l'impact de la fréquence des blocs
   */
  async getBlockFrequencyImpact() {
    return this.fetchWithCache('/api/experiments/block-frequency-impact');
  }

  /**
   * Obtenir la configuration optimale
   * @param {string} priority - 'balanced', 'throughput', 'latency', 'reliability'
   */
  async getOptimalConfiguration(priority = 'balanced') {
    return this.fetchWithCache(`/api/experiments/optimal?priority=${priority}`);
  }

  /**
   * Recharger les données d'expériences
   */
  async reloadExperiments() {
    return this.fetchWithCache('/api/experiments/reload', {
      method: 'POST'
    });
  }

  /**
   * Analyser une expérience
   */
  async analyzeExperiment(experimentId) {
    return this.fetchWithCache('/api/analysis/experiment', {
      method: 'POST',
      body: JSON.stringify({ experimentId })
    });
  }

  /**
   * Comparer des configurations
   */
  async compareConfigurations(configs) {
    return this.fetchWithCache('/api/analysis/compare-configs', {
      method: 'POST',
      body: JSON.stringify({ configs })
    });
  }

  /**
   * Générer des prédictions simulées si l'AI Agent n'est pas disponible
   */
  generateMockPredictions(spots = []) {
    const zones = ['A', 'B', 'C', 'D'];
    const currentHour = new Date().getHours();
    
    // Simulation basée sur l'heure
    const isPeakHour = (currentHour >= 8 && currentHour <= 10) || 
                       (currentHour >= 17 && currentHour <= 19);
    
    return {
      timestamp: new Date().toISOString(),
      predictions: zones.map(zone => {
        const zoneSpots = spots.filter(s => s.zone === zone || s.id?.startsWith(zone));
        const occupied = zoneSpots.filter(s => s.status === 'occupied').length;
        const total = zoneSpots.length || 25;
        const occupancyRate = (occupied / total) * 100;
        
        // Prédiction basée sur l'heure et le taux actuel
        let predictedChange = isPeakHour ? 15 : -10;
        if (occupancyRate > 80) predictedChange = 5;
        if (occupancyRate < 30) predictedChange = -5;
        
        const predictedOccupancy = Math.min(100, Math.max(0, occupancyRate + predictedChange));
        
        return {
          zone,
          currentOccupancy: occupancyRate.toFixed(1),
          predictedOccupancy: predictedOccupancy.toFixed(1),
          trend: predictedChange > 0 ? 'increasing' : 'decreasing',
          confidence: isPeakHour ? 85 : 70,
          peakTime: isPeakHour ? 'now' : (currentHour < 17 ? '17:00-19:00' : '08:00-10:00'),
          recommendation: occupancyRate > 70 
            ? `Zone ${zone} sera saturée. Recommandez Zone ${zones.find(z => z !== zone)}`
            : `Zone ${zone} a de bonnes disponibilités`
        };
      }),
      globalInsight: isPeakHour 
        ? '🚨 Heure de pointe détectée. Augmentation du trafic attendue.'
        : '✅ Période calme. Bonnes disponibilités globales.'
    };
  }

  /**
   * Générer des recommandations blockchain simulées
   */
  generateMockBlockchainRecommendations(currentConfig = {}) {
    const { blockInterval = 2, batchSize = 10, currentTps = 1.5, currentLatency = 650 } = currentConfig;
    
    // Logique de recommandation basée sur les performances actuelles
    let recommendedInterval = blockInterval;
    let recommendedBatchSize = batchSize;
    let explanation = [];

    if (currentLatency > 800) {
      recommendedInterval = Math.max(1, blockInterval - 1);
      explanation.push('Latence élevée détectée. Réduire BlockInterval pour accélérer la validation.');
    }

    if (currentTps < 2) {
      recommendedBatchSize = Math.min(100, batchSize + 20);
      explanation.push('TPS faible. Augmenter BatchSize pour traiter plus de transactions par bloc.');
    }

    if (currentLatency < 400 && currentTps > 5) {
      explanation.push('Configuration optimale détectée. Maintenir les paramètres actuels.');
    }

    return {
      timestamp: new Date().toISOString(),
      currentConfig: {
        blockInterval,
        batchSize,
        tps: currentTps,
        latency: currentLatency
      },
      recommendedConfig: {
        blockInterval: recommendedInterval,
        batchSize: recommendedBatchSize,
        expectedTps: (currentTps * (recommendedBatchSize / batchSize)).toFixed(2),
        expectedLatency: Math.round(currentLatency * (recommendedInterval / blockInterval))
      },
      explanation,
      confidence: 75,
      impact: {
        tpsChange: `+${((recommendedBatchSize / batchSize - 1) * 100).toFixed(0)}%`,
        latencyChange: `${((recommendedInterval / blockInterval - 1) * 100).toFixed(0)}%`
      }
    };
  }

  /**
   * Générer des insights simulés
   */
  generateMockInsights(stats = {}) {
    const insights = [];
    const { tps = 1.5, latency = 650, occupancy = 45, evUsage = 30 } = stats;

    // Insight performance
    if (latency > 700) {
      insights.push({
        type: 'warning',
        category: 'blockchain',
        title: 'Latence élevée détectée',
        message: `La latence actuelle (${latency}ms) dépasse le seuil optimal de 500ms. Cela peut affecter l'expérience utilisateur.`,
        recommendation: 'Considérez réduire le BlockInterval ou augmenter les ressources des peers.',
        priority: 'high'
      });
    }

    // Insight parking
    if (occupancy > 80) {
      insights.push({
        type: 'alert',
        category: 'parking',
        title: 'Saturation parking imminente',
        message: `Taux d'occupation à ${occupancy}%. Risque de saturation dans les 30 prochaines minutes.`,
        recommendation: 'Activez la tarification dynamique ou redirigez vers les zones moins occupées.',
        priority: 'high'
      });
    }

    // Insight EV
    if (evUsage < 40) {
      insights.push({
        type: 'info',
        category: 'ev',
        title: 'Bornes EV sous-utilisées',
        message: `Seulement ${evUsage}% des bornes EV sont utilisées. Potentiel d'optimisation.`,
        recommendation: 'Proposez des promotions pour les véhicules électriques.',
        priority: 'low'
      });
    }

    // Insight positif
    if (tps > 2 && latency < 500) {
      insights.push({
        type: 'success',
        category: 'blockchain',
        title: 'Performance blockchain optimale',
        message: `TPS: ${tps}, Latence: ${latency}ms. La blockchain fonctionne de manière optimale.`,
        recommendation: 'Maintenez la configuration actuelle.',
        priority: 'low'
      });
    }

    // Insight par défaut si aucun
    if (insights.length === 0) {
      insights.push({
        type: 'info',
        category: 'general',
        title: 'Système stable',
        message: 'Tous les indicateurs sont dans les normes. Le système fonctionne correctement.',
        recommendation: 'Continuez la surveillance régulière.',
        priority: 'low'
      });
    }

    return {
      timestamp: new Date().toISOString(),
      insights,
      summary: {
        total: insights.length,
        high: insights.filter(i => i.priority === 'high').length,
        medium: insights.filter(i => i.priority === 'medium').length,
        low: insights.filter(i => i.priority === 'low').length
      }
    };
  }
}

// Singleton
const aiService = new AIService();
export default aiService;
