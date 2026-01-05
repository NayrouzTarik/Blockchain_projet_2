import { useCallback, useRef } from 'react';
import { useStore } from '../store/useStore';

const WS_URL = 'ws://localhost:3003';

export function useWebSocket() {
  const socketRef = useRef(null);
  const reconnectTimeoutRef = useRef(null);
  
  const {
    setConnected,
    setMetrics,
    updateParkingSpot,
    updateChargingStation,
    setSimulatorStatus,
    setCurrentExperiment,
    addEvent,
    setBlockchainConfig,
    resetParkingData,
    setParkingSpots,
    setChargingStations,
    clearEvents
  } = useStore();

  const connect = useCallback(() => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    console.log('Connecting to WebSocket...', WS_URL);
    const socket = new WebSocket(WS_URL);

    socket.onopen = () => {
      console.log('WebSocket connected');
      setConnected(true);
      
      // Clear any pending reconnect
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
    };

    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        handleMessage(message);
      } catch (error) {
        console.error('Error parsing WebSocket message:', error);
      }
    };

    socket.onclose = () => {
      console.log('WebSocket disconnected');
      setConnected(false);
      
      // Attempt to reconnect after 3 seconds
      reconnectTimeoutRef.current = setTimeout(() => {
        console.log('Attempting to reconnect...');
        connect();
      }, 3000);
    };

    socket.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    socketRef.current = socket;
  }, [setConnected]);

  const handleMessage = useCallback((message) => {
    const { type, data, timestamp } = message;

    switch (type) {
      // Connection messages
      case 'connected':
        console.log('✅ Connected to backend WebSocket');
        break;

      // Transaction updates
      case 'transaction':
        // Update metrics from transaction data
        if (data?.metrics) {
          setMetrics(data.metrics);
        }
        addEvent({ type, data, timestamp });
        break;

      case 'metrics.update':
        setMetrics(data);
        break;

      // Parking events
      case 'parking.reserved':
      case 'parking.occupied':
      case 'parking.liberated':
      case 'parking.mal-gare':
        updateParkingSpot(data.spotId, data);
        addEvent({ type, data, timestamp });
        break;

      // LEDGER RESET - Clear all parking/charging data
      case 'parking.ledger-reset':
      case 'ledger.reset':
      case 'charging.ledger-reset':
        console.log('🔄 Ledger reset detected - clearing all data');
        resetParkingData();
        clearEvents();
        addEvent({ type: 'system', data: { message: 'Ledger réinitialisé' }, timestamp });
        // Force page reload to refresh all data
        window.location.reload();
        break;

      // Charging events
      case 'charging.started':
      case 'charging.stopped':
        updateChargingStation(data.stationId, data);
        addEvent({ type, data, timestamp });
        break;

      // Simulator events
      case 'simulator.started':
      case 'simulator.stopped':
      case 'simulator.configUpdated':
        setSimulatorStatus(data);
        addEvent({ type, data, timestamp });
        break;

      case 'simulator.parkingEvent':
      case 'simulator.chargingEvent':
        addEvent({ type, data, timestamp });
        break;

      // Experiment events
      case 'experiment.started':
        setCurrentExperiment(data);
        addEvent({ type, data, timestamp });
        break;

      case 'experiment.completed':
      case 'experiment.cancelled':
        setCurrentExperiment(null);
        addEvent({ type, data, timestamp });
        break;

      // Config events
      case 'config.changed':
        setBlockchainConfig(data);
        addEvent({ type, data, timestamp });
        break;

      case 'metrics.reset':
        addEvent({ type, data: { message: 'Metrics reset' }, timestamp });
        break;

      default:
        // Don't log unknown types to avoid console spam
        // console.log('Unknown message type:', type);
        break;
    }
  }, [setMetrics, updateParkingSpot, updateChargingStation, setSimulatorStatus, setCurrentExperiment, addEvent, setBlockchainConfig, resetParkingData, clearEvents]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }
    if (socketRef.current) {
      socketRef.current.close();
    }
  }, []);

  const send = useCallback((message) => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify(message));
    }
  }, []);

  return {
    connect,
    disconnect,
    send,
    socket: socketRef.current
  };
}

export default useWebSocket;
