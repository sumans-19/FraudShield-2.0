import { useState, useEffect } from 'react';
import axios from 'axios';
import DashboardLayout from './components/layout/DashboardLayout';
import FraudNetworkGraph from './components/intel/FraudNetworkGraph';
import ScamShield from './components/intel/ScamShield';
import GeospatialDashboard from './components/intel/GeospatialDashboard';
import EntityListPage from './components/intel/EntityListPage';
import EntityDetailPage from './components/intel/EntityDetailPage';
import CurrencyDetector from './components/intel/CurrencyDetector';
import { Login, Signup } from './components/auth/AuthShell';
import ChatWidget from './components/channels/ChatWidget';
import CitizenShieldDashboard from './components/channels/CitizenShieldDashboard';

import { API_BASE } from './api.js';

const TOKEN_KEY = 'fraudshield_token';
const USER_KEY  = 'fraudshield_user';

const ENTITY_TYPE_BY_SECTION = {
  victims:  'victim',
  mules:    'mule_account',
  kingpins: 'kingpin_account',
  devices:  'device',
  scammers: 'scammer_number',
};

export default function App() {
  const [activeView, setActiveView]     = useState('intel');
  const [activeSection, setActiveSection] = useState('overview');
  const [selectedEntity, setSelectedEntity] = useState(null);

  const [authView, setAuthView] = useState('login');
  const [user, setUser]         = useState(null);
  const [token, setToken]       = useState(null);
  const [authBackend, setAuthBackend] = useState(null);
  const [hydrating, setHydrating] = useState(true);

  useEffect(() => {
    try {
      const t = localStorage.getItem(TOKEN_KEY);
      const u = localStorage.getItem(USER_KEY);
      if (t && u) {
        setToken(t);
        setUser(JSON.parse(u));
        axios.defaults.headers.common.Authorization = `Bearer ${t}`;
      }
    } catch { /* ignore */ }
    setHydrating(false);
  }, []);

  const handleAuth = (u, t, backend) => {
    setUser(u);
    setToken(t);
    setAuthBackend(backend || 'in-memory');
    try {
      localStorage.setItem(TOKEN_KEY, t);
      localStorage.setItem(USER_KEY, JSON.stringify(u));
    } catch { /* ignore */ }
    axios.defaults.headers.common.Authorization = `Bearer ${t}`;
  };

  const handleSignOut = () => {
    setUser(null);
    setToken(null);
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    } catch { /* ignore */ }
    delete axios.defaults.headers.common.Authorization;
    setAuthView('login');
  };

  // Render the right content for the current "intel" section
  const renderIntel = () => {
    // If a specific entity is selected, show the detail page
    if (selectedEntity) {
      return (
        <EntityDetailPage
          nodeId={selectedEntity}
          onBack={() => setSelectedEntity(null)}
          onSelectEntity={(id) => setSelectedEntity(id)}
        />
      );
    }
    // Sub-section listing pages
    if (activeSection && ENTITY_TYPE_BY_SECTION[activeSection]) {
      return (
        <EntityListPage
          type={ENTITY_TYPE_BY_SECTION[activeSection]}
          onBack={() => setActiveSection('overview')}
          onSelect={(id) => setSelectedEntity(id)}
        />
      );
    }
    // Default: the layered network graph
    return <FraudNetworkGraph />;
  };

  if (hydrating) return null;

  if (!user || !token) {
    if (authView === 'login') {
      return <Login onAuth={handleAuth} onSwitchToSignup={() => setAuthView('signup')} />;
    }
    return <Signup onAuth={handleAuth} onSwitchToLogin={() => setAuthView('login')} />;
  }

  return (
    <>
      <DashboardLayout
        activeView={activeView}
        setActiveView={setActiveView}
        activeSection={activeSection}
        setActiveSection={(s) => { setActiveSection(s); setSelectedEntity(null); }}
        user={user}
        onSignOut={handleSignOut}
      >
        {activeView === 'intel'          && renderIntel()}
        {activeView === 'shield'         && <ScamShield />}
        {activeView === 'geo'            && <GeospatialDashboard />}
        {activeView === 'currency'       && <CurrencyDetector />}
        {activeView === 'citizen-shield' && <CitizenShieldDashboard />}
      </DashboardLayout>
      <ChatWidget />
    </>
  );
}
