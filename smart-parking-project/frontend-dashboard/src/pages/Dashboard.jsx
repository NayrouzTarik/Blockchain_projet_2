import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Car, Zap, ParkingCircle, DollarSign, Clock, AlertTriangle,
  Activity, TrendingUp, TrendingDown, Battery, Gauge, Brain,
  Sparkles, RefreshCw, Wifi, WifiOff, Database, Target,
  ArrowUpRight, ArrowDownRight, BarChart3, Layers
} from 'lucide-react';
import {
  LineChart, Line, BarChart, Bar, AreaChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from 'recharts';
import { useStore } from '../store/useStore';
import { ExperimentResultsWidget } from '../components/ExperimentResultsWidget';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

/**
 * Dashboard Dynamique - Monitoring Temps Réel
 * Données live du parking, EV charging et blockchain
 */
export default function Dashboard() {
  const { metrics, isConnected, events, parkingSpots } = useStore();
  
  // États locaux
  const [parkingStats, setParkingStats] = useState(null);
  const [chargingStats, setChargingStats] = useState(null);
  const [spots, setSpots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(null);
  
  // Historiques dynamiques
  const [tpsHistory, setTpsHistory] = useState([]);
  const [occupancyHistory, setOccupancyHistory] = useState([]);
  const [evHistory, setEvHistory] = useState([]);
  
  // Données experiments pour AI
  const [experimentsData, setExperimentsData] = useState(null);

  // Fetch initial data
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [parkingRes, chargingRes, spotsRes, experimentsRes] = await Promise.all([
        fetch(`${API_URL}/parking/stats`).catch(() => null),
        fetch(`${API_URL}/charging/stats`).catch(() => null),
        fetch(`${API_URL}/parking/spots`).catch(() => null),
        fetch('/experiments.json').catch(() => null)
      ]);

      // Reset to defaults first, then update with API data
      // This ensures ledger reset clears the stats properly
      if (parkingRes?.ok) {
        const data = await parkingRes.json();
        const stats = data.data || {};
        // Map backend field names to frontend expected names
        setParkingStats({
          totalSpots: stats.total || stats.totalSpots || 100,
          occupiedSpots: stats.occupied || stats.occupiedSpots || 0,
          reservedSpots: stats.reserved || stats.reservedSpots || 0,
          availableSpots: stats.available || stats.availableSpots || 100,
          violations: stats.malGare || stats.violations || 0
        });
      } else {
        setParkingStats({ totalSpots: 100, occupiedSpots: 0, reservedSpots: 0, availableSpots: 100, violations: 0 });
      }

      if (chargingRes?.ok) {
        const data = await chargingRes.json();
        const stats = data.data || {};
        setChargingStats({
          totalStations: stats.total || stats.totalStations || 50,
          activeCharging: stats.charging || stats.active || stats.activeCharging || 0,
          availableStations: stats.available || 0,
          totalEnergyDelivered: stats.totalEnergy || stats.totalEnergyDelivered || 0,
          maintenance: stats.maintenance || 0
        });
      } else {
        setChargingStats({ totalStations: 50, activeCharging: 0, availableStations: 50, totalEnergyDelivered: 0, maintenance: 0 });
      }

      if (spotsRes?.ok) {
        const data = await spotsRes.json();
        setSpots(data.data || []);
      } else {
        setSpots([]);
      }

      // experiments.json is persistent (not affected by ledger reset)
      if (experimentsRes?.ok) {
        const data = await experimentsRes.json();
        setExperimentsData(data);
      }

      setLastRefresh(new Date());
    } catch (error) {
      console.error('Error fetching data:', error);
      // Reset to defaults on error
      setParkingStats({ totalSpots: 100, occupiedSpots: 0, reservedSpots: 0, availableSpots: 100, violations: 0 });
      setChargingStats({ totalStations: 40, activeCharging: 0, totalEnergyDelivered: 0 });
      setSpots([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial fetch + periodic refresh
  useEffect(() => {
    fetchData();
    // Refresh every 5 seconds to get updated data
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, [fetchData]);

  // Update TPS history dynamically
  useEffect(() => {
    const currentTps = parseFloat(metrics?.tps || metrics?.currentTps || 0);
    const now = new Date();
    
    setTpsHistory(prev => {
      const newHistory = [...prev, {
        time: now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        tps: currentTps,
        latency: parseFloat(metrics?.averageLatency || 0)
      }].slice(-20); // Keep last 20 points
      return newHistory;
    });
  }, [metrics]);

  // Update occupancy history based on events
  useEffect(() => {
    if (parkingStats) {
      const now = new Date();
      const occupancy = parkingStats.occupiedSpots || 0;
      const total = parkingStats.totalSpots || 100;
      const rate = ((occupancy + (parkingStats.reservedSpots || 0)) / total * 100);
      
      setOccupancyHistory(prev => {
        const newHistory = [...prev, {
          time: now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
          occupation: rate.toFixed(1),
          libres: total - occupancy - (parkingStats.reservedSpots || 0)
        }].slice(-12);
        return newHistory;
      });
    }
  }, [parkingStats, events]);

  // Update EV history
  useEffect(() => {
    if (chargingStats) {
      const now = new Date();
      setEvHistory(prev => {
        const newHistory = [...prev, {
          time: now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
          kwh: chargingStats.totalEnergyDelivered || 0,
          sessions: chargingStats.activeCharging || 0
        }].slice(-12);
        return newHistory;
      });
    }
  }, [chargingStats]);

  // KPIs calculés
  const kpis = useMemo(() => {
    const totalSpots = parkingStats?.totalSpots || 100;
    const occupiedSpots = parkingStats?.occupiedSpots || 0;
    const reservedSpots = parkingStats?.reservedSpots || 0;
    const availableSpots = totalSpots - occupiedSpots - reservedSpots;
    const occupancyRate = ((occupiedSpots + reservedSpots) / totalSpots * 100);

    const totalStations = chargingStats?.totalStations || 50;
    const activeCharging = chargingStats?.activeCharging || 0;
    
    // Calculate energy from parkingSpots (global store from ParkingMap)
    // This has the real-time charging data (isCharging, chargedEnergy, etc.)
    let totalEnergy = 0;
    let chargingSessions = 0;
    let totalChargingRevenue = 0;
    
    // Use parkingSpots from global store (synced from ParkingMap)
    const spotsToCheck = parkingSpots && parkingSpots.length > 0 ? parkingSpots : spots;
    
    spotsToCheck.forEach(spot => {
      // Count active charging sessions
      if (spot.isCharging) {
        chargingSessions++;
        // Calculate current session energy (7kW average rate)
        if (spot.chargeStartTime) {
          const chargeDurationMins = (Date.now() - spot.chargeStartTime) / 60000;
          const currentEnergy = (chargeDurationMins / 60) * 7; // 7kW average
          totalEnergy += currentEnergy;
          totalChargingRevenue += currentEnergy * 2.5; // 2.5 MAD/kWh
        }
      }
      // Add accumulated energy from completed sessions
      if (spot.chargedEnergy) {
        totalEnergy += spot.chargedEnergy;
      }
      // Add accumulated revenue
      if (spot.chargingCostAccumulated) {
        totalChargingRevenue += spot.chargingCostAccumulated;
      }
    });

    const tps = parseFloat(metrics?.tps || metrics?.currentTps || 0);
    const latency = parseFloat(metrics?.averageLatency || metrics?.avgLatency || 0);
    const successRate = parseFloat(metrics?.successRate || 100);
    const totalTx = metrics?.totalTransactions || 0;

    return {
      parking: { totalSpots, occupiedSpots, reservedSpots, availableSpots, occupancyRate },
      charging: { totalStations, activeCharging, totalEnergy, chargingSessions, totalChargingRevenue },
      blockchain: { tps, latency, successRate, totalTx }
    };
  }, [parkingStats, chargingStats, metrics, spots, parkingSpots]);

  // AI Insights basés sur experiments.json
  const aiInsights = useMemo(() => {
    if (!experimentsData?.experiments?.length) return null;

    const experiments = experimentsData.experiments;
    const avgTps = experiments.reduce((a, b) => a + b.tps, 0) / experiments.length;
    const avgLatency = experiments.reduce((a, b) => a + b.latencyMs, 0) / experiments.length;
    const avgSuccess = experiments.reduce((a, b) => a + b.successRate, 0) / experiments.length;
    const best = experiments.reduce((a, b) => a.tps * a.successRate > b.tps * b.successRate ? a : b);

    return {
      avgTps,
      avgLatency,
      avgSuccess,
      bestConfig: best,
      totalTests: experiments.length
    };
  }, [experimentsData]);

  // Données pour le graphique circulaire
  const parkingPieData = useMemo(() => [
    { name: 'Libre', value: kpis.parking.availableSpots, color: '#22c55e' },
    { name: 'Occupé', value: kpis.parking.occupiedSpots, color: '#ef4444' },
    { name: 'Réservé', value: kpis.parking.reservedSpots, color: '#3b82f6' }
  ], [kpis.parking]);

  // Derniers événements
  const recentEvents = useMemo(() => {
    return events.slice(0, 5).map(event => ({
      ...event,
      displayTime: new Date(event.timestamp).toLocaleTimeString('fr-FR'),
      icon: event.type?.includes('parking') ? Car : event.type?.includes('charging') ? Zap : Activity
    }));
  }, [events]);

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Dashboard</h1>
          <p className="text-slate-400">Monitoring temps réel du système</p>
        </div>
        <div className="flex items-center gap-4">
          {/* Connection Status */}
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg ${
            isConnected 
              ? 'bg-green-500/20 text-green-400 border border-green-500/30' 
              : 'bg-red-500/20 text-red-400 border border-red-500/30'
          }`}>
            {isConnected ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
            <span className="text-sm font-medium">{isConnected ? 'Connecté' : 'Déconnecté'}</span>
            <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-400 animate-pulse' : 'bg-red-400'}`} />
          </div>
          
          {/* Refresh Button */}
          <button 
            onClick={fetchData}
            disabled={loading}
            className="flex items-center gap-2 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 rounded-lg text-slate-300 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span className="text-sm">Actualiser</span>
          </button>
        </div>
      </div>

      {/* Section Parking */}
      <section>
        <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
          <ParkingCircle className="w-5 h-5 text-blue-400" />
          Parking
          <span className="text-xs bg-blue-500/20 text-blue-400 px-2 py-0.5 rounded ml-2">
            Live
          </span>
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KPICard 
            icon={Gauge} 
            title="Taux d'occupation" 
            value={kpis.parking.occupancyRate.toFixed(1)} 
            unit="%" 
            color="blue"
            trend={kpis.parking.occupancyRate > 80 ? 'high' : kpis.parking.occupancyRate > 50 ? 'medium' : 'low'}
          />
          <KPICard 
            icon={Car} 
            title="Places libres" 
            value={kpis.parking.availableSpots} 
            unit={`/ ${kpis.parking.totalSpots}`} 
            color="green"
            highlight={kpis.parking.availableSpots < 10}
          />
          <KPICard 
            icon={Clock} 
            title="Durée moyenne" 
            value={parkingStats?.avgDuration || 45} 
            unit="min" 
            color="purple"
          />
          <KPICard 
            icon={AlertTriangle} 
            title="Infractions" 
            value={parkingStats?.violations || 0} 
            color="yellow"
            highlight={parkingStats?.violations > 0}
          />
        </div>
      </section>

      {/* Section Blockchain */}
      <section>
        <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
          <Activity className="w-5 h-5 text-green-400" />
          Blockchain Hyperledger Fabric
          <span className={`text-xs px-2 py-0.5 rounded ml-2 ${
            kpis.blockchain.successRate > 90 
              ? 'bg-green-500/20 text-green-400' 
              : 'bg-red-500/20 text-red-400'
          }`}>
            {kpis.blockchain.successRate.toFixed(0)}% succès
          </span>
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KPICard 
            icon={TrendingUp} 
            title="TPS" 
            value={kpis.blockchain.tps.toFixed(2)} 
            unit="tx/s" 
            color="green"
            animated
          />
          <KPICard 
            icon={Clock} 
            title="Latence moyenne" 
            value={kpis.blockchain.latency.toFixed(0)} 
            unit="ms" 
            color="blue"
            highlight={kpis.blockchain.latency > 1000}
          />
          <KPICard 
            icon={Database} 
            title="Transactions" 
            value={kpis.blockchain.totalTx} 
            color="purple"
          />
          <KPICard 
            icon={Target} 
            title="Taux de succès" 
            value={kpis.blockchain.successRate.toFixed(1)} 
            unit="%" 
            color={kpis.blockchain.successRate > 90 ? 'green' : 'red'}
          />
        </div>
      </section>

      {/* AI Insights Section */}
      {aiInsights && (
        <section className="bg-gradient-to-r from-purple-900/30 to-slate-800 rounded-xl p-6 border border-purple-500/30">
          <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
            <Brain className="w-5 h-5 text-purple-400" />
            Intelligence Artificielle
            <span className="text-xs bg-purple-500/20 text-purple-400 px-2 py-0.5 rounded ml-2">
              Basé sur {aiInsights.totalTests} tests
            </span>
          </h2>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Config Recommandée */}
            <div className="bg-slate-800/80 rounded-lg p-4">
              <div className="flex items-center gap-2 mb-3">
                <Target className="w-4 h-4 text-green-400" />
                <span className="text-sm font-medium text-white">Config Optimale</span>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Block Size</span>
                  <span className="text-green-400 font-semibold">{aiInsights.bestConfig.blockSize} msgs</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Interval</span>
                  <span className="text-green-400 font-semibold">{aiInsights.bestConfig.blockInterval}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">TPS attendu</span>
                  <span className="text-blue-400 font-semibold">{aiInsights.bestConfig.tps} tx/s</span>
                </div>
              </div>
            </div>

            {/* Moyennes */}
            <div className="bg-slate-800/80 rounded-lg p-4">
              <div className="flex items-center gap-2 mb-3">
                <BarChart3 className="w-4 h-4 text-blue-400" />
                <span className="text-sm font-medium text-white">Moyennes Benchmark</span>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">TPS moyen</span>
                  <span className="text-slate-300">{aiInsights.avgTps.toFixed(2)} tx/s</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Latence moyenne</span>
                  <span className="text-slate-300">{aiInsights.avgLatency.toFixed(0)} ms</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Succès moyen</span>
                  <span className={aiInsights.avgSuccess > 50 ? 'text-green-400' : 'text-red-400'}>
                    {aiInsights.avgSuccess.toFixed(1)}%
                  </span>
                </div>
              </div>
            </div>

            {/* Recommandation */}
            <div className="bg-slate-800/80 rounded-lg p-4">
              <div className="flex items-center gap-2 mb-3">
                <Sparkles className="w-4 h-4 text-yellow-400" />
                <span className="text-sm font-medium text-white">Recommandation AI</span>
              </div>
              <p className="text-sm text-slate-300 mb-2">
                {aiInsights.avgSuccess < 50 
                  ? '⚠️ Taux de succès bas - réduisez la charge ou augmentez les ressources.'
                  : aiInsights.avgLatency > 800
                  ? '🐢 Latence élevée - optimisez les paramètres d\'orderer.'
                  : '✅ Système stable - maintenez la configuration actuelle.'}
              </p>
              <a href="/ai-agent" className="text-xs text-purple-400 hover:text-purple-300 flex items-center gap-1">
                Voir l'analyse complète <ArrowUpRight className="w-3 h-3" />
              </a>
            </div>
          </div>
        </section>
      )}

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* TPS en temps réel */}
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <h3 className="text-white font-semibold mb-4 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-green-400" />
            TPS Temps Réel
          </h3>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={tpsHistory}>
              <defs>
                <linearGradient id="tpsGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22c55e" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="#22c55e" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="time" tick={{ fill: '#94a3b8', fontSize: 10 }} />
              <YAxis tick={{ fill: '#94a3b8' }} domain={[0, 'auto']} />
              <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155' }} />
              <Area type="monotone" dataKey="tps" stroke="#22c55e" fill="url(#tpsGradient)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Occupation Parking */}
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <h3 className="text-white font-semibold mb-4 flex items-center gap-2">
            <ParkingCircle className="w-4 h-4 text-blue-400" />
            Occupation Parking (%)
          </h3>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={occupancyHistory}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="time" tick={{ fill: '#94a3b8', fontSize: 10 }} />
              <YAxis tick={{ fill: '#94a3b8' }} domain={[0, 100]} />
              <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155' }} />
              <Line type="monotone" dataKey="occupation" stroke="#3b82f6" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Répartition Places */}
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <h3 className="text-white font-semibold mb-4 flex items-center gap-2">
            <Layers className="w-4 h-4 text-purple-400" />
            Répartition Places
          </h3>
          <ResponsiveContainer width="100%" height={180}>
            <PieChart>
              <Pie 
                data={parkingPieData} 
                cx="50%" 
                cy="50%" 
                innerRadius={45} 
                outerRadius={70} 
                dataKey="value"
                paddingAngle={2}
              >
                {parkingPieData.map((entry, index) => (
                  <Cell key={index} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155' }} />
            </PieChart>
          </ResponsiveContainer>
          <div className="flex justify-center gap-4 mt-2">
            {parkingPieData.map((item, i) => (
              <div key={i} className="flex items-center gap-1.5 text-xs text-slate-400">
                <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                {item.name}: {item.value}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Events */}
      {recentEvents.length > 0 && (
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <h3 className="text-white font-semibold mb-4 flex items-center gap-2">
            <Activity className="w-4 h-4 text-purple-400" />
            Événements Récents
            <span className="ml-2 w-2 h-2 bg-green-400 rounded-full animate-pulse" />
          </h3>
          <div className="space-y-2">
            {recentEvents.map((event, idx) => (
              <div 
                key={idx}
                className="flex items-center justify-between p-3 bg-slate-700/50 rounded-lg"
              >
                <div className="flex items-center gap-3">
                  <event.icon className="w-4 h-4 text-slate-400" />
                  <span className="text-sm text-slate-300">{event.type}</span>
                </div>
                <span className="text-xs text-slate-500">{event.displayTime}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Experiment Results Widget */}
      <section>
        <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-purple-400" />
          Résultats des Expériences
        </h2>
        <ExperimentResultsWidget compact={true} />
      </section>

      {/* Footer */}
      {lastRefresh && (
        <div className="text-center text-xs text-slate-500">
          Dernière mise à jour: {lastRefresh.toLocaleTimeString('fr-FR')} •
          WebSocket: {isConnected ? '✅ Connecté' : '❌ Déconnecté'}
        </div>
      )}
    </div>
  );
}

// KPI Card Component
function KPICard({ icon: Icon, title, value, unit, trend, color = 'blue', highlight = false, animated = false }) {
  const colorClasses = {
    blue: 'bg-blue-500/20 text-blue-400',
    green: 'bg-green-500/20 text-green-400',
    yellow: 'bg-yellow-500/20 text-yellow-400',
    red: 'bg-red-500/20 text-red-400',
    purple: 'bg-purple-500/20 text-purple-400',
    cyan: 'bg-cyan-500/20 text-cyan-400'
  };

  const trendColors = {
    high: 'text-red-400',
    medium: 'text-yellow-400',
    low: 'text-green-400'
  };

  return (
    <div className={`bg-slate-800 rounded-xl p-5 border transition-all ${
      highlight ? 'border-red-500/50 shadow-red-500/20 shadow-lg' : 'border-slate-700'
    }`}>
      <div className="flex items-start justify-between">
        <div className={`p-3 rounded-lg ${colorClasses[color]}`}>
          <Icon className={`w-6 h-6 ${animated ? 'animate-pulse' : ''}`} />
        </div>
        {trend && (
          <span className={`text-xs ${trendColors[trend] || 'text-slate-400'}`}>
            {trend === 'high' ? '↑ Élevé' : trend === 'medium' ? '→ Moyen' : '↓ Bas'}
          </span>
        )}
      </div>
      <div className="mt-4">
        <p className="text-slate-400 text-sm">{title}</p>
        <p className="text-2xl font-bold text-white mt-1">
          {value}
          {unit && <span className="text-lg text-slate-400 ml-1">{unit}</span>}
        </p>
      </div>
    </div>
  );
}
