import React, { useState, useEffect, useMemo } from 'react';
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, ComposedChart, Area, RadarChart, PolarGrid, PolarAngleAxis, 
  PolarRadiusAxis, Radar
} from 'recharts';
import {
  Activity, TrendingUp, Zap, Clock, CheckCircle, AlertTriangle,
  RefreshCw, Database, Target, Settings, GitBranch, Layers, Timer
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';

/**
 * Analyse Blockchain - Impact Taille/Fréquence des Blocs
 * Analyse les données RÉELLES des expériences
 */
export default function BlockchainAnalysis() {
  const [experiments, setExperiments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdate, setLastUpdate] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch('http://localhost:3000/api/experiments/results/all');
      const data = await response.json();
      
      if (data.success && data.data?.length > 0) {
        const transformed = data.data.map(r => {
          const d = r.data || {};
          return {
            config: r.config,
            description: d.description || r.config,
            batchTimeout: d.batchTimeout || 'N/A',
            batchTimeoutMs: parseInt(d.batchTimeout) * 1000 || 0,
            maxMessageCount: d.maxMessageCount || 0,
            tps: d.tps || 0,
            avgLatency: d.avgLatency || 0,
            p50Latency: d.p50Latency || 0,
            p95Latency: d.p95Latency || 0,
            p99Latency: d.p99Latency || 0,
            successRate: d.successRate || 0,
            totalTx: d.totalTransactions || 0,
            writeTps: d.writeTps || 0,
            readTps: d.readTps || 0,
            errors: d.errors || [],
            duration: d.durationSec || 0
          };
        });
        setExperiments(transformed);
      } else {
        setError('Aucune donnée disponible');
      }
      setLastUpdate(new Date());
    } catch (err) {
      console.error('Error loading data:', err);
      setError(`Erreur: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // === ANALYSE PAR BATCH TIMEOUT ===
  const timeoutAnalysis = useMemo(() => {
    if (experiments.length === 0) return [];
    
    const byTimeout = {};
    experiments.forEach(exp => {
      const key = exp.batchTimeout;
      if (!byTimeout[key]) byTimeout[key] = [];
      byTimeout[key].push(exp);
    });

    return Object.entries(byTimeout).map(([timeout, exps]) => ({
      timeout,
      avgTps: exps.reduce((s, e) => s + e.tps, 0) / exps.length,
      avgLatency: exps.reduce((s, e) => s + e.avgLatency, 0) / exps.length,
      avgP95: exps.reduce((s, e) => s + e.p95Latency, 0) / exps.length,
      avgSuccess: exps.reduce((s, e) => s + e.successRate, 0) / exps.length,
      count: exps.length
    })).sort((a, b) => parseInt(a.timeout) - parseInt(b.timeout));
  }, [experiments]);

  // === ANALYSE PAR MAX MESSAGE COUNT ===
  const blockSizeAnalysis = useMemo(() => {
    if (experiments.length === 0) return [];
    
    const bySize = {};
    experiments.forEach(exp => {
      const key = exp.maxMessageCount;
      if (!bySize[key]) bySize[key] = [];
      bySize[key].push(exp);
    });

    return Object.entries(bySize).map(([size, exps]) => ({
      size: parseInt(size),
      avgTps: exps.reduce((s, e) => s + e.tps, 0) / exps.length,
      avgLatency: exps.reduce((s, e) => s + e.avgLatency, 0) / exps.length,
      avgP95: exps.reduce((s, e) => s + e.p95Latency, 0) / exps.length,
      avgSuccess: exps.reduce((s, e) => s + e.successRate, 0) / exps.length,
      count: exps.length
    })).sort((a, b) => a.size - b.size);
  }, [experiments]);

  // === IMPACT ANALYSIS ===
  const impactAnalysis = useMemo(() => {
    if (experiments.length < 2) return null;

    // Trouver les configs pour comparer
    const fast = experiments.find(e => e.batchTimeout === '1s');
    const slow = experiments.find(e => e.batchTimeout === '5s' && e.maxMessageCount === 10);
    const large = experiments.find(e => e.maxMessageCount === 100);
    const small = experiments.find(e => e.maxMessageCount === 10 && e.batchTimeout === '1s');

    const timeoutImpact = fast && slow ? {
      tpsDiff: ((fast.tps - slow.tps) / slow.tps * 100).toFixed(1),
      latencyDiff: ((slow.avgLatency - fast.avgLatency) / slow.avgLatency * 100).toFixed(1),
      conclusion: fast.tps > slow.tps 
        ? '⚡ BatchTimeout court = meilleur TPS' 
        : '🐢 BatchTimeout long = meilleur TPS'
    } : null;

    const sizeImpact = small && large ? {
      tpsDiff: ((large.tps - small.tps) / small.tps * 100).toFixed(1),
      latencyDiff: ((large.avgLatency - small.avgLatency) / small.avgLatency * 100).toFixed(1),
      conclusion: Math.abs(large.tps - small.tps) < 0.5
        ? '📊 Taille des blocs a peu d\'impact sur TPS avec timeout long'
        : large.tps > small.tps 
          ? '📦 Blocs plus grands = meilleur débit'
          : '📦 Petits blocs = meilleur débit'
    } : null;

    return { timeoutImpact, sizeImpact };
  }, [experiments]);

  // === RENDER ===
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <Database className="w-16 h-16 text-blue-400 mx-auto animate-pulse" />
          <p className="text-slate-400 mt-4">Chargement de l'analyse...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-3">
            <Layers className="w-8 h-8 text-blue-400" />
            Analyse Blockchain - Impact Taille & Fréquence
          </h1>
          <p className="text-slate-400 mt-1">
            Étude de l'impact de BatchTimeout et MaxMessageCount sur les performances
            {lastUpdate && ` • ${lastUpdate.toLocaleTimeString('fr-FR')}`}
          </p>
        </div>
        <button 
          onClick={loadData}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
          Actualiser
        </button>
      </div>

      {error && (
        <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-4 text-red-300">
          <AlertTriangle className="w-5 h-5 inline mr-2" />
          {error}
        </div>
      )}

      {experiments.length === 0 && !loading && (
        <Card className="p-12 text-center">
          <Database className="w-16 h-16 text-slate-600 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-slate-200 mb-2">Aucune expérience trouvée</h2>
          <p className="text-slate-400">Exécutez les benchmarks pour générer des données.</p>
        </Card>
      )}

      {experiments.length > 0 && (
        <>
          {/* Résumé Metrics */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card className="bg-gradient-to-br from-blue-600/20 to-blue-800/20 border-blue-500/30">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-slate-400 text-sm">Configurations Testées</p>
                    <p className="text-3xl font-bold text-blue-400">{experiments.length}</p>
                  </div>
                  <Settings className="w-10 h-10 text-blue-400/50" />
                </div>
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-green-600/20 to-green-800/20 border-green-500/30">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-slate-400 text-sm">Meilleur TPS</p>
                    <p className="text-3xl font-bold text-green-400">
                      {Math.max(...experiments.map(e => e.tps)).toFixed(2)}
                    </p>
                  </div>
                  <Zap className="w-10 h-10 text-green-400/50" />
                </div>
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-yellow-600/20 to-yellow-800/20 border-yellow-500/30">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-slate-400 text-sm">Meilleure Latence</p>
                    <p className="text-3xl font-bold text-yellow-400">
                      {Math.min(...experiments.map(e => e.avgLatency)).toFixed(0)}ms
                    </p>
                  </div>
                  <Timer className="w-10 h-10 text-yellow-400/50" />
                </div>
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-purple-600/20 to-purple-800/20 border-purple-500/30">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-slate-400 text-sm">Transactions Totales</p>
                    <p className="text-3xl font-bold text-purple-400">
                      {experiments.reduce((s, e) => s + e.totalTx, 0)}
                    </p>
                  </div>
                  <Activity className="w-10 h-10 text-purple-400/50" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Impact Analysis */}
          {impactAnalysis && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Impact BatchTimeout */}
              {impactAnalysis.timeoutImpact && (
                <Card className="border-blue-500/30">
                  <CardHeader>
                    <CardTitle className="text-blue-400 flex items-center gap-2">
                      <Timer className="w-5 h-5" />
                      Impact de BatchTimeout
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex justify-between items-center p-3 bg-slate-700/30 rounded">
                      <span className="text-slate-300">Différence TPS (1s vs 5s)</span>
                      <span className={`font-bold ${parseFloat(impactAnalysis.timeoutImpact.tpsDiff) > 0 ? 'text-green-400' : 'text-red-400'}`}>
                        {impactAnalysis.timeoutImpact.tpsDiff > 0 ? '+' : ''}{impactAnalysis.timeoutImpact.tpsDiff}%
                      </span>
                    </div>
                    <div className="flex justify-between items-center p-3 bg-slate-700/30 rounded">
                      <span className="text-slate-300">Amélioration Latence</span>
                      <span className={`font-bold ${parseFloat(impactAnalysis.timeoutImpact.latencyDiff) > 0 ? 'text-green-400' : 'text-red-400'}`}>
                        {impactAnalysis.timeoutImpact.latencyDiff > 0 ? '+' : ''}{impactAnalysis.timeoutImpact.latencyDiff}%
                      </span>
                    </div>
                    <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded text-blue-300 text-sm">
                      {impactAnalysis.timeoutImpact.conclusion}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Impact Taille Bloc */}
              {impactAnalysis.sizeImpact && (
                <Card className="border-purple-500/30">
                  <CardHeader>
                    <CardTitle className="text-purple-400 flex items-center gap-2">
                      <Layers className="w-5 h-5" />
                      Impact de MaxMessageCount
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex justify-between items-center p-3 bg-slate-700/30 rounded">
                      <span className="text-slate-300">Différence TPS (10 vs 100)</span>
                      <span className={`font-bold ${parseFloat(impactAnalysis.sizeImpact.tpsDiff) > 0 ? 'text-green-400' : 'text-red-400'}`}>
                        {impactAnalysis.sizeImpact.tpsDiff > 0 ? '+' : ''}{impactAnalysis.sizeImpact.tpsDiff}%
                      </span>
                    </div>
                    <div className="flex justify-between items-center p-3 bg-slate-700/30 rounded">
                      <span className="text-slate-300">Impact Latence</span>
                      <span className={`font-bold ${parseFloat(impactAnalysis.sizeImpact.latencyDiff) > 0 ? 'text-red-400' : 'text-green-400'}`}>
                        {impactAnalysis.sizeImpact.latencyDiff > 0 ? '+' : ''}{impactAnalysis.sizeImpact.latencyDiff}%
                      </span>
                    </div>
                    <div className="p-3 bg-purple-500/10 border border-purple-500/30 rounded text-purple-300 text-sm">
                      {impactAnalysis.sizeImpact.conclusion}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          {/* Graphiques */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* TPS par BatchTimeout */}
            <Card>
              <CardHeader>
                <CardTitle className="text-slate-200">
                  ⏱️ TPS par BatchTimeout
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={timeoutAnalysis}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="timeout" stroke="#94a3b8" />
                    <YAxis stroke="#94a3b8" />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}
                      labelStyle={{ color: '#e2e8f0' }}
                    />
                    <Bar dataKey="avgTps" fill="#3b82f6" name="TPS Moyen" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Latence par BatchTimeout */}
            <Card>
              <CardHeader>
                <CardTitle className="text-slate-200">
                  📊 Latence par BatchTimeout
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={280}>
                  <ComposedChart data={timeoutAnalysis}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="timeout" stroke="#94a3b8" />
                    <YAxis stroke="#94a3b8" />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}
                      formatter={(value) => [`${value.toFixed(0)}ms`]}
                    />
                    <Legend />
                    <Bar dataKey="avgLatency" fill="#8b5cf6" name="Latence Moy" radius={[4, 4, 0, 0]} />
                    <Line type="monotone" dataKey="avgP95" stroke="#f59e0b" name="P95" strokeWidth={2} />
                  </ComposedChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Impact MaxMessageCount */}
            <Card>
              <CardHeader>
                <CardTitle className="text-slate-200">
                  📦 TPS par MaxMessageCount
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={blockSizeAnalysis}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="size" stroke="#94a3b8" />
                    <YAxis stroke="#94a3b8" />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569' }}
                    />
                    <Bar dataKey="avgTps" fill="#10b981" name="TPS Moyen" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Comparaison globale */}
            <Card>
              <CardHeader>
                <CardTitle className="text-slate-200">
                  🎯 Vue d'ensemble - Toutes Configurations
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={280}>
                  <ComposedChart data={experiments.map(e => ({
                    name: e.config,
                    tps: e.tps,
                    latency: e.avgLatency / 100,
                    success: e.successRate
                  }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                    <YAxis yAxisId="left" stroke="#3b82f6" />
                    <YAxis yAxisId="right" orientation="right" stroke="#10b981" />
                    <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569' }} />
                    <Legend />
                    <Bar yAxisId="left" dataKey="tps" fill="#3b82f6" name="TPS" />
                    <Line yAxisId="right" type="monotone" dataKey="latency" stroke="#f59e0b" name="Latence (×100ms)" />
                  </ComposedChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {/* Tableau Détaillé */}
          <Card>
            <CardHeader>
              <CardTitle className="text-slate-200">📋 Données Détaillées des Expériences</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-600 bg-slate-700/50">
                      <th className="text-left p-3 text-slate-200">Configuration</th>
                      <th className="text-center p-3 text-slate-200">BatchTimeout</th>
                      <th className="text-center p-3 text-slate-200">MaxMsg</th>
                      <th className="text-right p-3 text-slate-200">TPS</th>
                      <th className="text-right p-3 text-slate-200">Latence Moy</th>
                      <th className="text-right p-3 text-slate-200">P95</th>
                      <th className="text-right p-3 text-slate-200">Succès</th>
                      <th className="text-right p-3 text-slate-200">Durée</th>
                    </tr>
                  </thead>
                  <tbody>
                    {experiments
                      .sort((a, b) => b.tps - a.tps)
                      .map((exp, idx) => (
                      <tr key={idx} className={`border-b border-slate-700 hover:bg-slate-700/30 ${
                        idx === 0 ? 'bg-green-500/10' : ''
                      }`}>
                        <td className="p-3 text-slate-200 font-medium">
                          {idx === 0 && '🏆 '}{exp.description}
                        </td>
                        <td className="text-center p-3 text-slate-300">{exp.batchTimeout}</td>
                        <td className="text-center p-3 text-slate-300">{exp.maxMessageCount}</td>
                        <td className="text-right p-3 font-bold text-blue-400">{exp.tps.toFixed(2)}</td>
                        <td className="text-right p-3 text-slate-300">{exp.avgLatency.toFixed(0)}ms</td>
                        <td className="text-right p-3 text-yellow-400">{exp.p95Latency}ms</td>
                        <td className="text-right p-3">
                          <span className={exp.successRate >= 95 ? 'text-green-400' : 'text-orange-400'}>
                            {exp.successRate}%
                          </span>
                        </td>
                        <td className="text-right p-3 text-slate-400">{exp.duration.toFixed(1)}s</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Conclusions */}
          <Card className="border-green-500/30">
            <CardHeader>
              <CardTitle className="text-green-400 flex items-center gap-2">
                <Target className="w-5 h-5" />
                Conclusions de l'Analyse
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="p-4 bg-green-500/10 border-l-4 border-green-500 rounded">
                  <h4 className="font-semibold text-green-400">✅ Configuration Optimale</h4>
                  <p className="text-slate-300 mt-1">
                    {experiments.sort((a, b) => b.tps - a.tps)[0]?.description || 'N/A'} 
                    {' '}avec TPS = {experiments.sort((a, b) => b.tps - a.tps)[0]?.tps.toFixed(2) || 'N/A'}
                  </p>
                </div>

                <div className="p-4 bg-blue-500/10 border-l-4 border-blue-500 rounded">
                  <h4 className="font-semibold text-blue-400">⏱️ Impact du BatchTimeout</h4>
                  <p className="text-slate-300 mt-1">
                    Un BatchTimeout plus court (1s) offre généralement un meilleur débit (TPS) 
                    car les blocs sont créés plus fréquemment.
                  </p>
                </div>

                <div className="p-4 bg-purple-500/10 border-l-4 border-purple-500 rounded">
                  <h4 className="font-semibold text-purple-400">📦 Impact de MaxMessageCount</h4>
                  <p className="text-slate-300 mt-1">
                    La taille maximale des blocs a un impact moindre avec un timeout court. 
                    Avec timeout long (5s), plus de messages s'accumulent avant création du bloc.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
