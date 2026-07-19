import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MessageSquare,
  Globe,
  Radio,
  FileText,
  ShieldAlert,
  RefreshCw,
  Activity,
  TrendingUp,
  X,
} from 'lucide-react';
import { API_BASE } from '../../api.js';

export default function CitizenShieldDashboard() {
  const [stats, setStats] = useState({
    by_channel: { web: 0, telegram: 0, whatsapp: 0 },
    total_sessions: 0,
    total_high_risk: 0
  });
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hoveredNode, setHoveredNode] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);

  const graphNodes = useMemo(() => {
    const cx = 250;
    const cy = 200;
    
    // Channel Hub configs
    const channels = {
      telegram: { id: 'hub_telegram', label: 'Telegram Hub', color: '#0EA5E9', x: cx + 90 * Math.cos(-30 * Math.PI / 180), y: cy + 95 * Math.sin(-30 * Math.PI / 180), angle: -30 * Math.PI / 180 },
      whatsapp: { id: 'hub_whatsapp', label: 'WhatsApp Hub', color: '#22C55E', x: cx + 90 * Math.cos(90 * Math.PI / 180), y: cy + 95 * Math.sin(90 * Math.PI / 180), angle: 90 * Math.PI / 180 },
      web: { id: 'hub_web', label: 'Web Hub', color: '#10B981', x: cx + 90 * Math.cos(210 * Math.PI / 180), y: cy + 95 * Math.sin(210 * Math.PI / 180), angle: 210 * Math.PI / 180 }
    };
    
    // Group incidents (latest 5 per channel)
    const tgIncs = incidents.filter(inc => inc.source?.includes('telegram')).slice(0, 5);
    const waIncs = incidents.filter(inc => inc.source?.includes('whatsapp')).slice(0, 5);
    const webIncs = incidents.filter(inc => inc.source?.includes('web') || (!inc.source?.includes('telegram') && !inc.source?.includes('whatsapp'))).slice(0, 5);
    
    const nodes = [
      { id: 'core', label: 'Shield Core', color: '#FFFFFF', x: cx, y: cy, type: 'core', radius: 14 }
    ];
    
    const links = [];
    
    // Helper to add nodes and links for a channel
    const addChannel = (chanKey, list) => {
      const hub = channels[chanKey];
      nodes.push({ ...hub, type: 'hub', radius: 10 });
      links.push({ from: hub.id, to: 'core', color: hub.color, path: `M ${hub.x} ${hub.y} L ${cx} ${cy}` });
      
      const k = list.length;
      list.forEach((inc, idx) => {
        let angle = hub.angle;
        if (k > 1) {
          const spread = 90 * Math.PI / 180; // 90 degrees spread
          angle = hub.angle - spread/2 + (idx / (k - 1)) * spread;
        }
        
        const dist = 75;
        const ix = hub.x + dist * Math.cos(angle);
        const iy = hub.y + dist * Math.sin(angle);
        
        const incNode = {
          id: inc.id,
          label: `${inc.city || 'Alert'}`,
          color: hub.color,
          x: ix,
          y: iy,
          type: 'incident',
          radius: 7,
          data: inc
        };
        nodes.push(incNode);
        links.push({ from: inc.id, to: hub.id, color: hub.color, path: `M ${ix} ${iy} L ${hub.x} ${hub.y}` });
      });
    };
    
    addChannel('telegram', tgIncs);
    addChannel('whatsapp', waIncs);
    addChannel('web', webIncs);
    
    return { nodes, links };
  }, [incidents]);

  const fetchStatsAndIncidents = async () => {
    setLoading(true);
    try {
      const [resStats, resIncidents] = await Promise.all([
        axios.get(`${API_BASE}/channel/stats`),
        axios.get(`${API_BASE}/geo/live-incidents`)
      ]);
      setStats(resStats.data);
      // Filter incidents to show only citizen channel sources
      const citizenReports = resIncidents.data.incidents.filter(inc => 
        inc.source && (inc.source.startsWith('citizen_') || inc.source.startsWith('demo_'))
      );
      setIncidents(citizenReports);
    } catch (err) {
      console.error('Failed to fetch channel dashboard data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatsAndIncidents();
    // Poll every 10 seconds for real-time dashboard updates
    const interval = setInterval(fetchStatsAndIncidents, 10000);
    return () => clearInterval(interval);
  }, []);

  const getChannelBadge = (source) => {
    if (!source) return null;
    const isTelegram = source.includes('telegram');
    const isWeb = source.includes('web');
    const isWhatsapp = source.includes('whatsapp');
    
    let label = 'Unknown';
    let color = 'border-white/10 text-muted bg-white/5';
    
    if (isTelegram) {
      label = 'Telegram Bot';
      color = 'border-sky-500/30 text-sky-400 bg-sky-500/5';
    } else if (isWeb) {
      label = 'Web Portal';
      color = 'border-emerald-500/30 text-emerald-400 bg-emerald-500/5';
    } else if (isWhatsapp) {
      label = 'WhatsApp';
      color = 'border-green-500/30 text-green-400 bg-green-500/5';
    } else if (source.includes('simulation') || source.includes('demo')) {
      label = 'Simulated';
      color = 'border-amber-500/30 text-amber-400 bg-amber-500/5';
    }

    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[9px] font-mono font-bold uppercase tracking-wider ${color}`}>
        {label}
      </span>
    );
  };

  return (
    <div className="w-full h-full flex flex-col text-primary relative min-h-0">
      
      {/* Header */}
      <div className="flex justify-between items-center mb-5 shrink-0">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-[24px] font-bold text-white tracking-tight">Citizen Shield Access Hub</h1>
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border text-[10px] font-bold uppercase tracking-[0.18em] border-accent/40 bg-accent/10 text-accent-light">
              <span className="w-1.5 h-1.5 rounded-full bg-accent-light animate-pulse" />
              Multi-Channel Ingestion
            </span>
          </div>
          <p className="text-[12px] text-muted mt-1">
            Real-time citizen reporting pipeline via Telegram, Web chat, and WhatsApp webhooks.
          </p>
        </div>
        <button onClick={fetchStatsAndIncidents} disabled={loading}
                className="p-2.5 rounded-xl border border-white/10 hover:border-accent/40 text-muted hover:text-white transition-all cursor-pointer flex items-center gap-2 text-[12px] font-bold">
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          {loading ? 'Refreshing...' : 'Refresh Hub'}
        </button>
      </div>

      {/* Overview stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6 shrink-0">
        {/* Total active sessions */}
        <div className="bg-card border border-white/5 p-5 rounded-2xl flex items-center justify-between">
          <div>
            <p className="text-[10px] text-muted uppercase tracking-wider font-bold">Active Chat Sessions</p>
            <p className="text-[28px] font-bold font-mono text-white mt-1.5">{stats.total_sessions}</p>
            <p className="text-[10px] text-accent-light mt-1 flex items-center gap-1">
              <Activity size={10} /> Active in last 30m
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-accent/10 border border-accent/30 flex items-center justify-center text-accent-light">
            <RefreshCw size={18} />
          </div>
        </div>

        {/* High Risk Cases */}
        <div className="bg-card border border-white/5 p-5 rounded-2xl flex items-center justify-between">
          <div>
            <p className="text-[10px] text-muted uppercase tracking-wider font-bold">Scams Flagged (NCRP)</p>
            <p className="text-[28px] font-bold font-mono text-accent-light mt-1.5">{stats.total_high_risk}</p>
            <p className="text-[10px] text-muted mt-1 flex items-center gap-1">
              <ShieldAlert size={10} className="text-accent-light" /> High-risk reports generated
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-accent/10 border border-accent/30 flex items-center justify-center text-accent-light">
            <ShieldAlert size={18} />
          </div>
        </div>

        {/* Telegram active */}
        <div className="bg-card border border-white/5 p-5 rounded-2xl flex items-center justify-between">
          <div>
            <p className="text-[10px] text-muted uppercase tracking-wider font-bold">Telegram Bot Traffic</p>
            <p className="text-[28px] font-bold font-mono text-white mt-1.5">{stats.by_channel?.telegram || 0}</p>
            <p className="text-[10px] text-muted mt-1">Live Telegram updates</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
            <MessageSquare size={18} />
          </div>
        </div>

        {/* Web traffic */}
        <div className="bg-card border border-white/5 p-5 rounded-2xl flex items-center justify-between">
          <div>
            <p className="text-[10px] text-muted uppercase tracking-wider font-bold">Web Widget Sessions</p>
            <p className="text-[28px] font-bold font-mono text-white mt-1.5">{stats.by_channel?.web || 0}</p>
            <p className="text-[10px] text-muted mt-1">Floating chat sessions</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Globe size={18} />
          </div>
        </div>
      </div>

      {/* Main logs & details */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-5 gap-6">
        
        {/* Live Feed List */}
        <div className="lg:col-span-2 bg-card border border-white/5 rounded-[20px] p-6 flex flex-col min-h-0">
          <div className="flex justify-between items-center mb-4 shrink-0">
            <h2 className="text-[14px] font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Radio size={15} className="text-accent-light animate-pulse" />
              Live Ingested Citizen Incidents
            </h2>
            <span className="text-[11px] text-muted">{incidents.length} reports logged</span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-3 pr-2 min-h-0">
            {incidents.length > 0 ? (
              incidents.map((inc) => (
                <div key={inc.id} className="bg-[#080808] p-4 rounded-xl border border-white/5 flex flex-col md:flex-row justify-between items-start md:items-center gap-3 hover:border-accent/30 transition-colors">
                  <div className="space-y-1.5 max-w-[75%]">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-[11px] font-mono text-white font-bold">{inc.city}</span>
                      {getChannelBadge(inc.source)}
                      <span className="text-[10px] text-muted font-mono">{new Date(inc.reported_at).toLocaleTimeString('en-IN')}</span>
                    </div>
                    <p className="text-[12px] text-muted italic font-sans leading-relaxed">
                      "{inc.snippet}"
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[13px] font-bold font-mono text-accent-light">₹{Number(inc.amount_lost_inr || 0).toLocaleString('en-IN')}</p>
                    <p className="text-[9px] uppercase tracking-wider text-muted font-bold mt-1">NCRP Demanded</p>
                  </div>
                </div>
              ))
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-muted p-10">
                <FileText size={40} strokeWidth={1.5} className="mb-2 text-muted" />
                <p className="text-[13px]">No citizen incidents ingested yet.</p>
                <p className="text-[11px] mt-1 text-center">Use the web chat widget or Telegram bot to flag a scam.</p>
              </div>
            )}
          </div>
        </div>

        {/* Interactive Ingestion Map/Graph */}
        <div className="lg:col-span-3 bg-card border border-white/5 rounded-[20px] p-6 flex flex-col min-h-0 relative overflow-hidden">
          <div className="flex justify-between items-center mb-2 shrink-0">
            <div>
              <h2 className="text-[14px] font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Activity size={15} className="text-accent-light" />
                Ingestion Network Map
              </h2>
              <p className="text-[11px] text-muted mt-0.5">Interactive topology of incoming channel streams</p>
            </div>
            {selectedNode && (
              <button 
                onClick={() => setSelectedNode(null)}
                className="px-2 py-1 border border-white/10 hover:border-white/20 rounded-md text-[10px] text-muted hover:text-white transition-colors cursor-pointer"
              >
                Clear Selection
              </button>
            )}
          </div>

          <div className="flex-1 flex items-center justify-center min-h-0 relative bg-black/40 border border-white/5 rounded-xl">
            <svg 
              viewBox="0 0 500 400" 
              className="w-full h-full max-h-[350px] mx-auto select-none"
            >
              <defs>
                <filter id="glow-core" x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur stdDeviation="6" result="blur" />
                  <feComposite in="SourceGraphic" in2="blur" operator="over" />
                </filter>
                <pattern id="cyber-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(16, 185, 129, 0.04)" strokeWidth="0.75"/>
                  <circle cx="0" cy="0" r="1.2" fill="rgba(16, 185, 129, 0.15)" />
                </pattern>
              </defs>

              {/* Cyber net background pattern */}
              <rect width="100%" height="100%" fill="url(#cyber-grid)" rx="12" />

              {/* Radar Coordinate Grid rings (radial partitions) */}
              <circle cx="250" cy="200" r="95" fill="none" stroke="rgba(16, 185, 129, 0.07)" strokeWidth="1" strokeDasharray="3,5" />
              <circle cx="250" cy="200" r="170" fill="none" stroke="rgba(16, 185, 129, 0.05)" strokeWidth="1" strokeDasharray="5,8" />

              {/* Radial scanning sweep wave */}
              <circle cx="250" cy="200" r="0" fill="none" stroke="rgba(16, 185, 129, 0.16)" strokeWidth="1.5">
                <animate attributeName="r" values="0; 200" dur="4.5s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.9; 0" dur="4.5s" repeatCount="indefinite" />
              </circle>

              {/* Crosshair coordinate axes */}
              <line x1="50" y1="200" x2="450" y2="200" stroke="rgba(16, 185, 129, 0.04)" strokeWidth="1" strokeDasharray="8,8" />
              <line x1="250" y1="50" x2="250" y2="350" stroke="rgba(16, 185, 129, 0.04)" strokeWidth="1" strokeDasharray="8,8" />

              {/* Connections/Links */}
              {graphNodes.links.map((link, idx) => {
                const isHubLink = link.from.startsWith('hub_');
                const isHovered = hoveredNode && (hoveredNode.id === link.from || hoveredNode.id === link.to);
                return (
                  <g key={`link-${idx}`}>
                    <path
                      d={link.path}
                      fill="none"
                      stroke={link.color}
                      strokeWidth={isHubLink ? '2' : '1.5'}
                      strokeDasharray={isHubLink ? 'none' : '4,4'}
                      opacity={hoveredNode ? (isHovered ? 0.9 : 0.15) : (isHubLink ? 0.65 : 0.35)}
                      className="transition-all duration-300"
                    />
                    {/* Pulsing particle flow along the line */}
                    <circle r={isHubLink ? "3" : "2.2"} fill={link.color} opacity={hoveredNode ? 0.2 : 0.85}>
                      <animateMotion 
                        dur={isHubLink ? '2s' : '2.8s'} 
                        repeatCount="indefinite" 
                        path={link.path} 
                      />
                    </circle>
                  </g>
                );
              })}

              {/* Nodes */}
              {graphNodes.nodes.map((node) => {
                const isHovered = hoveredNode && hoveredNode.id === node.id;
                const isSelected = selectedNode && selectedNode.id === node.id;
                
                return (
                  <g
                    key={node.id}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredNode(node)}
                    onMouseLeave={() => setHoveredNode(null)}
                    onClick={() => {
                      if (node.type === 'incident') {
                        setSelectedNode(node);
                      }
                    }}
                  >
                    {/* Outer glowing halo ring */}
                    {(node.type === 'core' || node.type === 'hub' || isHovered || isSelected) && (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={node.radius + (isHovered || isSelected ? 8 : 5)}
                        fill="none"
                        stroke={node.color}
                        strokeWidth={isSelected ? '2.5' : '1.5'}
                        opacity={isHovered || isSelected ? 0.75 : 0.25}
                        className="transition-all duration-300"
                        style={{ filter: `url(#glow-core)` }}
                      />
                    )}

                    {/* Node base body */}
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={node.radius}
                      fill="#060606"
                      stroke={node.color}
                      strokeWidth={isSelected ? 3.5 : 2}
                      className="transition-all duration-300"
                    />

                    {/* Core icon symbol overlay */}
                    {node.type === 'core' && (
                      <circle cx={node.x} cy={node.y} r="6" fill="#10B981" className="animate-pulse" />
                    )}

                    {/* City / Hub Title label */}
                    {(node.type !== 'incident' || isHovered || isSelected) && (
                      <text
                        x={node.x}
                        y={node.y - node.radius - 7}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="9"
                        fontWeight="bold"
                        className="font-mono tracking-wider fill-white pointer-events-none select-none"
                        style={{ textShadow: '0 2px 4px rgba(0,0,0,0.95)' }}
                      >
                        {node.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            {/* Glassmorphic detailed floating tooltip panel */}
            <AnimatePresence>
              {selectedNode && selectedNode.type === 'incident' && (
                <motion.div
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 15 }}
                  className="absolute bottom-3 left-3 right-3 bg-black/90 backdrop-blur-md border border-white/10 p-3.5 rounded-xl shadow-2xl flex flex-col gap-2 z-10"
                >
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-white font-bold">{selectedNode.data.city}</span>
                      {getChannelBadge(selectedNode.data.source)}
                    </div>
                    <button
                      onClick={() => setSelectedNode(null)}
                      className="text-muted hover:text-white transition-colors cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  </div>
                  <p className="text-[11.5px] text-muted italic font-sans leading-relaxed">
                    "{selectedNode.data.snippet}"
                  </p>
                  <div className="flex justify-between items-center mt-1 border-t border-white/5 pt-2">
                    <span className="text-[10px] text-muted font-mono">{new Date(selectedNode.data.reported_at).toLocaleString('en-IN')}</span>
                    <span className="text-[12px] font-bold font-mono text-accent-light">₹{Number(selectedNode.data.amount_lost_inr || 0).toLocaleString('en-IN')}</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Footnote information panel */}
          <div className="flex gap-4 items-center justify-between text-[10px] font-mono shrink-0 mt-3 pt-3 border-t border-white/5">
            <span className="text-muted font-bold uppercase tracking-wider">Active Regional Languages:</span>
            <div className="flex gap-2">
              <span className="px-2 py-0.5 border border-[#10B981]/30 bg-[#10B981]/5 text-accent-light rounded">Hindi (hi-IN)</span>
              <span className="px-2 py-0.5 border border-[#10B981]/30 bg-[#10B981]/5 text-accent-light rounded">Kannada (kn-IN)</span>
              <span className="px-2 py-0.5 border border-white/5 text-muted/40 rounded">Tamil (Roadmap)</span>
            </div>
          </div>
        </div>

      </div>

    </div>
  );
}
