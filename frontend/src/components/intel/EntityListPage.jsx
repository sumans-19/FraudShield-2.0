import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users, Building2, Crown, Fingerprint, Phone,
  IndianRupee, ArrowLeft, Search, MapPin, Activity,
  ArrowRight, ChevronRight, TrendingUp, Hash, Calendar,
  Hash as HashIcon, Smartphone,
} from 'lucide-react';

import { API_BASE } from '../../api.js';

// Monochrome GREEN palette — each entity type uses a different green
// intensity so they're visually distinct without breaking the theme.
export const TYPE_META = {
  victim:          { label: 'Victim',          plural: 'Victims',        Icon: Users,       accent: '#6EE7B7' },
  mule_account:    { label: 'Mule Account',    plural: 'Mule Accounts',  Icon: Building2,   accent: '#10B981' },
  kingpin_account: { label: 'Kingpin',         plural: 'Kingpins',       Icon: Crown,       accent: '#047857' },
  device:          { label: 'Shared Device',   plural: 'Shared Devices',  Icon: Fingerprint, accent: '#A7F3D0' },
  scammer_number:  { label: 'Scammer',         plural: 'Scammers',       Icon: Phone,       accent: '#34D399' },
};

function StatTile({ icon: Icon, label, value, accent }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-black border border-white/10">
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
        style={{ backgroundColor: '#FFFFFF' }}
      >
        <Icon size={18} style={{ color: '#000000' }} strokeWidth={2.2} />
      </div>
      <div className="leading-tight">
        <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold">{label}</p>
        <p className="text-[18px] font-bold font-mono text-white">{value}</p>
      </div>
    </div>
  );
}

function StatusPill() {
  return (
    <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border text-[10px] font-bold uppercase tracking-[0.18em] border-accent/40 bg-accent/10 text-accent-light">
      <span className="w-1.5 h-1.5 rounded-full bg-accent-light animate-pulse" />
      Live Intel
    </span>
  );
}

// ---------------------------------------------------------------------------
// Per-type attribute renderer — picks the most informative fields
// ---------------------------------------------------------------------------
function EntityAttributes({ node, type }) {
  const items = [];
  if (type === 'victim') {
    if (node.name)         items.push({ Icon: Users,      label: 'Name',     value: node.name });
    if (node.city)         items.push({ Icon: MapPin,     label: 'City',     value: node.city });
    if (node.amount_lost != null)
                            items.push({ Icon: IndianRupee, label: 'Lost',    value: `₹${Number(node.amount_lost).toLocaleString('en-IN')}` });
    if (node.reports_filed != null)
                            items.push({ Icon: Hash,      label: 'Reports',  value: `${node.reports_filed} victim report(s)` });
    if (node.first_seen)   items.push({ Icon: Calendar,   label: 'First seen', value: node.first_seen });
  } else if (type === 'mule_account') {
    if (node.bank)         items.push({ Icon: Building2,  label: 'Bank',     value: node.bank });
    if (node.ifsc)         items.push({ Icon: Hash,       label: 'IFSC',     value: node.ifsc, mono: true });
    if (node.opened_on)    items.push({ Icon: Calendar,   label: 'Opened',   value: node.opened_on });
  } else if (type === 'kingpin_account') {
    if (node.bank)         items.push({ Icon: Building2,  label: 'Bank',     value: node.bank });
    if (node.ifsc)         items.push({ Icon: Hash,       label: 'IFSC',     value: node.ifsc, mono: true });
    if (node.opened_on)    items.push({ Icon: Calendar,   label: 'Opened',   value: node.opened_on });
  } else if (type === 'device') {
    if (node.fingerprint)  items.push({ Icon: Hash,       label: 'Fingerprint', value: node.fingerprint, mono: true });
    if (node.os)           items.push({ Icon: Smartphone, label: 'OS',          value: node.os });
  } else if (type === 'scammer_number') {
    if (node.label)        items.push({ Icon: Phone,      label: 'Number',   value: node.label, mono: true });
  }
  return (
    <div className="space-y-1.5">
      {items.map(({ Icon, label, value, mono }, i) => (
        <div key={i} className="flex items-center gap-2 text-[11px]">
          <Icon size={11} className="text-muted shrink-0" />
          <span className="text-muted uppercase tracking-wider text-[10px] font-bold w-20 shrink-0">{label}</span>
          <span className={`text-primary font-semibold ${mono ? 'font-mono' : ''} truncate`}>{value}</span>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main reusable list page
// ---------------------------------------------------------------------------
export default function EntityListPage({ type, onBack, onSelect, onOpenGraph }) {
  const meta = TYPE_META[type];
  const [nodes, setNodes] = useState([]);
  const [clusters, setClusters] = useState([]);
  const [central, setCentral] = useState([]);
  const [links, setLinks] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const [net, cls, cen] = await Promise.all([
          axios.get(`${API_BASE}/fraud-network`),
          axios.get(`${API_BASE}/fraud-clusters`),
          axios.get(`${API_BASE}/central-nodes`),
        ]);
        setLinks(net.data.edges);
        setClusters(cls.data.clusters);
        setCentral(cen.data.central_nodes);
        setNodes(net.data.nodes.filter((n) => n.type === type));
      } catch (err) {
        console.error('Failed to load entity list', err);
      } finally {
        setLoading(false);
      }
    };
    fetchAll();
  }, [type]);

  // Per-entity connection counts
  const connectionCounts = useMemo(() => {
    const m = new Map();
    for (const e of links) {
      const s = typeof e.source === 'object' ? e.source.id : e.source;
      const t = typeof e.target === 'object' ? e.target.id : e.target;
      m.set(s, (m.get(s) || 0) + 1);
      m.set(t, (m.get(t) || 0) + 1);
    }
    return m;
  }, [links]);

  // Per-entity centrality score (for kingpin badge on graph view)
  const centralityMap = useMemo(() => {
    const m = new Map();
    for (const c of central) m.set(c.id, c.centrality_score);
    return m;
  }, [central]);

  // Stats
  const stats = useMemo(() => {
    if (type === 'victim') {
      const total = nodes.reduce((a, n) => a + (n.amount_lost || 0), 0);
      return [
        { label: 'Total Victims', value: nodes.length, accent: meta.accent },
        { label: 'Total Lost',    value: `₹${total.toLocaleString('en-IN')}`, accent: '#10B981' },
        { label: 'Avg Lost',      value: nodes.length ? `₹${Math.round(total / nodes.length).toLocaleString('en-IN')}` : '—', accent: '#6EE7B7' },
        { label: 'Cities',        value: new Set(nodes.map((n) => n.city).filter(Boolean)).size, accent: '#A7F3D0' },
      ];
    }
    if (type === 'mule_account') {
      return [
        { label: 'Mule Accounts', value: nodes.length, accent: meta.accent },
        { label: 'Banks',         value: new Set(nodes.map((n) => n.bank).filter(Boolean)).size, accent: '#6EE7B7' },
        { label: 'Forwards To',   value: 'Kingpin', accent: '#A7F3D0' },
        { label: 'Avg Links',     value: nodes.length ? (links.filter((e) => e.relationship_type === 'transferred_to').length / nodes.length).toFixed(1) : '—', accent: '#10B981' },
      ];
    }
    if (type === 'kingpin_account') {
      return [
        { label: 'Kingpins',      value: nodes.length, accent: meta.accent },
        { label: 'Receives From', value: links.filter((e) => e.relationship_type === 'forwarded_to').length, accent: '#A7F3D0' },
        { label: 'Bank',          value: nodes[0]?.bank || '—', accent: '#6EE7B7' },
        { label: 'Status',        value: 'Active', accent: '#10B981' },
      ];
    }
    if (type === 'device') {
      return [
        { label: 'Devices',       value: nodes.length, accent: meta.accent },
        { label: 'Total Scammers Linked', value: links.filter((e) => e.relationship_type === 'same_device').length, accent: '#10B981' },
        { label: 'Avg Scammers/Device', value: nodes.length ? (links.filter((e) => e.relationship_type === 'same_device').length / nodes.length).toFixed(1) : '—', accent: '#6EE7B7' },
        { label: 'OS Variety',    value: new Set(nodes.map((n) => n.os).filter(Boolean)).size, accent: '#A7F3D0' },
      ];
    }
    if (type === 'scammer_number') {
      return [
        { label: 'Scammers',         value: nodes.length, accent: meta.accent },
        { label: 'Total Calls',      value: links.filter((e) => e.relationship_type === 'called').length, accent: '#6EE7B7' },
        { label: 'Avg Victims/Number', value: nodes.length ? (links.filter((e) => e.relationship_type === 'called').length / nodes.length).toFixed(1) : '—', accent: '#A7F3D0' },
        { label: 'Shared Devices',   value: links.filter((e) => e.relationship_type === 'same_device').length, accent: '#34D399' },
      ];
    }
    return [];
  }, [nodes, links, type, meta.accent]);

  // Filter by query
  const filtered = useMemo(() => {
    if (!query) return nodes;
    const q = query.toLowerCase();
    return nodes.filter((n) => JSON.stringify(n).toLowerCase().includes(q));
  }, [nodes, query]);

  const Icon = meta.Icon;

  if (loading) {
    return (
      <div className="w-full h-full flex items-center justify-center text-muted">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1.2, repeat: Infinity, ease: 'linear' }}
          className="w-10 h-10 border-[3px] border-accent-light border-r-transparent rounded-full mr-3"
        />
        Loading {meta.plural.toLowerCase()}…
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col text-primary min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="w-9 h-9 rounded-xl bg-card border border-white/10 text-muted hover:text-primary hover:border-accent/40 flex items-center justify-center transition-colors"
            title="Back to Network Overview"
          >
            <ArrowLeft size={16} />
          </button>
          <div className="leading-tight">
            <div className="flex items-center gap-3">
              <h1 className="text-[24px] font-bold text-white tracking-tight">{meta.plural}</h1>
              <StatusPill />
            </div>
            <p className="text-[12px] text-muted mt-0.5">
              {nodes.length} {meta.plural.toLowerCase()} detected in the active cluster · click any card for full investigation
            </p>
          </div>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        {stats.map((s, i) => (
          <StatTile key={i} icon={Icon} {...s} />
        ))}
      </div>

      {/* Search + count */}
      <div className="flex items-center gap-3 mb-3">
        <div className="flex-1 flex items-center gap-2.5 bg-card border border-white/5 rounded-xl px-4 py-2.5">
          <Search size={14} className="text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${meta.plural.toLowerCase()}…`}
            className="flex-1 bg-transparent text-[13px] text-primary placeholder:text-muted outline-none"
          />
        </div>
        <span className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold">
          Showing {filtered.length} / {nodes.length}
        </span>
      </div>

      {/* Grid of entity cards */}
      <div className="flex-1 min-h-0 overflow-y-auto pr-1">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 pb-2">
          <AnimatePresence>
            {filtered.map((n, idx) => {
              const isCentral = centralityMap.has(n.id);
              const linkCount = connectionCounts.get(n.id) || 0;
              return (
                <motion.button
                  key={n.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(idx * 0.02, 0.4) }}
                  onClick={() => onSelect?.(n.id)}
                  className="text-left p-4 rounded-2xl bg-black border border-white/10 hover:border-accent/40 transition-all group"
                  style={{ boxShadow: 'inset 0 0 24px rgba(255,255,255,0.02)' }}
                >
                  <div className="flex items-start gap-3 mb-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: `${meta.accent}1A`,
                        border: `1px solid ${meta.accent}55`,
                        boxShadow: `0 0 12px ${meta.accent}44`,
                      }}
                    >
                      <Icon size={18} style={{ color: meta.accent }} strokeWidth={2.2} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-bold text-primary leading-tight whitespace-pre-line break-all line-clamp-2">
                        {n.label}
                      </p>
                      <p className="text-[10px] text-muted font-mono mt-0.5">{n.id}</p>
                    </div>
                    {isCentral && (
                      <span className="text-[9px] font-bold uppercase tracking-widest text-black bg-white border border-white px-1.5 py-0.5 rounded">
                        Kingpin
                      </span>
                    )}
                  </div>
                  <EntityAttributes node={n} type={type} />
                  <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between text-[10px] text-muted uppercase tracking-wider font-bold">
                    <span className="flex items-center gap-1">
                      <Activity size={10} />
                      {linkCount} link{linkCount !== 1 ? 's' : ''}
                    </span>
                    <span className="text-white flex items-center gap-1 group-hover:gap-2 transition-all">
                      Investigate
                      <ArrowRight size={10} />
                    </span>
                  </div>
                </motion.button>
              );
            })}
          </AnimatePresence>
        </div>
        {filtered.length === 0 && (
          <div className="text-center text-muted text-[12px] italic py-8">
            No {meta.plural.toLowerCase()} match your search.
          </div>
        )}
      </div>
    </div>
  );
}
