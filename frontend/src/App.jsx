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

import { motion, AnimatePresence } from 'framer-motion';

function BootSequence({ onComplete }) {
  const [text, setText] = useState('');
  const fullText = "INITIALIZING FRAUDSHIELD OS...\nESTABLISHING SECURE CONNECTION...\nLOADING NEURAL MODELS...\nACCESS GRANTED.";

  useEffect(() => {
    let iter = 0;
    const interval = setInterval(() => {
      setText(fullText.slice(0, iter));
      iter += 2;
      if (iter > fullText.length + 10) {
        clearInterval(interval);
        setTimeout(onComplete, 400);
      }
    }, 30);
    return () => clearInterval(interval);
  }, [onComplete]);

  return (
    <motion.div 
      key="boot"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.05, filter: 'blur(8px)' }}
      transition={{ duration: 0.4 }}
      className="fixed inset-0 bg-black z-50 flex flex-col items-center justify-center overflow-hidden"
    >
      {/* Subtle background glow */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.1),transparent_50%)] pointer-events-none" />
      
      <div className="text-[#10B981] font-mono text-[13px] sm:text-[15px] whitespace-pre-wrap text-center tracking-widest leading-loose drop-shadow-[0_0_8px_rgba(16,185,129,0.8)]">
        {text}
        <span className="animate-pulse">_</span>
      </div>
    </motion.div>
  );
}

export default function App() {
  const [activeView, setActiveView]     = useState('intel');
  const [activeSection, setActiveSection] = useState('overview');
  const [selectedEntity, setSelectedEntity] = useState(null);

  const [authView, setAuthView] = useState('login');
  const [user, setUser]         = useState(null);
  const [token, setToken]       = useState(null);
  const [authBackend, setAuthBackend] = useState(null);
  const [hydrating, setHydrating] = useState(true);
  const [booting, setBooting]   = useState(true);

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

  const renderIntel = () => {
    if (selectedEntity) {
      return (
        <EntityDetailPage
          nodeId={selectedEntity}
          onBack={() => setSelectedEntity(null)}
          onSelectEntity={(id) => setSelectedEntity(id)}
        />
      );
    }
    if (activeSection && ENTITY_TYPE_BY_SECTION[activeSection]) {
      return (
        <EntityListPage
          type={ENTITY_TYPE_BY_SECTION[activeSection]}
          onBack={() => setActiveSection('overview')}
          onSelect={(id) => setSelectedEntity(id)}
        />
      );
    }
    return <FraudNetworkGraph />;
  };

  if (hydrating) return null;

  return (
    <AnimatePresence mode="wait">
      {booting ? (
        <BootSequence onComplete={() => setBooting(false)} />
      ) : (!user || !token) ? (
        <motion.div 
          key="auth" 
          initial={{ opacity: 0, filter: 'blur(10px)', scale: 1.02 }} 
          animate={{ opacity: 1, filter: 'blur(0px)', scale: 1 }} 
          exit={{ opacity: 0, filter: 'blur(8px)', scale: 0.98 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="h-full w-full"
        >
          {authView === 'login' 
            ? <Login onAuth={handleAuth} onSwitchToSignup={() => setAuthView('signup')} />
            : <Signup onAuth={handleAuth} onSwitchToLogin={() => setAuthView('login')} />}
        </motion.div>
      ) : (
        <motion.div 
          key="app" 
          initial={{ opacity: 0, filter: 'blur(12px)', scale: 0.96 }} 
          animate={{ opacity: 1, filter: 'blur(0px)', scale: 1 }} 
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
          className="h-full w-full"
        >
          <DashboardLayout
            activeView={activeView}
            setActiveView={setActiveView}
            activeSection={activeSection}
            setActiveSection={(s) => { setActiveSection(s); setSelectedEntity(null); }}
            user={user}
            onSignOut={handleSignOut}
          >
            {activeView === 'intel'    && renderIntel()}
            {activeView === 'shield'   && <ScamShield />}
            {activeView === 'geo'      && <GeospatialDashboard />}
            {activeView === 'currency' && <CurrencyDetector />}
          </DashboardLayout>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
