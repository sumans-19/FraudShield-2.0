import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import axios from 'axios';
import { MapContainer, TileLayer, Circle, CircleMarker, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Map as MapIcon,
  AlertTriangle,
  ShieldAlert,
  Activity,
  TrendingUp,
  TrendingDown,
  Minus,
  Zap,
  Filter,
  PlayCircle,
  MapPin,
  X,
  Clock,
  IndianRupee,
  RefreshCw,
  Globe2,
  Crosshair,
  ChevronRight,
  Building2,
  BadgeAlert,
} from 'lucide-react';
import './GeospatialDashboard.css';

import { API_BASE } from '../../api.js';

// Fix the missing default-marker icon bug common in React + Leaflet
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl:       'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl:     'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const INDIA_CENTER = [20.5937, 78.9629];
const DEFAULT_ZOOM = 5;

// ---- Green-only palette: risk levels map to green intensity ----
const RISK_COLORS = {
  CRITICAL: '#34D399',  // brightest
  HIGH:     '#10B981',
  MEDIUM:   '#059669',
  LOW:      '#047857',  // dimmest
};
const RISK_OPACITY = { CRITICAL: 0.55, HIGH: 0.40, MEDIUM: 0.30, LOW: 0.22 };

// All incident-type colours are green tints
const TYPE_COLORS = {
  digital_arrest:       '#34D399',
  investment_scam:      '#10B981',
  counterfeit_currency: '#047857',
  phishing:             '#6EE7B7',
  impersonation_fraud:  '#059669',
};

const FILTERS = [
  { id: 'all',                label: 'All Incidents' },
  { id: 'digital_arrest',     label: 'Digital Arrest' },
  { id: 'investment_scam',    label: 'Investment Scams' },
  { id: 'counterfeit_currency', label: 'Counterfeit Currency' },
  { id: 'impersonation_fraud', label: 'Impersonation' },
  { id: 'phishing',           label: 'Phishing' },
];

// Unified green token — all UI accents read from here
const G = {
  50:  '#ECFDF5',
  100: '#D1FAE5',
  200: '#A7F3D0',
  300: '#6EE7B7',
  400: '#34D399',
  500: '#10B981',
  600: '#059669',
  700: '#047857',
  800: '#065F46',
  900: '#064E3B',
};

function fmtTimeAgo(iso) {
  if (!iso) return '';
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function StatusPill() {
  return (
    <span
      className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border text-[10px] font-bold uppercase tracking-[0.18em]"
      style={{ backgroundColor: 'rgba(16,185,129,0.10)', borderColor: 'rgba(16,185,129,0.40)', color: '#34D399' }}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
      Live
    </span>
  );
}

// Mini map auto-centering control
function FlyToCity({ cities }) {
  const map = useMap();
  useEffect(() => {
    if (!cities || cities.length === 0) return;
    const top = cities[0];
    map.flyTo([top.lat, top.lng], 6, { duration: 1.2 });
  }, [cities, map]);
  return null;
}

function makeLiveIcon() {
  return L.divIcon({
    className: 'fs-live-marker',
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    html: `
      <div class="fs-live-marker__ring"></div>
      <div class="fs-live-marker__ring fs-live-marker__ring--2"></div>
      <div class="fs-live-marker__core"></div>
    `,
  });
}

function makePointIcon(severity, incidentType) {
  const typeClass = `fs-point--${incidentType || 'digital_arrest'}`;
  const sevClass = `fs-point--${severity || 'MEDIUM'}`;
  return L.divIcon({
    className: '',
    iconSize: [12, 12],
    iconAnchor: [6, 6],
    html: `<div class="fs-point ${typeClass} ${sevClass}"></div>`,
  });
}

// ===========================================================================
// Main component
// ===========================================================================
export default function GeospatialDashboard() {
  const [cityStats, setCityStats] = useState(null);
  const [points, setPoints] = useState([]);
  const [liveIncidents, setLiveIncidents] = useState([]);
  const [dispatch, setDispatch] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);
  const [simulating, setSimulating] = useState(false);
  const lastSeenLiveCount = useRef(0);

  const liveIcon = useMemo(() => makeLiveIcon(), []);

  const loadAll = useCallback(async () => {
    try {
      const [c, p, d, l] = await Promise.all([
        axios.get(`${API_BASE}/geo/city-stats`),
        axios.get(`${API_BASE}/geo/incident-points`),
        axios.get(`${API_BASE}/geo/priority-dispatch`),
        axios.get(`${API_BASE}/geo/live-incidents`),
      ]);
      setCityStats({ ...c.data, cities: c.data.cities });
      setPoints(p.data.points);
      setDispatch(d.data.dispatch);
      setLiveIncidents(l.data.incidents);
      lastSeenLiveCount.current = l.data.count;
      setError(null);
    } catch (err) {
      console.error('Geo dashboard load failed', err);
      setError('Could not reach the geo endpoint. Is the backend running?');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  useEffect(() => {
    const id = setInterval(async () => {
      try {
        const [p, l] = await Promise.all([
          axios.get(`${API_BASE}/geo/incident-points`),
          axios.get(`${API_BASE}/geo/live-incidents`),
        ]);
        setPoints(p.data.points);
        const newCount = l.data.count;
        if (newCount > lastSeenLiveCount.current) {
          const newest = l.data.incidents[0];
          setToast({ id: newest.id, city: newest.city, amount: newest.amount_lost_lakh, incident_type: newest.incident_type });
          setTimeout(() => setToast(null), 4500);
        }
        lastSeenLiveCount.current = newCount;
        setLiveIncidents(l.data.incidents);
      } catch (err) { /* swallow */ }
    }, 10000);
    return () => clearInterval(id);
  }, []);

  const simulateReport = async () => {
    setSimulating(true);
    try { await axios.post(`${API_BASE}/geo/simulate-incident`); }
    catch (err) { /* ignore */ }
    finally { setTimeout(() => setSimulating(false), 1500); }
  };

  const visiblePoints = useMemo(() => {
    if (filter === 'all') return points;
    return points.filter((p) => p.incident_type === filter);
  }, [points, filter]);

  const visibleLive = useMemo(() => {
    if (filter === 'all') return liveIncidents;
    return liveIncidents.filter((p) => p.incident_type === filter);
  }, [liveIncidents, filter]);

  if (loading) {
    return (
      <div className="w-full h-full flex items-center justify-center text-muted">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1.2, repeat: Infinity, ease: 'linear' }}
          className="w-10 h-10 border-[3px] border-[#10B981] border-r-transparent rounded-full mr-3"
        />
        Loading national fraud intelligence…
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full h-full flex items-center justify-center text-[#6EE7B7] font-semibold">
        <AlertTriangle size={18} className="mr-2" />
        {error}
      </div>
    );
  }

  const summary = cityStats?.national_summary || {};
  const cities = cityStats?.cities || [];

  return (
    <div className="w-full h-full flex flex-col text-primary min-h-0">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div className="flex items-center gap-3">
          <div className="leading-tight">
            <div className="flex items-center gap-3">
              <h1 className="text-[24px] font-bold text-white tracking-tight">National Crime Intelligence</h1>
              <StatusPill />
            </div>
            <p className="text-[12px] text-muted mt-0.5">
              Real-time fraud pattern monitoring across India · polled every 10s
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={simulateReport}
            disabled={simulating}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-[12px] uppercase tracking-wider border transition-all duration-300 text-black"
            style={{
              background: '#FFFFFF',
              borderColor: '#FFFFFF',
              boxShadow: '0 0 22px rgba(16,185,129,0.40)',
            }}
            title="Drops a fake HIGH_RISK_SCAM into the live feed so judges can see the map tick without typing"
          >
            <PlayCircle size={15} strokeWidth={2.6} />
            {simulating ? 'Simulating…' : 'Simulate Citizen Report →'}
          </button>
          <button
            onClick={loadAll}
            className="flex items-center gap-2 px-3 py-2.5 rounded-xl font-semibold text-[12px] bg-black border border-white/15 text-muted hover:text-white hover:border-accent transition-colors"
          >
            <RefreshCw size={13} />
            Refresh
          </button>
        </div>
      </div>

      {/* Filter row */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <span className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold flex items-center gap-1.5 mr-2">
          <Filter size={12} />
          Filter
        </span>
        {FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold uppercase tracking-wider border transition-all ${
                active ? 'text-[#022C22] border-[#10B981]' : 'bg-[#07140C] text-muted border-white/5 hover:text-primary hover:border-[#10B981]/40'
              }`}
              style={active ? { backgroundColor: G[500], boxShadow: '0 0 12px rgba(16,185,129,0.45)' } : undefined}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Main split */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.85fr_1fr] gap-4 flex-1 min-h-0">
        {/* MAP */}
        <div
          className="relative rounded-[20px] overflow-hidden border border-[#10B981]/25"
          style={{ boxShadow: 'inset 0 0 60px rgba(16,185,129,0.06), 0 0 30px rgba(16,185,129,0.10)' }}
        >
          <MapContainer
            center={INDIA_CENTER}
            zoom={DEFAULT_ZOOM}
            minZoom={4}
            maxZoom={10}
            scrollWheelZoom
            className="fs-map-root"
            style={{ height: '100%', width: '100%' }}
          >
            <TileLayer
              url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · &copy; <a href="https://carto.com/attributions">CARTO</a>'
              subdomains={['a', 'b', 'c', 'd']}
              maxZoom={20}
            />
            <FlyToCity cities={cities} />

            {cities.map((c) => (
              <Circle
                key={`city-${c.city}`}
                center={[c.lat, c.lng]}
                radius={Math.min(40000, Math.max(3000, c.total_complaints * 15))}
                pathOptions={{
                  color: RISK_COLORS[c.risk_level] || G[600],
                  fillColor: RISK_COLORS[c.risk_level] || G[600],
                  fillOpacity: RISK_OPACITY[c.risk_level] || 0.3,
                  weight: 1.5,
                }}
              >
                <Popup className="fs-city-popup">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <h3 className="text-[14px] font-bold text-primary">{c.city}</h3>
                      <span
                        className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-widest"
                        style={{
                          backgroundColor: `${RISK_COLORS[c.risk_level]}22`,
                          color: RISK_COLORS[c.risk_level],
                          border: `1px solid ${RISK_COLORS[c.risk_level]}55`,
                        }}
                      >
                        {c.risk_level}
                      </span>
                    </div>
                    <div className="text-[12px] text-muted space-y-0.5 font-mono">
                      <p>Complaints · <span className="text-primary">{c.total_complaints.toLocaleString('en-IN')}</span></p>
                      <p>At risk · <span className="text-primary">₹{c.total_amount_lost_crore} Cr</span></p>
                      <p>Active rings · <span className="text-primary">{c.active_fraud_rings}</span></p>
                      <p>Digital arrest · <span className="text-primary">{c.digital_arrest_cases}</span></p>
                      <p>Investment · <span className="text-primary">{c.investment_scam_cases}</span></p>
                      <p className="flex items-center gap-1">
                        Trend ·{' '}
                        {c.month_trend === 'increasing' && <TrendingUp size={11} className="text-accent-light" />}
                        {c.month_trend === 'stable'     && <Minus       size={11} className="text-accent-light" />}
                        {c.month_trend === 'decreasing' && <TrendingDown size={11} className="text-accent-light" />}
                        <span className="text-primary">{c.month_trend}</span>
                      </p>
                    </div>
                    <div
                      className="mt-3 p-2.5 rounded-lg text-[11px] leading-relaxed"
                      style={{ backgroundColor: 'rgba(16,185,129,0.10)', border: '1px solid rgba(16,185,129,0.30)' }}
                    >
                      <p className="font-bold text-accent-light uppercase tracking-widest text-[9px] mb-1">Dispatch</p>
                      <p className="text-primary">{c.dispatch_recommendation}</p>
                    </div>
                  </div>
                </Popup>
              </Circle>
            ))}

            {visiblePoints.map((p) => (
              <Marker key={p.id} position={[p.lat, p.lng]} icon={makePointIcon(p.severity, p.incident_type)}>
                <Popup className="fs-city-popup">
                  <div className="text-[12px] font-mono">
                    <p className="text-primary font-bold mb-1">{p.city}</p>
                    <p className="text-muted">Type · <span className="text-primary">{p.incident_type}</span></p>
                    <p className="text-muted">Severity · <span className="text-primary">{p.severity}</span></p>
                    <p className="text-muted">Amount · <span className="text-primary">₹{p.amount_lost_lakh}L</span></p>
                    <p className="text-muted">Status · <span className="text-primary">{p.status}</span></p>
                    <p className="text-muted">{fmtTimeAgo(p.reported_at)}</p>
                  </div>
                </Popup>
              </Marker>
            ))}

            {visibleLive.map((p) => (
              <Marker key={p.id} position={[p.lat, p.lng]} icon={liveIcon} zIndexOffset={1000}>
                <Popup className="fs-city-popup">
                  <div className="text-[12px] font-mono">
                    <p className="text-accent-light font-bold mb-1 uppercase tracking-widest text-[10px]">Live citizen report</p>
                    <p className="text-primary font-bold mb-1">{p.city}</p>
                    <p className="text-muted">Type · <span className="text-primary">{p.incident_type}</span></p>
                    <p className="text-muted">Amount at risk · <span className="text-primary">₹{p.amount_lost_lakh}L</span></p>
                    {p.snippet && <p className="text-muted mt-1 italic whitespace-pre-line">"{p.snippet.slice(0, 110)}…"</p>}
                    <p className="text-muted mt-1">{fmtTimeAgo(p.reported_at)}</p>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>

          {/* Toast (top-right) for new live reports */}
          <AnimatePresence>
            {toast && (
              <motion.div
                key={toast.id}
                initial={{ opacity: 0, x: 60 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 60 }}
                transition={{ duration: 0.25 }}
                className="absolute top-4 right-4 z-[1000] max-w-[320px] p-3.5 rounded-2xl border fs-toast"
                style={{
                  backgroundColor: 'rgba(16,185,129,0.10)',
                  borderColor: 'rgba(16,185,129,0.55)',
                  boxShadow: '0 0 22px rgba(16,185,129,0.40)',
                }}
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                    style={{ backgroundColor: 'rgba(16,185,129,0.20)', border: '1px solid rgba(16,185,129,0.55)' }}
                  >
                    <Zap size={16} className="text-accent-light" />
                  </div>
                  <div>
                    <p className="text-[10px] text-accent-light uppercase tracking-widest font-bold">
                      New live report received
                    </p>
                    <p className="text-[13px] text-primary font-semibold leading-snug">
                      {toast.incident_type?.replace('_', ' ')} scam in <b>{toast.city}</b>
                    </p>
                    <p className="text-[12px] text-muted font-mono">₹{toast.amount}L at risk</p>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* SIDE PANEL */}
        <div className="flex flex-col gap-4 min-h-0 overflow-y-auto pr-1">
          {/* National summary cards (2x2) — all accents in green */}
          <div className="grid grid-cols-2 gap-3">
            <SummaryCard icon={AlertTriangle} label="Total Complaints" value={summary.total_national_complaints?.toLocaleString('en-IN') || '0'} />
            <SummaryCard icon={IndianRupee}   label="Amount at Risk"   value={`₹${summary.total_national_amount_crore || 0} Cr`} />
            <SummaryCard icon={ShieldAlert}   label="Cities · CRITICAL" value={`${summary.cities_at_critical_risk || 0} / ${summary.cities_monitored || 0}`} />
            <SummaryCard icon={Zap}           label="Live Reports"     value={liveIncidents.length} />
          </div>

          {/* Priority dispatch */}
          <div
            className="rounded-2xl p-4 border border-[#10B981]/20 bg-card"
            style={{ boxShadow: 'inset 0 0 30px rgba(16,185,129,0.04)' }}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Crosshair size={14} className="text-accent-light" />
                <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold">Priority Dispatch</p>
              </div>
              <span className="text-[10px] text-muted font-mono">Top 5</span>
            </div>
            <div className="space-y-2">
              {dispatch.map((c) => (
                <DispatchRow key={c.city} city={c} />
              ))}
            </div>
          </div>

          {/* Live feed ticker */}
          <div
            className="rounded-2xl p-4 border border-[#10B981]/20 bg-card flex-1 min-h-0 flex flex-col"
            style={{ boxShadow: 'inset 0 0 30px rgba(16,185,129,0.04)' }}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Activity size={14} className="text-accent-light" />
                <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold">Live Citizen Feed</p>
              </div>
              <span className="text-[10px] text-muted font-mono">{liveIncidents.length} reports</span>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {liveIncidents.length === 0 ? (
                <div className="flex items-center gap-2 text-[12px] text-muted italic">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent-light opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-accent-light"></span>
                  </span>
                  Monitoring for live reports…
                </div>
              ) : (
                liveIncidents.slice(0, 12).map((inc) => (
                  <div
                    key={inc.id}
                    className="p-2.5 rounded-xl bg-[#050B07] border border-[#10B981]/25"
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className="relative flex h-2 w-2 shrink-0">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent-light opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-accent-light"></span>
                      </span>
                      <p className="text-[12px] text-primary font-bold">{inc.city}</p>
                      <span
                        className="text-[9px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded ml-auto"
                        style={{ backgroundColor: 'rgba(16,185,129,0.20)', color: '#34D399', border: '1px solid rgba(16,185,129,0.45)' }}
                      >
                        {inc.severity}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted">
                      {inc.incident_type?.replace('_', ' ')} ·{' '}
                      <span className="text-primary font-mono">₹{inc.amount_lost_lakh}L</span>
                    </p>
                    <p className="text-[10px] text-muted flex items-center gap-1 mt-0.5">
                      <Clock size={10} />
                      {fmtTimeAgo(inc.reported_at)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ===========================================================================
function SummaryCard({ icon: Icon, label, value }) {
  return (
    <div
      className="p-4 rounded-2xl bg-black border border-white/10"
    >
      <div className="flex items-center gap-2 mb-2">
        <Icon size={14} style={{ color: '#34D399' }} strokeWidth={2.4} />
        <p className="text-[9px] uppercase tracking-[0.18em] text-muted font-bold">{label}</p>
      </div>
      <p className="text-[22px] font-bold font-mono leading-none text-white">
        {value}
      </p>
    </div>
  );
}

function DispatchRow({ city }) {
  return (
    <div
      className="p-3 rounded-xl bg-black border border-white/10 hover:border-accent/40 transition-colors"
    >
      <div className="flex items-center gap-2 mb-1.5">
        <span
          className="w-6 h-6 rounded-md flex items-center justify-center text-[11px] font-bold font-mono bg-white text-black"
        >
          {city.priority_rank}
        </span>
        <p className="text-[13px] font-bold text-white">{city.city}</p>
        <span
          className="text-[9px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded ml-auto border bg-accent/10 border-accent/40 text-accent-light"
        >
          {city.risk_level}
        </span>
      </div>
      <p className="text-[11px] text-muted leading-snug">{city.dispatch_recommendation}</p>
      <button
        className="mt-2 w-full py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-widest border border-accent/40 text-accent-light hover:bg-accent/10 transition-colors"
        title="Integration with Police Command System"
      >
        Deploy Resources
      </button>
    </div>
  );
}
