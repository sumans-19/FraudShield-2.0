import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield, Target, ShieldCheck, Globe2, LogOut, Radio,
  ChevronDown, Users, Building2, Crown, Fingerprint, Phone, Network, Banknote,
  MessageSquare,
} from 'lucide-react';

const navItems = [
  {
    id: 'intel',
    icon: Target,
    label: 'Graph Intel',
    children: [
      { id: 'overview',  icon: Network,      label: 'Network Overview' },
      { id: 'victims',   icon: Users,        label: 'Victims' },
      { id: 'mules',     icon: Building2,    label: 'Mule Accounts' },
      { id: 'kingpins',  icon: Crown,        label: 'Kingpins' },
      { id: 'devices',   icon: Fingerprint,  label: 'Shared Devices' },
      { id: 'scammers',  icon: Phone,        label: 'Scammer Numbers' },
    ],
  },
  { id: 'shield', icon: ShieldCheck, label: 'Scam Shield' },
  { id: 'geo',    icon: Globe2,      label: 'Geo Intel' },
  { id: 'currency', icon: Banknote,   label: 'Currency Check' },
  { id: 'citizen-shield', icon: MessageSquare, label: 'Citizen Shield' },
];

export default function Sidebar({ activeView, setActiveView, activeSection, setActiveSection, user, onSignOut }) {
  const [expanded, setExpanded] = useState({ intel: true });

  const handleParentClick = (item) => {
    if (item.children) {
      // Toggle the accordion open/closed
      setExpanded((e) => ({ ...e, [item.id]: !e[item.id] }));
      // Also set the view to this parent so the user sees the overview
      setActiveView?.(item.id);
      if (item.children.length) setActiveSection?.(item.children[0].id);
    } else {
      setActiveView?.(item.id);
    }
  };

  const handleChildClick = (parentId, childId) => {
    setActiveView?.(parentId);
    setActiveSection?.(childId);
  };

  return (
    <motion.aside
      className="w-[240px] shrink-0 bg-sidebar flex flex-col py-10 px-6 rounded-l-[32px] border-r border-accent/15"
      initial={{ x: -20, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
    >
      {/* Branding */}
      <div className="flex items-center gap-3 px-2 mb-10">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center bg-white text-black shrink-0"
          style={{ boxShadow: '0 0 18px rgba(16,185,129,0.40)' }}
        >
          <Shield size={20} strokeWidth={2.4} />
        </div>
        <div className="leading-tight">
          <p className="text-[18px] font-bold text-white tracking-tight">FraudShield</p>
          <p className="text-[10px] text-accent-light uppercase tracking-[0.22em] font-bold mt-0.5">AI · INDIA</p>
        </div>
      </div>

      {/* Section label */}
      <p className="px-5 mb-3 text-[10px] uppercase tracking-[0.22em] text-muted font-semibold">
        Modules
      </p>

      {/* Navigation */}
      <nav className="flex flex-col gap-1.5">
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          const isOpen = expanded[item.id] && !!item.children;
          return (
            <div key={item.id} className="flex flex-col">
              <motion.button
                onClick={() => handleParentClick(item)}
                className={`flex items-center gap-4 px-5 py-3 rounded-2xl text-[14px] font-semibold transition-all duration-200 cursor-pointer w-full text-left border ${
                  isActive && !item.children
                    ? 'bg-[#111811] text-[#10B981] border-[#10B981]/40 shadow-[inset_2px_0_0_#10B981,0_0_18px_rgba(16,185,129,0.18)]'
                    : isActive
                    ? 'bg-[#111811] text-primary border-[#10B981]/30'
                    : 'bg-transparent text-muted hover:text-primary hover:bg-white/5 border-transparent'
                }`}
                whileHover={!isActive ? { x: 4, transition: { duration: 0.2 } } : {}}
              >
                <item.icon size={20} strokeWidth={2} />
                <span className="flex-1">{item.label}</span>
                {item.children && (
                  <ChevronDown
                    size={15}
                    className={`text-muted transition-transform duration-200 ${isOpen ? 'rotate-180 text-accent-light' : ''}`}
                  />
                )}
              </motion.button>

              {/* Sub-nav for expandable parents */}
              {item.children && (
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      key="subnav"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: 'easeInOut' }}
                      className="overflow-hidden"
                    >
                      <div className="ml-4 mt-1 mb-1.5 border-l border-accent/15 pl-3 flex flex-col gap-1">
                        {item.children.map((child) => {
                          const childActive = activeView === item.id && activeSection === child.id;
                          return (
                            <button
                              key={child.id}
                              onClick={() => handleChildClick(item.id, child.id)}
                              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-[12.5px] font-semibold transition-all text-left ${
                                childActive
                                  ? 'bg-accent/10 text-accent-light'
                                  : 'text-muted hover:text-primary hover:bg-white/5'
                              }`}
                            >
                              <child.icon size={14} strokeWidth={2.2} />
                              <span>{child.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              )}
            </div>
          );
        })}
      </nav>

      {/* System status card pinned at the bottom */}
      <div className="mt-auto space-y-3">
        {user && (
          <div
            className="rounded-2xl p-3.5 border border-white/10 bg-black flex items-center gap-3"
          >
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center text-[12px] font-bold text-black bg-white shrink-0"
            >
              {user.name?.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase() || 'AN'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[12px] font-bold text-white truncate">{user.name}</p>
              <p className="text-[10px] text-muted truncate">{user.email}</p>
            </div>
            <button
              onClick={onSignOut}
              className="w-8 h-8 rounded-lg bg-white/5 hover:bg-accent/20 text-muted hover:text-accent-light flex items-center justify-center transition-colors"
              title="Sign out"
            >
              <LogOut size={14} />
            </button>
          </div>
        )}

        <div
          className="rounded-2xl p-4 border border-white/10 bg-black"
        >
          <div className="flex items-center gap-2 mb-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent-light opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-accent-light"></span>
            </span>
            <p className="text-[11px] uppercase font-bold tracking-widest text-accent-light">Live</p>
          </div>
          <p className="text-[12px] text-muted leading-relaxed">
            Real-time ingestion engine streaming
            <span className="text-white font-semibold"> scam reports</span> across India.
          </p>
          <div className="mt-3 pt-3 border-t border-white/10 flex items-center gap-1.5">
            <Radio size={12} className="text-accent-light" />
            <span className="text-[10px] font-mono uppercase tracking-wider text-muted">v3.0 · build 0713</span>
          </div>
        </div>
      </div>
    </motion.aside>
  );
}
