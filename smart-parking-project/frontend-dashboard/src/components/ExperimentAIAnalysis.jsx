import { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from './ui/Card';
import { AlertTriangle, TrendingUp, TrendingDown, Info, Zap } from 'lucide-react';

export function ExperimentAIAnalysis() {
  const [results, setResults] = useState([]);
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadResults();
    const interval = setInterval(loadResults, 15000); // Refresh every 15s
    return () => clearInterval(interval);
  }, []);

  const loadResults = async () => {
    try {
      const response = await fetch('http://localhost:3000/api/experiments/results/all');
      const data = await response.json();
      if (data.success && data.data.length > 0) {
        // Transform data to expected format if needed (handle nested metrics)
        const transformedData = data.data.map(r => {
          // Check if data is nested (has metrics.overall) or flat (has tps directly)
          const metrics = r.data.metrics?.overall || r.data;
          const latency = r.data.latency || {};
          return {
            config: r.config,
            file: r.file,
            data: {
              tps: metrics.tps || 0,
              p95Latency: latency.p95 || metrics.p95Latency || 0,
              p99Latency: latency.p99 || metrics.p99Latency || 0,
              avgLatency: parseFloat(metrics.avgLatency) || 0,
              totalTransactions: metrics.count || r.data.totalTransactions || 0,
              successRate: parseFloat(metrics.successRate) || 0,
              batchTimeout: r.data.configDetails?.batchTimeout || r.data.batchTimeout || 'N/A',
              maxMessageCount: r.data.configDetails?.maxMessageCount || r.data.maxMessageCount || 0,
              description: r.data.configDetails?.description || r.data.description || r.config,
              errors: r.data.errors || []
            }
          };
        });
        setResults(transformedData);
        analyzeResults(transformedData);
      }
      setLoading(false);
    } catch (err) {
      console.error('Error loading results:', err);
      setLoading(false);
    }
  };

  const analyzeResults = (data) => {
    if (data.length === 0) return;

    // Find best and worst configurations
    const sortedByTPS = [...data].sort((a, b) => (b.data.tps || 0) - (a.data.tps || 0));
    const sortedByLatency = [...data].sort((a, b) => (a.data.p95Latency || Infinity) - (b.data.p95Latency || Infinity));

    const best = sortedByTPS[0];
    const worst = sortedByTPS[sortedByTPS.length - 1];
    const fastestLatency = sortedByLatency[0];
    const slowestLatency = sortedByLatency[sortedByLatency.length - 1];

    // Calculate averages
    const avgTPS = data.reduce((sum, r) => sum + (r.data.tps || 0), 0) / data.length;
    const avgP95 = data.reduce((sum, r) => sum + (r.data.p95Latency || 0), 0) / data.length;

    // Detect patterns
    const insights = [];
    const alerts = [];

    // TPS Analysis
    if (best.data.tps > avgTPS * 1.5) {
      insights.push({
        type: 'success',
        title: `🏆 Configuration Optimale: ${best.config}`,
        message: `TPS exceptionnel de ${best.data.tps.toFixed(2)}, soit ${((best.data.tps / avgTPS - 1) * 100).toFixed(0)}% au-dessus de la moyenne.`
      });
    }

    // Latency Analysis
    if (fastestLatency.data.p95Latency < avgP95 * 0.7) {
      insights.push({
        type: 'info',
        title: `⚡ Meilleure Latence: ${fastestLatency.config}`,
        message: `P95 de ${fastestLatency.data.p95Latency}ms, ${((1 - fastestLatency.data.p95Latency / avgP95) * 100).toFixed(0)}% plus rapide que la moyenne.`
      });
    }

    // Detect performance issues
    data.forEach(r => {
      if (r.data.tps === 0) {
        alerts.push({
          type: 'error',
          title: `⚠️ Alerte Critique: ${r.config}`,
          message: `TPS nul détecté. Vérifiez la configuration du réseau et les logs.`
        });
      }

      if (r.data.p95Latency > avgP95 * 2) {
        alerts.push({
          type: 'warning',
          title: `🐌 Latence Élevée: ${r.config}`,
          message: `P95 de ${r.data.p95Latency}ms dépasse 2x la moyenne. Impact négatif sur l'expérience utilisateur.`
        });
      }

      if (r.data.totalTransactions < 20) {
        alerts.push({
          type: 'warning',
          title: `📉 Volume Faible: ${r.config}`,
          message: `Seulement ${r.data.totalTransactions} transactions. Résultats peuvent être non représentatifs.`
        });
      }
    });

    // BatchTimeout vs MaxMessageCount Analysis
    const fastConfigs = data.filter(r => r.config.startsWith('fast-'));
    const normalConfigs = data.filter(r => r.config.startsWith('normal-'));
    const slowConfigs = data.filter(r => r.config.startsWith('slow-'));

    const fastAvgTPS = fastConfigs.reduce((s, r) => s + (r.data.tps || 0), 0) / (fastConfigs.length || 1);
    const normalAvgTPS = normalConfigs.reduce((s, r) => s + (r.data.tps || 0), 0) / (normalConfigs.length || 1);
    const slowAvgTPS = slowConfigs.reduce((s, r) => s + (r.data.tps || 0), 0) / (slowConfigs.length || 1);

    if (fastAvgTPS > normalAvgTPS * 1.2) {
      insights.push({
        type: 'success',
        title: '⏱️ Impact BatchTimeout',
        message: `Les configs "fast" (1s) surpassent les "normal" (2s) de ${((fastAvgTPS / normalAvgTPS - 1) * 100).toFixed(0)}%. Recommandation: BatchTimeout=1s.`
      });
    } else if (normalAvgTPS > fastAvgTPS * 1.1) {
      insights.push({
        type: 'info',
        title: '⏱️ BatchTimeout Optimal',
        message: `Les configs "normal" (2s) donnent de meilleurs résultats que "fast" (1s). Recommandation: BatchTimeout=2s pour équilibre performance/stabilité.`
      });
    }

    if (slowAvgTPS < normalAvgTPS * 0.5) {
      alerts.push({
        type: 'warning',
        title: '🐢 BatchTimeout Trop Lent',
        message: `Les configs "slow" (5s) montrent une dégradation significative de ${((1 - slowAvgTPS / normalAvgTPS) * 100).toFixed(0)}%. Éviter BatchTimeout=5s.`
      });
    }

    // Block size analysis
    const smallConfigs = data.filter(r => r.config.endsWith('-small'));
    const mediumConfigs = data.filter(r => r.config.endsWith('-medium'));
    const largeConfigs = data.filter(r => r.config.endsWith('-large'));

    const smallAvgLatency = smallConfigs.reduce((s, r) => s + (r.data.p95Latency || 0), 0) / (smallConfigs.length || 1);
    const largeAvgLatency = largeConfigs.reduce((s, r) => s + (r.data.p95Latency || 0), 0) / (largeConfigs.length || 1);

    if (largeAvgLatency < smallAvgLatency * 0.8) {
      insights.push({
        type: 'success',
        title: '📦 Taille Bloc Optimale',
        message: `Les blocs "large" réduisent la latence P95 de ${((1 - largeAvgLatency / smallAvgLatency) * 100).toFixed(0)}% vs "small". Recommandation: MaxMessageCount=20-50.`
      });
    }

    setAnalysis({
      best,
      worst,
      fastestLatency,
      slowestLatency,
      avgTPS: avgTPS.toFixed(2),
      avgP95: avgP95.toFixed(0),
      insights,
      alerts,
      recommendations: generateRecommendations(data, insights, alerts)
    });
  };

  const generateRecommendations = (data, insights, alerts) => {
    const recs = [];

    const best = [...data].sort((a, b) => (b.data.tps || 0) - (a.data.tps || 0))[0];

    recs.push({
      priority: 'high',
      title: 'Configuration Recommandée',
      message: `Utiliser "${best.config}" comme base (TPS: ${best.data.tps.toFixed(2)}, P95: ${best.data.p95Latency}ms)`
    });

    // Check if any test has TPS=0
    if (alerts.some(a => a.message.includes('TPS nul'))) {
      recs.push({
        priority: 'critical',
        title: 'Action Requise',
        message: 'Redémarrer le backend après chaque changement de configuration pour recharger les certificats TLS.'
      });
    }

    // Performance optimization
    const avgTPS = data.reduce((sum, r) => sum + (r.data.tps || 0), 0) / data.length;
    if (avgTPS < 0.5) {
      recs.push({
        priority: 'medium',
        title: 'Optimisation Performance',
        message: 'TPS global faible. Envisager: augmenter eventsPerSecond, optimiser le chaincode, ou réduire BatchTimeout.'
      });
    }

    return recs;
  };

  if (loading) {
    return <div className="text-slate-400">Analyse en cours...</div>;
  }

  if (!analysis) {
    return (
      <Card>
        <CardContent>
          <p className="text-slate-400 text-center py-4">
            Aucune donnée à analyser. Exécutez d'abord les tests.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-slate-400">🏆 Meilleur TPS</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-400">
              {analysis.best.data.tps.toFixed(2)}
            </div>
            <div className="text-sm text-slate-400">{analysis.best.config}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-slate-400">⚡ Latence Minimale (P95)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-400">
              {analysis.fastestLatency.data.p95Latency}ms
            </div>
            <div className="text-sm text-slate-400">{analysis.fastestLatency.config}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-slate-400">📊 Moyenne TPS</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-400">
              {analysis.avgTPS}
            </div>
            <div className="text-sm text-slate-400">Sur {results.length} configs</div>
          </CardContent>
        </Card>
      </div>

      {/* Alerts */}
      {analysis.alerts.length > 0 && (
        <Card className="border-orange-500/30 bg-orange-500/10">
          <CardHeader>
            <CardTitle className="text-orange-400 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" />
              Alertes Détectées ({analysis.alerts.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {analysis.alerts.map((alert, idx) => (
                <div key={idx} className="p-3 bg-slate-700/50 rounded border border-orange-500/30">
                  <div className="font-semibold text-orange-300">{alert.title}</div>
                  <div className="text-sm text-orange-200/80 mt-1">{alert.message}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Insights */}
      {analysis.insights.length > 0 && (
        <Card className="border-blue-500/30 bg-blue-500/10">
          <CardHeader>
            <CardTitle className="text-blue-400 flex items-center gap-2">
              <Info className="w-5 h-5" />
              Insights & Analyses
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {analysis.insights.map((insight, idx) => (
                <div key={idx} className={`p-3 bg-slate-700/50 rounded border ${
                  insight.type === 'success' ? 'border-green-500/30' : 'border-blue-500/30'
                }`}>
                  <div className={`font-semibold ${
                    insight.type === 'success' ? 'text-green-400' : 'text-blue-400'
                  }`}>{insight.title}</div>
                  <div className={`text-sm mt-1 ${
                    insight.type === 'success' ? 'text-green-300/80' : 'text-blue-300/80'
                  }`}>{insight.message}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recommendations */}
      <Card className="border-purple-500/30 bg-purple-500/10">
        <CardHeader>
          <CardTitle className="text-purple-400 flex items-center gap-2">
            <Zap className="w-5 h-5" />
            Recommandations
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {analysis.recommendations.map((rec, idx) => (
              <div key={idx} className={`p-3 bg-slate-700/50 rounded border ${
                rec.priority === 'critical' ? 'border-red-500/50' :
                rec.priority === 'high' ? 'border-purple-500/30' :
                'border-slate-600'
              }`}>
                <div className="flex items-center gap-2">
                  {rec.priority === 'critical' && <AlertTriangle className="w-4 h-4 text-red-400" />}
                  <div className={`font-semibold ${
                    rec.priority === 'critical' ? 'text-red-400' :
                    rec.priority === 'high' ? 'text-purple-400' :
                    'text-slate-200'
                  }`}>{rec.title}</div>
                </div>
                <div className="text-sm text-slate-300 mt-1">{rec.message}</div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
