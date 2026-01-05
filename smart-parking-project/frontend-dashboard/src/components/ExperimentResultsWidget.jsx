import { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from './ui/Card';

export function ExperimentResultsWidget({ compact = false }) {
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadResults();
    const interval = setInterval(loadResults, 10000); // Refresh every 10s
    return () => clearInterval(interval);
  }, []);

  const loadResults = async () => {
    try {
      const response = await fetch('http://localhost:3000/api/experiments/results/all');
      const data = await response.json();
      if (data.success) {
        setResults(data.data);
      }
      setLoading(false);
    } catch (err) {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="text-slate-400">Chargement...</div>;
  }

  if (results.length === 0) {
    return (
      <Card>
        <CardContent>
          <p className="text-slate-400 text-center py-4">
            Aucun résultat d'expérience disponible. Exécutez d'abord les tests.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (compact) {
    // Compact view for Dashboard
    const topConfigs = results
      .sort((a, b) => (b.data.tps || 0) - (a.data.tps || 0))
      .slice(0, 3);

    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">🏆 Top 3 Configurations (TPS)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {topConfigs.map((r, idx) => (
              <div key={idx} className="flex justify-between items-center p-3 bg-slate-700/50 rounded-lg border border-slate-600">
                <span className="font-medium text-slate-200">{idx + 1}. {r.config}</span>
                <div className="text-right">
                  <div className="font-bold text-blue-400">{r.data.tps?.toFixed(2)} TPS</div>
                  <div className="text-xs text-slate-400">{r.data.avgLatency?.toFixed(0)}ms latence</div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  // Full table view for AI Analysis
  return (
    <Card>
      <CardHeader>
        <CardTitle>📊 Résultats des Expériences</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-600 bg-slate-700/50">
                <th className="text-left p-3 font-semibold text-slate-200">Config</th>
                <th className="text-right p-3 font-semibold text-slate-200">TPS</th>
                <th className="text-right p-3 font-semibold text-slate-200">P50</th>
                <th className="text-right p-3 font-semibold text-slate-200">P95</th>
                <th className="text-right p-3 font-semibold text-slate-200">P99</th>
                <th className="text-right p-3 font-semibold text-slate-200">Total TX</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r, idx) => (
                <tr key={idx} className="border-b border-slate-700 hover:bg-slate-700/30">
                  <td className="p-3 font-medium text-slate-200">{r.config}</td>
                  <td className="text-right p-3 font-bold text-blue-400">
                    {r.data.tps?.toFixed(2) || 0}
                  </td>
                  <td className="text-right p-3 text-slate-300">{r.data.p50Latency || 0}ms</td>
                  <td className="text-right p-3 text-slate-300">{r.data.p95Latency || 0}ms</td>
                  <td className="text-right p-3 text-slate-300">{r.data.p99Latency || 0}ms</td>
                  <td className="text-right p-3 text-slate-300">{r.data.totalTransactions || 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
