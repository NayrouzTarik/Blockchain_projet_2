import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Car,
  Zap,
  Clock,
  DollarSign,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Play,
  LogOut,
  Bookmark,
  X,
  Brain,
  TrendingUp,
  TrendingDown
} from 'lucide-react';
import aiService from '../services/aiService';
import { useStore } from '../store/useStore';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

// Helper: Convert spot ID (B09) to charging station ID (STATION_B_9)
const spotIdToStationId = (spotId) => {
  // Extract zone letter and number: B09 -> zone=B, num=9
  const zone = spotId.charAt(0);
  const num = parseInt(spotId.substring(1), 10);
  return `STATION_${zone}_${num}`;
};

// Générer les places de parking (100 places: 4 zones x 25)
const generateSpots = () => {
  const zones = ['A', 'B', 'C', 'D'];
  const spots = [];
  zones.forEach((zone, zoneIdx) => {
    for (let i = 1; i <= 25; i++) {
      const isEV = i <= 10; // 10 premières places de chaque zone sont EV
      spots.push({
        id: `${zone}${i.toString().padStart(2, '0')}`,
        zone,
        isEV,
        status: 'available', // available, occupied, reserved
        vehicle: null,
        row: zoneIdx,
        col: i - 1
      });
    }
  });
  return spots;
};

// Load spots from localStorage or generate fresh
const loadSpotsFromStorage = () => {
  try {
    const saved = localStorage.getItem('parkingSpots');
    if (saved) {
      const parsed = JSON.parse(saved);
      // Validate structure
      if (Array.isArray(parsed) && parsed.length === 100) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed to load spots from storage:', e);
  }
  return generateSpots();
};

// Composant Place de Parking
function ParkingSpot({ spot, onHover, onLeave, onClick, isSelected }) {
  const getStatusColor = () => {
    if (spot.violation) return 'bg-yellow-500 border-yellow-400';
    switch (spot.status) {
      case 'occupied':
        return spot.isCharging ? 'bg-cyan-600 border-cyan-400' : 'bg-red-600 border-red-400';
      case 'reserved':
        return 'bg-blue-600 border-blue-400';
      default:
        return spot.isEV ? 'bg-green-700 border-green-500' : 'bg-green-600 border-green-400';
    }
  };

  const getIcon = () => {
    if (spot.status === 'available') {
      return spot.isEV ? <Zap className="w-4 h-4 text-yellow-300" /> : null;
    }
    if (spot.isCharging) return <Zap className="w-4 h-4 text-yellow-300 animate-pulse" />;
    if (spot.violation) return <AlertTriangle className="w-4 h-4 text-yellow-900" />;
    return <Car className="w-4 h-4 text-white" />;
  };

  return (
    <div
      className={`
        w-12 h-10 rounded-md border-2 flex items-center justify-center cursor-pointer
        transition-all duration-200 hover:scale-110 hover:z-10
        ${getStatusColor()}
        ${isSelected ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900' : ''}
      `}
      onMouseEnter={() => onHover(spot)}
      onMouseLeave={onLeave}
      onClick={() => onClick(spot)}
    >
      {getIcon()}
    </div>
  );
}

// Composant Tooltip - Improved with better positioning and cost calculation
function SpotTooltip({ spot, position }) {
  // Force re-render every second to update duration and costs in real-time
  const [, forceUpdate] = React.useState(0);
  React.useEffect(() => {
    if (!spot || spot.status !== 'occupied') return;
    const interval = setInterval(() => forceUpdate(n => n + 1), 1000);
    return () => clearInterval(interval);
  }, [spot]);

  if (!spot) return null;

  const formatDuration = (ms) => {
    if (!ms || ms <= 0) return '0 min';
    const mins = Math.floor(ms / 60000);
    if (mins < 60) return `${mins} min`;
    const hours = Math.floor(mins / 60);
    const remainMins = mins % 60;
    return `${hours}h ${remainMins}min`;
  };

  // Calculate costs in MAD (Moroccan Dirham)
  // Parking rates per zone (MAD/hour): A=15, B=10, C=8, D=5
  // EV charging: ~2 MAD/kWh, average power ~7kW
  const calculateCosts = (spot, durationMins) => {
    const zone = spot.zone || spot.id?.charAt(0) || 'A';
    const parkingRates = { A: 15, B: 10, C: 8, D: 5 };
    const baseRate = parkingRates[zone] || 10; // MAD per hour
    
    // Parking cost (minimum 1 minute = some cost)
    const parkingCost = Math.max(0, (durationMins / 60) * baseRate);
    
    // EV violation penalty (2x if normal car on EV spot)
    const evPenalty = spot.evViolation ? parkingCost : 0;
    
    // Mal garé penalty (3x base)
    const malGarePenalty = spot.violation?.includes('Mal garé') ? parkingCost * 2 : 0;
    
    // Charging cost (active charging or accumulated from previous sessions)
    let chargingCost = spot.chargingCostAccumulated || 0;
    let energyKwh = spot.chargedEnergy || 0;
    
    // Add current charging session if active
    if (spot.isCharging && spot.chargeStartTime) {
      const chargeDurationMins = (Date.now() - spot.chargeStartTime) / 60000;
      // Average charging power ~7kW for standard charger
      const chargingPower = 7; // kW
      const currentEnergy = (chargeDurationMins / 60) * chargingPower;
      energyKwh += currentEnergy;
      const pricePerKwh = 2; // MAD/kWh
      chargingCost += currentEnergy * pricePerKwh;
    }
    
    const totalCost = parkingCost + evPenalty + malGarePenalty + chargingCost;
    
    return { parkingCost, evPenalty, malGarePenalty, chargingCost, energyKwh, totalCost };
  };

  // Calculate duration - use current time for real-time updates
  const now = Date.now();
  const duration = spot.arrivalTime ? now - spot.arrivalTime : 0;
  const durationMins = Math.floor(duration / 60000);
  const costs = spot.status === 'occupied' ? calculateCosts(spot, durationMins) : null;

  return (
    <div
      className="absolute z-50 bg-slate-800 border border-slate-600 rounded-lg p-4 shadow-xl min-w-72 pointer-events-none"
      style={{ 
        left: Math.min(position.x + 20, window.innerWidth - 350), 
        top: Math.max(position.y - 10, 10) 
      }}
    >
      <div className="flex items-center justify-between mb-3">
        <span className="font-bold text-white text-lg">{spot.id}</span>
        <span className={`px-2 py-1 rounded text-xs font-medium ${
          spot.status === 'available' ? 'bg-green-500/20 text-green-400' :
          spot.status === 'reserved' ? 'bg-blue-500/20 text-blue-400' :
          'bg-red-500/20 text-red-400'
        }`}>
          {spot.status === 'available' ? 'Libre' : spot.status === 'reserved' ? 'Réservé' : 'Occupé'}
        </span>
      </div>

      <div className="space-y-2 text-sm">
        <div className="flex items-center gap-2 text-slate-300">
          <span className="text-slate-500">Type place:</span>
          {spot.isEV ? (
            <span className="flex items-center gap-1"><Zap className="w-4 h-4 text-yellow-400" /> Borne EV</span>
          ) : (
            <span className="flex items-center gap-1"><Car className="w-4 h-4" /> Standard</span>
          )}
        </div>

        {spot.vehicle && (
          <>
            <div className="flex items-center gap-2 text-slate-300">
              <span className="text-slate-500">Véhicule:</span>
              <span>{spot.vehicle.type === 'ev' ? '🚙 EV' : '🚗 Normal'}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-300">
              <Clock className="w-4 h-4 text-slate-500" />
              <span>Arrivée: {spot.arrivalTime ? new Date(spot.arrivalTime).toLocaleTimeString('fr-FR') : '--:--'}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-300">
              <Clock className="w-4 h-4 text-slate-500" />
              <span>Durée: {formatDuration(duration)}</span>
            </div>
            
            {/* Cost breakdown */}
            {costs && (
              <div className="mt-2 pt-2 border-t border-slate-700 space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>Parking:</span>
                  <span>{costs.parkingCost.toFixed(2)} MAD</span>
                </div>
                {(spot.isCharging || costs.chargingCost > 0) && (
                  <div className="flex justify-between text-cyan-400">
                    <span>⚡ Charge ({costs.energyKwh.toFixed(1)} kWh){spot.isCharging ? '' : ' ✓'}:</span>
                    <span>{costs.chargingCost.toFixed(2)} MAD</span>
                  </div>
                )}
                {costs.evPenalty > 0 && (
                  <div className="flex justify-between text-yellow-400">
                    <span>⚠️ Pénalité EV:</span>
                    <span>+{costs.evPenalty.toFixed(2)} MAD</span>
                  </div>
                )}
                {costs.malGarePenalty > 0 && (
                  <div className="flex justify-between text-orange-400">
                    <span>⚠️ Pénalité Mal Garé:</span>
                    <span>+{costs.malGarePenalty.toFixed(2)} MAD</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-white pt-1 border-t border-slate-600">
                  <span>Total:</span>
                  <span>{costs.totalCost.toFixed(2)} MAD</span>
                </div>
              </div>
            )}
          </>
        )}

        {spot.violation && (
          <div className="flex items-center gap-2 text-yellow-400 mt-2 pt-2 border-t border-slate-700">
            <AlertTriangle className="w-4 h-4" />
            <span>{spot.violation}</span>
          </div>
        )}

        {spot.txStatus && (
          <div className={`flex items-center gap-2 mt-2 pt-2 border-t border-slate-700 ${
            spot.txStatus === 'confirmed' ? 'text-green-400' : 'text-yellow-400'
          }`}>
            {spot.txStatus === 'confirmed' ? <CheckCircle className="w-4 h-4" /> : <Clock className="w-4 h-4 animate-spin" />}
            <span>TX: {spot.txStatus === 'confirmed' ? `Confirmé` : 'En attente...'}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ParkingMap() {
  const [spots, setSpotsLocal] = useState(loadSpotsFromStorage());
  const [hoveredSpot, setHoveredSpot] = useState(null);
  const [selectedSpot, setSelectedSpot] = useState(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });
  const [logs, setLogs] = useState([]);
  const [vehicleType, setVehicleType] = useState('normal'); // 'normal' ou 'ev'
  const [aiPredictions, setAiPredictions] = useState({});
  const [aiRecommendation, setAiRecommendation] = useState(null);
  const [aiError, setAiError] = useState(null);
  const containerRef = useRef(null);
  
  // Get store functions for global state sync
  const { setParkingSpots } = useStore();
  
  // Wrapper function to update both local and global state + persist to localStorage
  const setSpots = useCallback((updater) => {
    setSpotsLocal(prev => {
      const newSpots = typeof updater === 'function' ? updater(prev) : updater;
      setParkingSpots(newSpots); // Sync to global store for Dashboard
      // Persist to localStorage
      try {
        localStorage.setItem('parkingSpots', JSON.stringify(newSpots));
      } catch (e) {
        console.warn('Failed to save spots to storage:', e);
      }
      return newSpots;
    });
  }, [setParkingSpots]);
  
  // Initial sync to global store
  useEffect(() => {
    setParkingSpots(spots);
  }, []);

  // Fetch AI predictions for zones
  useEffect(() => {
    const fetchAIPredictions = async () => {
      try {
        // Get all predictions at once
        const allPredictions = await aiService.getParkingPredictions('all');
        if (allPredictions?.data?.predictions) {
          const predictions = {};
          allPredictions.data.predictions.forEach(pred => {
            predictions[pred.zone] = pred;
          });
          setAiPredictions(predictions);
        } else {
          throw new Error('Aucune prédiction AI disponible');
        }
        // Get parking recommendation
        const rec = await aiService.getParkingRecommendations();
        if (rec?.data) setAiRecommendation(rec.data);
      } catch (error) {
        console.error('Error fetching AI predictions:', error);
        setAiPredictions({});
        setAiRecommendation(null);
        setAiError('Erreur AI Agent: ' + (error.message || error));
      }
    };

    fetchAIPredictions();
    const interval = setInterval(fetchAIPredictions, 60000); // Every minute
    return () => clearInterval(interval);
  }, [spots]);

  // Fetch parking data
  useEffect(() => {
    const fetchSpots = async () => {
      try {
        const res = await fetch(`${API_URL}/parking/spots`);
        if (res.ok) {
          const data = await res.json();
          // Handle different response formats
          const apiSpots = Array.isArray(data.data) ? data.data : 
                          Array.isArray(data) ? data : [];
          
          // IMPORTANT: Merge API data with local state to preserve local-only fields
          // like isCharging, canCharge, chargeStartTime, vehicle.type (when set locally)
          setSpots(prev => {
            // Create a map of previous spots for quick lookup
            const prevSpotMap = new Map(prev.map(s => [s.id, s]));
            
            // Start with fresh spots (all available)
            const newSpots = generateSpots();
            
            // Only update spots that exist in the API response
            apiSpots.forEach(apiSpot => {
              // Convert chaincode spotId (SPOT_A_1) to frontend format (A01)
              const spotId = apiSpot.spotId || apiSpot.id;
              let frontendId = spotId;
              if (spotId && spotId.startsWith('SPOT_')) {
                const parts = spotId.replace('SPOT_', '').split('_');
                if (parts.length === 2) {
                  frontendId = `${parts[0]}${parts[1].padStart(2, '0')}`;
                }
              }
                
              const idx = newSpots.findIndex(s => s.id === frontendId);
              if (idx !== -1) {
                // Get previous local state for this spot
                const prevSpot = prevSpotMap.get(frontendId);
                
                // Map chaincode status to frontend status
                let status = 'available';
                if (apiSpot.status === 'OCCUPIED' || apiSpot.status === 'OCCUPE') status = 'occupied';
                else if (apiSpot.status === 'RESERVED' || apiSpot.status === 'RESERVE') status = 'reserved';
                else if (apiSpot.status === 'MAL_GARE') status = 'occupied';
                
                // Only update if not available (to show occupied/reserved spots)
                if (status !== 'available') {
                  // Determine vehicle type: prefer local state, then API, then default
                  const vehicleType = prevSpot?.vehicle?.type || apiSpot.vehicleType || 'normal';
                  const vehicleId = apiSpot.vehicleId || prevSpot?.vehicle?.id;
                  
                  // Preserve local charging state
                  const isCharging = prevSpot?.isCharging || false;
                  const canCharge = vehicleType === 'ev' && newSpots[idx].isEV;
                  const chargeStartTime = prevSpot?.chargeStartTime || null;
                  
                  newSpots[idx] = { 
                    ...newSpots[idx], 
                    status,
                    vehicleId,
                    vehicle: vehicleId ? { id: vehicleId, type: vehicleType } : null,
                    arrivalTime: prevSpot?.arrivalTime || apiSpot.arrivalTime || Date.now(),
                    violation: apiSpot.status === 'MAL_GARE' ? 'Mal garé' : (prevSpot?.violation || null),
                    evViolation: prevSpot?.evViolation || (vehicleType !== 'ev' && newSpots[idx].isEV),
                    // Preserve local-only fields
                    isCharging,
                    canCharge,
                    chargeStartTime,
                    // Preserve accumulated charging data
                    chargedEnergy: prevSpot?.chargedEnergy || 0,
                    chargingCostAccumulated: prevSpot?.chargingCostAccumulated || 0,
                    priceMultiplier: prevSpot?.priceMultiplier || 1,
                    txStatus: prevSpot?.txStatus || null,
                    blockNumber: prevSpot?.blockNumber || null
                  };
                }
              }
            });
            return newSpots;
          });
        }
      } catch (error) {
        console.error('Error fetching spots:', error);
      }
    };

    fetchSpots();
    const interval = setInterval(fetchSpots, 3000);
    return () => clearInterval(interval);
  }, []);

  const addLog = (message, type = 'info') => {
    const time = new Date().toLocaleTimeString('fr-FR');
    setLogs(prev => [...prev.slice(-50), { time, message, type }]);
  };

  // Hover handling with delay to prevent tooltip flickering
  const hoverTimeoutRef = useRef(null);
  
  const handleHover = (spot, e) => {
    // Clear any pending hide timeout
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    setHoveredSpot(spot);
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setTooltipPos({ x: e?.clientX - rect.left || 0, y: e?.clientY - rect.top || 0 });
    }
  };
  
  const handleHoverLeave = () => {
    // Delay hiding the tooltip to allow reading
    hoverTimeoutRef.current = setTimeout(() => {
      setHoveredSpot(null);
    }, 300); // 300ms delay before hiding
  };

  // Actions blockchain
  const handleReserve = async () => {
    if (!selectedSpot || selectedSpot.status !== 'available') return;
    
    addLog(`TX: Réservation ${selectedSpot.id}...`, 'pending');
    
    try {
      const res = await fetch(`${API_URL}/parking/reserve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spotId: selectedSpot.id,
          userId: `USER_${Date.now()}`,
          duration: 60,
          paymentMethod: 'card'
        })
      });
      
      const data = await res.json();
      
      if (res.ok) {
        addLog(`✅ Réservation ${selectedSpot.id} -> CONFIRMED (Block ${data.data?.blockNumber || '?'})`, 'success');
        const updatedSpot = { ...selectedSpot, status: 'reserved', txStatus: 'confirmed', blockNumber: data.data?.blockNumber };
        setSpots(prev => prev.map(s => s.id === selectedSpot.id ? updatedSpot : s));
        setSelectedSpot(updatedSpot);
      } else {
        addLog(`❌ Échec réservation: ${data.error}`, 'error');
      }
    } catch (error) {
      addLog(`❌ Erreur: ${error.message}`, 'error');
    }
  };

  const handleArrive = async () => {
    if (!selectedSpot) return;
    if (selectedSpot.status === 'occupied') {
      addLog(`⚠️ Place ${selectedSpot.id} déjà occupée`, 'warning');
      return;
    }
    
    const vehicleId = `${vehicleType.toUpperCase()}_${Date.now().toString(36)}`;
    addLog(`TX: Arrivée ${vehicleType === 'ev' ? '🚙 EV' : '🚗'} sur ${selectedSpot.id}...`, 'pending');
    
    try {
      const res = await fetch(`${API_URL}/parking/occupy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spotId: selectedSpot.id,
          vehicleId,
          vehicleType
        })
      });
      
      const data = await res.json();
      
      if (res.ok) {
        // EV charging is now MANUAL - user must click "Démarrer Charge" button
        // canCharge = true if EV vehicle on EV spot (eligible for charging, but not auto-started)
        const canCharge = vehicleType === 'ev' && selectedSpot.isEV;
        
        // Check EV violation from blockchain response
        // Non-EV car on EV spot = parking allowed but with penalty
        const evViolation = data.data?.evViolation || (vehicleType !== 'ev' && selectedSpot.isEV);
        const priceMultiplier = data.data?.priceMultiplier || 1;
        const violation = evViolation ? `Véhicule non-EV sur borne EV - Pénalité x${priceMultiplier}` : null;
        
        addLog(`✅ Arrivée ${vehicleId} sur ${selectedSpot.id} -> CONFIRMED (Block ${data.data?.blockNumber || '?'})`, 'success');
        
        if (evViolation) {
          // Normal car on EV spot - parking only with penalty
          addLog(`⚠️ INFRACTION EV: Véhicule ${vehicleType.toUpperCase()} sur place EV - Pénalité x${priceMultiplier} appliquée! (Parking uniquement)`, 'warning');
        } else if (canCharge) {
          // EV car on EV spot - can optionally charge
          addLog(`⚡ Véhicule EV sur borne EV - Charge disponible (cliquez "Démarrer Charge" si souhaité)`, 'info');
        }
        
        // NO auto-charge - isCharging starts as false
        // User must manually click "Démarrer Charge" to start charging session
        // Update spots state
        const updatedSpotData = { 
          ...selectedSpot,
          status: 'occupied', 
          vehicle: { id: vehicleId, type: vehicleType },
          arrivalTime: Date.now(),
          isCharging: false, // Always false on arrival - user must start charge manually
          canCharge, // New flag: true if EV vehicle on EV spot
          violation,
          evViolation,
          priceMultiplier,
          txStatus: 'confirmed',
          blockNumber: data.data?.blockNumber
        };
        
        setSpots(prev => prev.map(s => 
          s.id === selectedSpot.id ? updatedSpotData : s
        ));
        
        // Keep selectedSpot in sync with the update
        setSelectedSpot(updatedSpotData);
      } else {
        addLog(`❌ Échec: ${data.error}`, 'error');
        setSelectedSpot(null);
      }
    } catch (error) {
      addLog(`❌ Erreur: ${error.message}`, 'error');
      setSelectedSpot(null);
    }
  };

  const handleDepart = async () => {
    if (!selectedSpot || selectedSpot.status !== 'occupied') return;
    
    addLog(`TX: Départ de ${selectedSpot.id}...`, 'pending');
    
    try {
      if (selectedSpot.isCharging) {
        await fetch(`${API_URL}/charging/stop`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stationId: selectedSpot.id })
        });
        addLog(`⚡ Fin de charge`, 'info');
      }
      
      const res = await fetch(`${API_URL}/parking/release`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ spotId: selectedSpot.id })
      });
      
      const data = await res.json();
      
      if (res.ok) {
        // Get cost from blockchain response (receipt)
        const receipt = data.data?.receipt || data.data?.session || {};
        const durationMins = receipt.durationMinutes || Math.floor((Date.now() - selectedSpot.arrivalTime) / 60000);
        const totalCost = receipt.totalCost || 0;
        const malGarePenalty = receipt.malGarePenalty || 0;
        const evViolationPenalty = receipt.evViolationPenalty || 0;
        const totalPenalties = malGarePenalty + evViolationPenalty;
        
        let logMsg = `✅ Départ ${selectedSpot.id} -> CONFIRMED. Durée: ${durationMins}min, Coût: ${totalCost.toFixed(2)} MAD`;
        if (totalPenalties > 0) {
          logMsg += ` (dont ${totalPenalties.toFixed(2)} MAD de pénalités)`;
        }
        addLog(logMsg, 'success');
        
        const updatedSpot = { ...selectedSpot, status: 'available', vehicle: null, arrivalTime: null, isCharging: false, canCharge: false, violation: null, evViolation: false, txStatus: null };
        setSpots(prev => prev.map(s => s.id === selectedSpot.id ? updatedSpot : s));
        setSelectedSpot(null); // Clear after departure
      } else {
        addLog(`❌ Échec: ${data.error}`, 'error');
      }
    } catch (error) {
      addLog(`❌ Erreur: ${error.message}`, 'error');
    }
  };

  // Signaler un véhicule mal garé
  const handleMalGare = async () => {
    if (!selectedSpot || selectedSpot.status !== 'occupied') return;
    
    addLog(`TX: Signalement mal garé ${selectedSpot.id}...`, 'pending');
    
    try {
      const res = await fetch(`${API_URL}/parking/spots/${selectedSpot.id}/malgare`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spotId: selectedSpot.id,
          agentId: `AGENT_${Date.now()}`,
          vehicleId: selectedSpot.vehicle?.id || `VEH_${selectedSpot.id}`,
          description: 'Véhicule mal garé - signalé depuis le simulateur'
        })
      });
      
      const data = await res.json();
      
      if (res.ok) {
        addLog(`⚠️ MAL GARÉ ${selectedSpot.id} -> CONFIRMED. Pénalité x3 appliquée!`, 'warning');
        const updatedSpot = { ...selectedSpot, violation: 'Mal garé - Pénalité x3', txStatus: 'confirmed' };
        setSpots(prev => prev.map(s => s.id === selectedSpot.id ? updatedSpot : s));
        setSelectedSpot(updatedSpot);
      } else {
        addLog(`❌ Échec: ${data.error}`, 'error');
      }
    } catch (error) {
      addLog(`❌ Erreur: ${error.message}`, 'error');
    }
  };

  // === EV CHARGING ACTIONS ===
  
  // Démarrer une session de charge
  const handleStartCharge = async () => {
    if (!selectedSpot || !selectedSpot.isEV || selectedSpot.status !== 'occupied') return;
    if (selectedSpot.isCharging) {
      addLog(`⚠️ Charge déjà en cours sur ${selectedSpot.id}`, 'warning');
      return;
    }
    if (selectedSpot.vehicle?.type !== 'ev') {
      addLog(`⚠️ Véhicule non-EV ne peut pas charger`, 'warning');
      return;
    }
    
    addLog(`⚡ TX: Démarrage charge sur ${selectedSpot.id}...`, 'pending');
    
    // Convert spot ID (B09) to station ID (STATION_B_9)
    const stationId = spotIdToStationId(selectedSpot.id);
    
    try {
      const res = await fetch(`${API_URL}/charging/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stationId,
          vehicleId: selectedSpot.vehicle?.id || `EV_${selectedSpot.id}`,
          targetKwh: 30
        })
      });
      
      const data = await res.json();
      
      if (res.ok) {
        addLog(`⚡ Charge démarrée sur ${selectedSpot.id} -> CONFIRMED`, 'success');
        const updatedSpot = { ...selectedSpot, isCharging: true, chargeStartTime: Date.now(), txStatus: 'confirmed' };
        setSpots(prev => prev.map(s => s.id === selectedSpot.id ? updatedSpot : s));
        setSelectedSpot(updatedSpot);
      } else {
        addLog(`❌ Échec démarrage charge: ${data.error}`, 'error');
      }
    } catch (error) {
      addLog(`❌ Erreur: ${error.message}`, 'error');
    }
  };

  // Arrêter une session de charge
  const handleStopCharge = async () => {
    if (!selectedSpot || !selectedSpot.isCharging) return;
    
    addLog(`⚡ TX: Arrêt charge sur ${selectedSpot.id}...`, 'pending');
    
    // Convert spot ID (B09) to station ID (STATION_B_9)
    const stationId = spotIdToStationId(selectedSpot.id);
    
    try {
      const res = await fetch(`${API_URL}/charging/stop`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stationId
        })
      });
      
      const data = await res.json();
      
      if (res.ok) {
        const session = data.data?.session || {};
        // Calculate energy if not provided by API
        const chargeDurationMins = selectedSpot.chargeStartTime 
          ? (Date.now() - selectedSpot.chargeStartTime) / 60000 
          : 0;
        const calculatedEnergy = (chargeDurationMins / 60) * 7; // 7kW average
        const energyDelivered = session.energyDelivered || calculatedEnergy;
        const calculatedCost = energyDelivered * 2; // 2 MAD/kWh
        const cost = session.totalCost || calculatedCost;
        const duration = session.durationMinutes || Math.floor(chargeDurationMins);
        
        addLog(`⚡ Charge terminée sur ${selectedSpot.id} -> ${energyDelivered.toFixed(2)} kWh, ${duration}min, ${cost.toFixed(2)} MAD`, 'success');
        
        // Store charged energy and cost for display in tooltip
        const updatedSpot = { 
          ...selectedSpot, 
          isCharging: false, 
          chargeStartTime: null,
          chargedEnergy: (selectedSpot.chargedEnergy || 0) + energyDelivered, // Accumulate if multiple sessions
          chargingCostAccumulated: (selectedSpot.chargingCostAccumulated || 0) + cost,
          txStatus: 'confirmed' 
        };
        setSpots(prev => prev.map(s => s.id === selectedSpot.id ? updatedSpot : s));
        setSelectedSpot(updatedSpot);
      } else {
        addLog(`❌ Échec arrêt charge: ${data.error}`, 'error');
      }
    } catch (error) {
      addLog(`❌ Erreur: ${error.message}`, 'error');
    }
  };

  // Reset all spots
  const handleReset = async () => {
    if (!window.confirm('⚠️ Réinitialiser toutes les places?\nToutes les réservations et occupations seront effacées.')) {
      return;
    }
    
    addLog(`🔄 Réinitialisation du ledger...`, 'pending');
    
    try {
      const res = await fetch(`${API_URL}/parking/reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      
      const data = await res.json();
      
      if (res.ok) {
        addLog(`✅ Ledger réinitialisé - 100 places disponibles`, 'success');
        
        // Reset local state
        setSpots(generateSpots());
        setSelectedSpot(null);
      } else {
        addLog(`❌ Échec: ${data.error}`, 'error');
      }
    } catch (error) {
      addLog(`❌ Erreur: ${error.message}`, 'error');
    }
  };

  // Stats
  const stats = {
    total: spots.length,
    available: spots.filter(s => s.status === 'available').length,
    occupied: spots.filter(s => s.status === 'occupied').length,
    reserved: spots.filter(s => s.status === 'reserved').length,
    charging: spots.filter(s => s.isCharging).length,
    violations: spots.filter(s => s.violation).length
  };

  const zones = ['A', 'B', 'C', 'D'];

  return (
    <div className="flex gap-6 h-full" ref={containerRef}>
      {/* Map principale */}
      <div className="flex-1 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Parking & EV Charging Map</h1>
            <p className="text-slate-400">Vue en temps réel des places</p>
          </div>
          
          {/* Légende */}
          <div className="flex items-center gap-4 text-sm">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-green-600 rounded" /> <span className="text-slate-400">Libre</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-green-700 rounded flex items-center justify-center">
                <Zap className="w-3 h-3 text-yellow-300" />
              </div>
              <span className="text-slate-400">EV</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-blue-600 rounded" /> <span className="text-slate-400">Réservé</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-red-600 rounded" /> <span className="text-slate-400">Occupé</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-cyan-600 rounded" /> <span className="text-slate-400">En charge</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-yellow-500 rounded" /> <span className="text-slate-400">Infraction</span>
            </div>
          </div>
        </div>

        {/* Stats rapides */}
        <div className="grid grid-cols-6 gap-3">
          <div className="bg-slate-800 rounded-lg p-3 text-center">
            <div className="text-2xl font-bold text-white">{stats.total}</div>
            <div className="text-xs text-slate-400">Total</div>
          </div>
          <div className="bg-slate-800 rounded-lg p-3 text-center">
            <div className="text-2xl font-bold text-green-400">{stats.available}</div>
            <div className="text-xs text-slate-400">Libres</div>
          </div>
          <div className="bg-slate-800 rounded-lg p-3 text-center">
            <div className="text-2xl font-bold text-red-400">{stats.occupied}</div>
            <div className="text-xs text-slate-400">Occupés</div>
          </div>
          <div className="bg-slate-800 rounded-lg p-3 text-center">
            <div className="text-2xl font-bold text-blue-400">{stats.reserved}</div>
            <div className="text-xs text-slate-400">Réservés</div>
          </div>
          <div className="bg-slate-800 rounded-lg p-3 text-center">
            <div className="text-2xl font-bold text-cyan-400">{stats.charging}</div>
            <div className="text-xs text-slate-400">En charge</div>
          </div>
          <div className="bg-slate-800 rounded-lg p-3 text-center">
            <div className="text-2xl font-bold text-yellow-400">{stats.violations}</div>
            <div className="text-xs text-slate-400">Infractions</div>
          </div>
        </div>

        {/* Grille de parking */}
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <div className="space-y-4">
            {zones.map((zone, zoneIdx) => (
              <div key={zone} className="flex items-center gap-4">
                <div className="w-8 h-8 bg-slate-700 rounded flex items-center justify-center text-white font-bold">
                  {zone}
                </div>
                <div className="flex gap-1 flex-wrap">
                  {spots.filter(s => s.zone === zone).map(spot => (
                    <ParkingSpot
                      key={spot.id}
                      spot={spot}
                      isSelected={selectedSpot?.id === spot.id}
                      onHover={(s) => handleHover(s, window.event)}
                      onLeave={handleHoverLeave}
                      onClick={setSelectedSpot}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
          
          {/* Indications zones */}
          <div className="mt-4 pt-4 border-t border-slate-700 text-sm text-slate-500">
            <span className="mr-4">Zone A-B: Standard + EV</span>
            <span className="mr-4">Zone C-D: Standard + EV</span>
            <span className="text-yellow-500">⚡ 10 bornes EV par zone</span>
          </div>
        </div>

        {/* Tooltip */}
        <SpotTooltip spot={hoveredSpot} position={tooltipPos} />
      </div>

      {/* Panneau Simulation */}
      <div className="w-80 space-y-4">
        {/* AI Smart Recommendation Widget - Enhanced with actionable insights */}
        <div className="bg-gradient-to-br from-purple-900/40 to-slate-800 rounded-xl p-5 border border-purple-500/30">
          <h3 className="text-lg font-semibold text-white mb-3 flex items-center gap-2">
            <Brain className="w-5 h-5 text-purple-400" />
            Assistant AI Parking
          </h3>
          
          {/* Best Zone Recommendation based on vehicle type */}
          {(() => {
            // Calculate real-time stats per zone
            const zoneData = ['A', 'B', 'C', 'D'].map(zone => {
              const zoneSpots = spots.filter(s => s.zone === zone);
              const available = zoneSpots.filter(s => s.status === 'available').length;
              const evAvailable = zoneSpots.filter(s => s.status === 'available' && s.isEV).length;
              const total = zoneSpots.length;
              // Pricing per zone (MAD/heure)
              const prices = { A: { std: 15, ev: 20 }, B: { std: 10, ev: 15 }, C: { std: 8, ev: 12 }, D: { std: 5, ev: 8 } };
              const price = vehicleType === 'ev' ? prices[zone].ev : prices[zone].std;
              return { zone, available, evAvailable, total, price, occupancy: ((total - available) / total * 100).toFixed(0) };
            });
            // Find best zone for current vehicle type
            const bestZone = vehicleType === 'ev' 
              ? zoneData.filter(z => z.evAvailable > 0).sort((a, b) => a.price - b.price)[0]
              : zoneData.filter(z => z.available > 0).sort((a, b) => a.price - b.price)[0];
            const evOnStdWarning = vehicleType === 'ev' && bestZone && bestZone.evAvailable === 0;
            return (
              <div className="space-y-3">
                {/* Vehicle Type Indicator */}
                <div className="flex items-center gap-2 text-sm bg-slate-700/50 rounded-lg p-2">
                  <span className="text-slate-400">Véhicule:</span>
                  <span className={`font-bold ${vehicleType === 'ev' ? 'text-yellow-400' : 'text-blue-400'}`}>
                    {vehicleType === 'ev' ? '⚡ Électrique' : '🚗 Normal'}
                  </span>
                </div>
                {/* Best Zone Recommendation */}
                {bestZone ? (
                  <div className="bg-green-900/30 border border-green-500/30 rounded-lg p-3">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-green-400 font-semibold">✨ Recommandation</span>
                    </div>
                    <div className="text-white">
                      <span className="text-2xl font-bold text-green-400">Zone {bestZone.zone}</span>
                      <span className="text-slate-400 ml-2">({bestZone.available} places libres)</span>
                    </div>
                    <div className="text-sm text-slate-300 mt-1">
                      💰 <span className="text-green-400 font-semibold">{bestZone.price} MAD/h</span>
                      {vehicleType === 'ev' && <span className="text-yellow-400 ml-2">⚡ {bestZone.evAvailable} bornes EV</span>}
                    </div>
                  </div>
                ) : (
                  <div className="bg-red-900/30 border border-red-500/30 rounded-lg p-3">
                    <span className="text-red-400">⚠️ Aucune place disponible</span>
                  </div>
                )}
                
                {/* EV Warning if no EV spots available */}
                {evOnStdWarning && (
                  <div className="bg-yellow-900/30 border border-yellow-500/30 rounded-lg p-2 text-xs">
                    <span className="text-yellow-400">⚠️ Pas de borne EV libre. Places standard disponibles.</span>
                  </div>
                )}
                
                {/* Penalty Warning for EV */}
                {vehicleType === 'normal' && (
                  <div className="bg-orange-900/20 border border-orange-500/20 rounded-lg p-2 text-xs">
                    <span className="text-orange-300">⚠️ Évitez places EV (1-10): <span className="font-bold text-red-400">Pénalité x3!</span></span>
                  </div>
                )}
                
                {/* Zone Comparison */}
                <div className="mt-3">
                  <div className="text-xs text-slate-400 mb-2">Tarifs par zone (MAD/h)</div>
                  <div className="grid grid-cols-2 gap-2">
                    {zoneData.map(z => (
                      <div key={z.zone} className={`rounded p-2 text-center ${
                        bestZone?.zone === z.zone ? 'bg-green-900/40 border border-green-500/30' : 'bg-slate-700/50'
                      }`}>
                        <div className="text-xs text-slate-400">Zone {z.zone}</div>
                        <div className="text-sm font-bold text-white">{z.price} MAD</div>
                        <div className={`text-xs ${z.available > 5 ? 'text-green-400' : z.available > 0 ? 'text-yellow-400' : 'text-red-400'}`}>
                          {z.available}/{z.total} libres
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                
                {/* Cost Estimate */}
                {bestZone && (
                  <div className="bg-slate-700/30 rounded-lg p-2 text-sm">
                    <div className="text-slate-400 text-xs mb-1">Estimation coût (Zone {bestZone.zone})</div>
                    <div className="flex justify-between text-slate-300">
                      <span>30 min:</span><span className="font-semibold">{(bestZone.price / 2).toFixed(2)} MAD</span>
                    </div>
                    <div className="flex justify-between text-slate-300">
                      <span>1 heure:</span><span className="font-semibold">{bestZone.price.toFixed(2)} MAD</span>
                    </div>
                    <div className="flex justify-between text-slate-300">
                      <span>2 heures:</span><span className="font-semibold">{(bestZone.price * 2).toFixed(2)} MAD</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        <div className="bg-slate-800 rounded-xl p-5 border border-slate-700">
          <h3 className="text-lg font-semibold text-white mb-4">🎮 Simulation</h3>
          
          {/* Sélection type véhicule */}
          <div className="mb-4">
            <label className="text-sm text-slate-400 mb-2 block">Type de véhicule</label>
            <div className="flex gap-2">
              <button
                onClick={() => setVehicleType('normal')}
                className={`flex-1 py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-colors ${
                  vehicleType === 'normal' 
                    ? 'bg-blue-600 text-white' 
                    : 'bg-slate-700 text-slate-400 hover:bg-slate-600'
                }`}
              >
                <Car className="w-4 h-4" /> Normal
              </button>
              <button
                onClick={() => setVehicleType('ev')}
                className={`flex-1 py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-colors ${
                  vehicleType === 'ev' 
                    ? 'bg-yellow-600 text-white' 
                    : 'bg-slate-700 text-slate-400 hover:bg-slate-600'
                }`}
              >
                <Zap className="w-4 h-4" /> EV
              </button>
            </div>
          </div>

          {/* Place sélectionnée */}
          {selectedSpot && (
            <div className="mb-4 p-3 bg-slate-700 rounded-lg">
              <div className="text-sm text-slate-400">Place sélectionnée</div>
              <div className="text-xl font-bold text-white flex items-center gap-2">
                {selectedSpot.id}
                {selectedSpot.isEV && <Zap className="w-4 h-4 text-yellow-400" />}
              </div>
              <div className="text-sm text-slate-400">
                Statut: {selectedSpot.status === 'available' ? '🟢 Libre' : 
                        selectedSpot.status === 'reserved' ? '🔵 Réservé' : '🔴 Occupé'}
              </div>
              
              {/* Info véhicule et charge */}
              {selectedSpot.status === 'occupied' && selectedSpot.vehicle && (
                <div className="mt-2 pt-2 border-t border-slate-600 text-sm">
                  <div className="text-slate-300">
                    🚗 {selectedSpot.vehicle.type === 'ev' ? 'Véhicule EV' : 'Véhicule Normal'}
                  </div>
                  
                  {/* Charging status */}
                  {selectedSpot.isEV && (
                    <div className="mt-1">
                      {selectedSpot.vehicle.type === 'ev' ? (
                        selectedSpot.isCharging ? (
                          <span className="text-green-400 flex items-center gap-1">
                            <Zap className="w-3 h-3" /> Charge en cours...
                          </span>
                        ) : (
                          <span className="text-cyan-400 flex items-center gap-1">
                            <Zap className="w-3 h-3" /> Charge disponible
                          </span>
                        )
                      ) : (
                        <span className="text-yellow-400 flex items-center gap-1">
                          ⚠️ Non-EV - Parking uniquement (pénalité)
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Boutons d'action */}
          <div className="space-y-2">
            <button
              onClick={handleReserve}
              disabled={!selectedSpot || selectedSpot.status !== 'available'}
              className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-lg flex items-center justify-center gap-2 transition-colors"
            >
              <Bookmark className="w-5 h-5" /> Réserver
            </button>
            
            <button
              onClick={handleArrive}
              disabled={!selectedSpot || selectedSpot.status === 'occupied'}
              className="w-full py-3 bg-green-600 hover:bg-green-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-lg flex items-center justify-center gap-2 transition-colors"
            >
              <Play className="w-5 h-5" /> Arrivée
            </button>
            
            <button
              onClick={handleDepart}
              disabled={!selectedSpot || selectedSpot.status !== 'occupied'}
              className="w-full py-3 bg-red-600 hover:bg-red-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-lg flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut className="w-5 h-5" /> Départ
            </button>
            
            <button
              onClick={handleMalGare}
              disabled={!selectedSpot || selectedSpot.status !== 'occupied' || selectedSpot.violation}
              className="w-full py-3 bg-yellow-600 hover:bg-yellow-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-lg flex items-center justify-center gap-2 transition-colors"
            >
              <AlertTriangle className="w-5 h-5" /> Signaler Mal Garé
            </button>
            
            {/* Séparateur EV Charging */}
            <div className="border-t border-slate-600 my-3 pt-2">
              <p className="text-sm text-cyan-400 font-semibold mb-2 flex items-center gap-1">
                <Zap className="w-4 h-4" /> EV Charging
              </p>
            </div>
            
            {/* Start Charge - Only for EV cars on EV spots not already charging */}
            <button
              onClick={handleStartCharge}
              disabled={!selectedSpot || !selectedSpot.isEV || selectedSpot.status !== 'occupied' || selectedSpot.isCharging || selectedSpot.vehicle?.type !== 'ev'}
              className="w-full py-3 bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-lg flex items-center justify-center gap-2 transition-colors"
              title={selectedSpot?.vehicle?.type !== 'ev' ? 'Seuls les véhicules EV peuvent charger' : ''}
            >
              <Zap className="w-5 h-5" /> Démarrer Charge
            </button>
            
            {/* Helper text for disabled charging */}
            {selectedSpot && selectedSpot.isEV && selectedSpot.status === 'occupied' && selectedSpot.vehicle?.type !== 'ev' && (
              <p className="text-xs text-yellow-400 text-center -mt-1 mb-1">
                ⚠️ Véhicule non-EV ne peut pas charger
              </p>
            )}
            
            {/* Stop Charge - Only when charging is active */}
            <button
              onClick={handleStopCharge}
              disabled={!selectedSpot || !selectedSpot.isCharging}
              className="w-full py-3 bg-orange-600 hover:bg-orange-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-lg flex items-center justify-center gap-2 transition-colors"
            >
              <XCircle className="w-5 h-5" /> Arrêter Charge
            </button>
            
            {/* Charging status indicator */}
            {selectedSpot && selectedSpot.isCharging && (
              <p className="text-xs text-green-400 text-center -mt-1 mb-1 flex items-center justify-center gap-1">
                <span className="animate-pulse">●</span> Charge en cours - Cliquez Arrêter ou Départ pour terminer
              </p>
            )}
            
            {/* Séparateur */}
            <div className="border-t border-slate-600 my-3"></div>
            
            {/* Bouton Reset */}
            <button
              onClick={handleReset}
              className="w-full py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 hover:text-white rounded-lg flex items-center justify-center gap-2 transition-colors text-sm"
            >
              🔄 Réinitialiser Ledger
            </button>
          </div>

          {!selectedSpot && (
            <p className="text-sm text-slate-500 mt-3 text-center">
              Cliquez sur une place pour la sélectionner
            </p>
          )}
        </div>

        {/* Log de simulation */}
        <div className="bg-slate-800 rounded-xl p-5 border border-slate-700 max-h-80 overflow-hidden flex flex-col">
          <h3 className="text-lg font-semibold text-white mb-3">📋 Log Blockchain</h3>
          <div className="flex-1 overflow-y-auto space-y-1 font-mono text-xs">
            {logs.length === 0 ? (
              <p className="text-slate-500">Aucune transaction...</p>
            ) : (
              logs.slice().reverse().map((log, i) => (
                <div
                  key={i}
                  className={`py-1 ${
                    log.type === 'success' ? 'text-green-400' :
                    log.type === 'error' ? 'text-red-400' :
                    log.type === 'warning' ? 'text-yellow-400' :
                    log.type === 'pending' ? 'text-blue-400' :
                    'text-slate-400'
                  }`}
                >
                  <span className="text-slate-600">[{log.time}]</span> {log.message}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
