import { NavLink } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Wifi, 
  WifiOff,
  Home,
  Github,
  MapPin,
  BarChart3,
  Brain,
  FlaskConical
} from 'lucide-react';
import { useStore } from '../store/useStore';

function Layout({ children }) {
  const { isConnected, metrics } = useStore();

  const navItems = [
    { to: '/', icon: Home, label: 'Dashboard' },
    { to: '/parking', icon: MapPin, label: 'Parking & EV Map' },
    { to: '/blockchain', icon: BarChart3, label: 'Analyse Blockchain' },
    { to: '/ai-agent', icon: Brain, label: 'AI Agent' },
    { to: '/experiments', icon: FlaskConical, label: 'Résultats Expériences' }
  ];

  return (
    <div className="min-h-screen flex">
      {/* Sidebar */}
      <aside className="w-64 bg-slate-900 border-r border-slate-700 flex flex-col">
        {/* Logo */}
        <div className="p-6 border-b border-slate-700">
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            🅿️ Smart Parking
          </h1>
          <p className="text-sm text-slate-400 mt-1">Blockchain Performance</p>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-4 space-y-2">
          {navItems.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                  isActive
                    ? 'bg-primary-600 text-white'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              <Icon size={20} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Connection Status */}
        <div className="p-4 border-t border-slate-700">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {isConnected ? (
                <>
                  <Wifi size={16} className="text-green-500" />
                  <span className="text-sm text-green-500">Connecté</span>
                </>
              ) : (
                <>
                  <WifiOff size={16} className="text-red-500" />
                  <span className="text-sm text-red-500">Déconnecté</span>
                </>
              )}
            </div>
          </div>
          
          {/* Quick Metrics */}
          {isConnected && (
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="bg-slate-800 p-2 rounded">
                <div className="text-slate-400">TPS</div>
                <div className="text-white font-bold">{metrics.tps || 0}</div>
              </div>
              <div className="bg-slate-800 p-2 rounded">
                <div className="text-slate-400">Latence</div>
                <div className="text-white font-bold">{metrics.averageLatency || 0}ms</div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-700">
          <a
            href="https://github.com"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-slate-500 hover:text-white text-sm"
          >
            <Github size={16} />
            <span>Hyperledger Fabric</span>
          </a>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto p-6 bg-slate-900">
        {children}
      </main>
    </div>
  );
}

export default Layout;
