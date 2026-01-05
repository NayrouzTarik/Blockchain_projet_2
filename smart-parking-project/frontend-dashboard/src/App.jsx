import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import ParkingMap from './pages/ParkingMap';
import BlockchainAnalysis from './pages/BlockchainAnalysis';
import AIAgent from './pages/AIAgent';
import ExperimentResults from './pages/ExperimentResults';
import { useEffect } from 'react';
import { useWebSocket } from './hooks/useWebSocket';

function App() {
  const { connect } = useWebSocket();

  useEffect(() => {
    connect();
  }, [connect]);

  return (
    <Router>
      <Layout>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/parking" element={<ParkingMap />} />
          <Route path="/blockchain" element={<BlockchainAnalysis />} />
          <Route path="/ai-agent" element={<AIAgent />} />
          <Route path="/experiments" element={<ExperimentResults />} />
        </Routes>
      </Layout>
    </Router>
  );
}

export default App;
