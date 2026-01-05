import { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell
} from 'recharts';
import { 
  FileJson, RefreshCw, Download, CheckCircle, XCircle, 
  Clock, Zap, Database, AlertTriangle, ChevronDown, ChevronUp
} from 'lucide-react';

/**
 * Résultats Expériences - Données Brutes & Transactions
 * Affiche les résultats détaillés sans analyse AI (celle-ci est dans AIAgent)
 */
export default function ExperimentResults() {
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedConfig, setExpandedConfig] = useState(null);
  const [lastUpdate, setLastUpdate] = useState(null);

  useEffect(() => {
    loadResults();
  }, []);

  const loadResults = async () => {
    try {
      setLoading(true);
      const response = await fetch('http://localhost:3000/api/experiments/results/all');
      const data = await response.json();
      
      if (data.success && data.data) {
        setResults(data.data);
        setError(null);
      } else {
        setError(data.error || 'Échec du chargement');
      }
      setLastUpdate(new Date());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const exportToJSON = () => {
    const dataStr = JSON.stringify(results, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `experiments_export_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <Database className="w-16 h-16 text-blue-400 mx-auto animate-pulse" />
          <p className="text-slate-400 mt-4">Chargement des résultats...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Card className="p-8 text-center max-w-md">
          <AlertTriangle className="w-16 h-16 text-red-400 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-red-400 mb-2">Erreur</h2>
          <p className="text-slate-400 mb-4">{error}</p>
          <button 
            onClick={loadResults}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            Réessayer
          </button>
        </Card>
      </div>
    );
  }

  if (results.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Card className="p-8 text-center max-w-md">
          <FileJson className="w-16 h-16 text-slate-600 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-slate-200 mb-2">Aucun Résultat</h2>
          <p className="text-slate-400 mb-4">Exécutez les tests pour générer des données.</p>
          <code className="bg-slate-900 px-4 py-2 rounded text-green-400 text-sm block">
            cd experiment-scripts && node run_experiment.js
          </code>
        </Card>
      </div>
    );
  }

  // Colors for pie chart
  const COLORS = ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b'];

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-3">
            <FileJson className="w-8 h-8 text-green-400" />
            Résultats des Expériences
          </h1>
          <p className="text-slate-400 mt-1">
            {results.length} fichiers chargés depuis /experiments
            {lastUpdate && ` • ${lastUpdate.toLocaleTimeString('fr-FR')}`}
          </p>
        </div>
        <div className="flex gap-3">
          <button 
            onClick={exportToJSON}
            className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
          >
            <Download className="w-4 h-4" />
            Exporter JSON
          </button>
          <button 
            onClick={loadResults}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Actualiser
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {results.map((r, idx) => (
          <Card 
            key={idx} 
            className={`cursor-pointer transition-all hover:scale-105 ${
              expandedConfig === r.config ? 'ring-2 ring-blue-500' : ''
            }`}
            onClick={() => setExpandedConfig(expandedConfig === r.config ? null : r.config)}
          >
            <CardContent className="pt-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-lg font-bold text-slate-200">{r.config}</span>
                {expandedConfig === r.config ? 
                  <ChevronUp className="w-5 h-5 text-slate-400" /> : 
                  <ChevronDown className="w-5 h-5 text-slate-400" />
                }
              </div>
              <p className="text-slate-500 text-sm mb-3">{r.data?.description || r.config}</p>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">TPS</span>
                  <span className="font-bold text-blue-400">{r.data?.tps?.toFixed(2) || 0}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Succès</span>
                  <span className={`font-bold ${(r.data?.successRate || 0) >= 95 ? 'text-green-400' : 'text-orange-400'}`}>
                    {r.data?.successRate || 0}%
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">TX Total</span>
                  <span className="text-slate-300">{r.data?.totalTransactions || 0}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Expanded Detail View */}
      {expandedConfig && (
        <Card className="border-blue-500/30">
          <CardHeader>
            <CardTitle className="text-blue-400">
              📋 Détails: {expandedConfig}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {(() => {
              const r = results.find(x => x.config === expandedConfig);
              if (!r) return null;
              const data = r.data || {};
              const rawData = r.rawData || {};
              
              return (
                <div className="space-y-6">
                  {/* Metrics Grid */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="p-4 bg-slate-700/30 rounded-lg">
                      <p className="text-slate-400 text-sm">BatchTimeout</p>
                      <p className="text-xl font-bold text-slate-200">{data.batchTimeout}</p>
                    </div>
                    <div className="p-4 bg-slate-700/30 rounded-lg">
                      <p className="text-slate-400 text-sm">MaxMessageCount</p>
                      <p className="text-xl font-bold text-slate-200">{data.maxMessageCount}</p>
                    </div>
                    <div className="p-4 bg-slate-700/30 rounded-lg">
                      <p className="text-slate-400 text-sm">Durée</p>
                      <p className="text-xl font-bold text-slate-200">{data.durationSec?.toFixed(1)}s</p>
                    </div>
                    <div className="p-4 bg-slate-700/30 rounded-lg">
                      <p className="text-slate-400 text-sm">Timestamp</p>
                      <p className="text-sm font-medium text-slate-300">
                        {data.timestamp ? new Date(data.timestamp).toLocaleString('fr-FR') : 'N/A'}
                      </p>
                    </div>
                  </div>

                  {/* Latency Stats */}
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                    <div className="p-4 bg-blue-500/10 border border-blue-500/30 rounded-lg text-center">
                      <p className="text-blue-300 text-sm">Latence Moy</p>
                      <p className="text-2xl font-bold text-blue-400">{data.avgLatency?.toFixed(0)}ms</p>
                    </div>
                    <div className="p-4 bg-green-500/10 border border-green-500/30 rounded-lg text-center">
                      <p className="text-green-300 text-sm">P50</p>
                      <p className="text-2xl font-bold text-green-400">{data.p50Latency}ms</p>
                    </div>
                    <div className="p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-lg text-center">
                      <p className="text-yellow-300 text-sm">P95</p>
                      <p className="text-2xl font-bold text-yellow-400">{data.p95Latency}ms</p>
                    </div>
                    <div className="p-4 bg-orange-500/10 border border-orange-500/30 rounded-lg text-center">
                      <p className="text-orange-300 text-sm">P99</p>
                      <p className="text-2xl font-bold text-orange-400">{data.p99Latency}ms</p>
                    </div>
                    <div className="p-4 bg-purple-500/10 border border-purple-500/30 rounded-lg text-center">
                      <p className="text-purple-300 text-sm">Max</p>
                      <p className="text-2xl font-bold text-purple-400">{data.maxLatency}ms</p>
                    </div>
                  </div>

                  {/* Write vs Read */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="p-4 bg-slate-700/30 rounded-lg">
                      <h4 className="text-slate-200 font-semibold mb-3 flex items-center gap-2">
                        <Zap className="w-4 h-4 text-blue-400" />
                        Écritures (Write)
                      </h4>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-slate-400">TPS</span>
                          <span className="text-blue-400">{data.writeTps?.toFixed(2) || 0}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Latence Moy</span>
                          <span className="text-slate-300">
                            {rawData.metrics?.write?.avgLatency || 'N/A'}ms
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Count</span>
                          <span className="text-slate-300">{rawData.metrics?.write?.count || 0}</span>
                        </div>
                      </div>
                    </div>
                    <div className="p-4 bg-slate-700/30 rounded-lg">
                      <h4 className="text-slate-200 font-semibold mb-3 flex items-center gap-2">
                        <Database className="w-4 h-4 text-green-400" />
                        Lectures (Read)
                      </h4>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-slate-400">TPS</span>
                          <span className="text-green-400">{data.readTps?.toFixed(2) || 0}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Latence Moy</span>
                          <span className="text-slate-300">
                            {rawData.metrics?.read?.avgLatency || 'N/A'}ms
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Count</span>
                          <span className="text-slate-300">{rawData.metrics?.read?.count || 0}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Errors if any */}
                  {data.errors && data.errors.length > 0 && (
                    <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg">
                      <h4 className="text-red-400 font-semibold mb-2">⚠️ Erreurs ({data.errors.length})</h4>
                      <div className="space-y-2 max-h-48 overflow-y-auto">
                        {data.errors.map((err, i) => (
                          <div key={i} className="text-sm p-2 bg-slate-800/50 rounded">
                            <span className="text-red-300">{err.txIndex}</span>
                            <span className="text-slate-500 mx-2">|</span>
                            <span className="text-slate-400">{err.type}</span>
                            <p className="text-slate-500 mt-1 text-xs">{err.error}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </CardContent>
        </Card>
      )}

      {/* Comparison Chart */}
      <Card>
        <CardHeader>
          <CardTitle className="text-slate-200">📊 Comparaison Rapide</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={results.map(r => ({
              name: r.config,
              tps: r.data?.tps || 0,
              success: r.data?.successCount || 0,
              fail: r.data?.failCount || 0
            }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="name" stroke="#94a3b8" />
              <YAxis yAxisId="left" stroke="#3b82f6" />
              <YAxis yAxisId="right" orientation="right" stroke="#10b981" />
              <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569' }} />
              <Legend />
              <Bar yAxisId="left" dataKey="tps" fill="#3b82f6" name="TPS" radius={[4, 4, 0, 0]} />
              <Bar yAxisId="right" dataKey="success" fill="#10b981" name="TX Succès" radius={[4, 4, 0, 0]} />
              <Bar yAxisId="right" dataKey="fail" fill="#ef4444" name="TX Échec" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Raw JSON Preview */}
      <Card>
        <CardHeader>
          <CardTitle className="text-slate-200">🗃️ Fichiers JSON Bruts</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {results.map((r, idx) => (
              <div key={idx} className="p-3 bg-slate-700/30 rounded flex items-center gap-3">
                <FileJson className="w-6 h-6 text-green-400" />
                <div>
                  <p className="text-slate-200 text-sm font-medium">{r.file}</p>
                  <p className="text-slate-500 text-xs">{r.config}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
