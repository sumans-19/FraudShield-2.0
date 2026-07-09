import React, { useEffect, useState, useMemo } from 'react';
import axios from 'axios';
import { motion } from 'framer-motion';
import {
  ArrowLeft, Users, Building2, Crown, Fingerprint, Phone,
  IndianRupee, MapPin, Activity, Calendar, Hash, ChevronRight,
  AlertTriangle, ShieldAlert, Network, TrendingUp, ArrowRight,
  Smartphone, Hash as HashIcon, FileText, Link as LinkIcon,
} from 'lucide-react';
import { TYPE_META } from './EntityListPage';

import { API_BASE } from '../../api.js';

function StatBlock({ label, value, accent }) {
  return (
    <div
      className="p-3.5 rounded-xl border"
      style={{ backgroundColor: `${accent}0A`, borderColor: `${accent}40` }}
    >
      <p className="text-[10px] uppercase tracking-[0.18em] text-muted font-bold">{label}</p>
      <p className="text-[16px] font-bold font-mono text-primary mt-1" style={{ color: accent }}>
        {value}
      </p>
    </div>
  );
}

function ConnectionRow({ conn, direction }) {
  const t = conn.target || conn.source;
  const tId = t?.id || t;
  const meta = TYPE_META[conn.target_data?.type || conn.source_data?.type];
  const Icon = meta?.Icon || Network;
  const color = meta?.color || '#8D96B4';
  const data = conn.target_data || conn.source_data;
  return (
    <div
      className="p-3 rounded-xl border border-white/5 bg-[#0d130d] hover:border-accent/30 transition-colors"
    >
      <div className="flex items-center gap-2 mb-1.5">
        <span
          className="w-7 h-7 rounded-md flex items-center justify-center shrink-0"
          style={{ backgroundColor: `${color}22`, border: `1px solid ${color}55` }}
        >
          <Icon size={13} style={{ color }} strokeWidth={2.4} />
        </span>
        <span className="text-[10px] font-mono text-accent-light uppercase tracking-[0.18em] font-bold">
          {conn.relationship_type?.replace('_', ' ')}
        </span>
        <ChevronRight size={11} className="text-muted" />
        <span className="text-[10px] text-muted uppercase tracking-wider font-bold">{direction}</span>
      </div>
      <p className="text-[12px] font-mono text-primary whitespace-pre-line break-all">
        {data?.label || tId}
      </p>
      <p className="text-[10px] text-muted font-mono mt-0.5">ID · {tId}</p>
      {conn.amount != null && (
        <p className="text-[12px] font-mono text-accent-light mt-1.5">
          ₹{Number(conn.amount).toLocaleString('en-IN')}
        </p>
      )}
    </div>
  );
}

function AttributeRow({ icon: Icon, label, value, mono = false }) {
  return (
    <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#0d130d] border border-white/5">
      <Icon size={14} className="text-accent-light mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold mb-0.5">{label}</p>
        <p className={`text-[13px] ${mono ? 'font-mono' : 'font-semibold'} text-primary break-all`}>{value}</p>
      </div>
    </div>
  );
}

export default function EntityDetailPage({ nodeId, onBack, onSelectEntity }) {
  const [node, setNode] = useState(null);
  const [details, setDetails] = useState(null);
  const [centrality, setCentrality] = useState(null);
  const [allNodes, setAllNodes] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const [det, cen, net] = await Promise.all([
          axios.get(`${API_BASE}/node/${nodeId}`),
          axios.get(`${API_BASE}/central-nodes`),
          axios.get(`${API_BASE}/fraud-network`),
        ]);
        setNode(det.data.node);
        setDetails(det.data.connections);
        setCentrality(cen.data.central_nodes.find((c) => c.id === nodeId));
        setAllNodes(net.data.nodes);
      } catch (err) {
        console.error('Failed to load entity detail', err);
      } finally {
        setLoading(false);
      }
    };
    fetchAll();
  }, [nodeId]);

  const meta = node ? TYPE_META[node.type] : null;
  const Icon = meta?.Icon;
  const incoming = details?.incoming || [];
  const outgoing = details?.outgoing || [];

  // Quick stats for the entity — all green shades only
  const riskTier = useMemo(() => {
    if (node?.type === 'kingpin_account') return { label: 'CRITICAL', color: '#A7F3D0' };
    if (node?.type === 'mule_account')    return { label: 'HIGH',     color: '#6EE7B7' };
    if (node?.type === 'scammer_number')  return { label: 'HIGH',     color: '#34D399' };
    if (node?.type === 'device')          return { label: 'MEDIUM',   color: '#10B981' };
    if (node?.type === 'victim')          return { label: 'LOW',      color: '#047857' };
    return { label: 'UNKNOWN', color: '#6EE7B7' };
  }, [node]);

  if (loading) {
    return (
      <div className="w-full h-full flex items-center justify-center text-muted">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1.2, repeat: Infinity, ease: 'linear' }}
          className="w-10 h-10 border-[3px] border-accent-light border-r-transparent rounded-full mr-3"
        />
        Loading entity file…
      </div>
    );
  }

  if (!node || !meta) {
    return (
      <div className="w-full h-full flex items-center justify-center text-accent-light">
        <AlertTriangle size={18} className="mr-2" />
        Entity not found.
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
            title="Back to list"
          >
            <ArrowLeft size={16} />
          </button>
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center border"
            style={{
              backgroundColor: `${meta.accent}1A`,
              borderColor: `${meta.accent}55`,
              boxShadow: `0 0 16px ${meta.accent}55`,
            }}
          >
            <Icon size={22} style={{ color: meta.accent }} strokeWidth={2.4} />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-3">
              <h1 className="text-[22px] font-bold text-white tracking-tight whitespace-pre-line">{node.label}</h1>
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-[0.18em] border"
                style={{
                  backgroundColor: `${riskTier.color}1A`,
                  borderColor: `${riskTier.color}55`,
                  color: riskTier.color,
                }}
              >
                <ShieldAlert size={10} />
                {riskTier.label}
              </span>
            </div>
            <p className="text-[11px] text-muted font-mono mt-0.5">ID · {node.id} · TYPE · {meta.label}</p>
          </div>
        </div>
      </div>

      {/* Two-column body: main + side */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-4 flex-1 min-h-0 overflow-y-auto pr-1">
        {/* Main column */}
        <div className="space-y-4">
          {/* Identity & attributes */}
          <section
            className="p-5 rounded-2xl border border-white/5 bg-card"
            style={{ boxShadow: 'inset 0 0 24px rgba(255,255,255,0.02)' }}
          >
            <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold mb-3">
              Identity & Attributes
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {node.name && <AttributeRow icon={Users}        label="Name"          value={node.name} />}
              {node.city && <AttributeRow icon={MapPin}       label="Location"      value={node.city} />}
              {node.amount_lost != null && (
                <div className="p-3 rounded-xl border border-[#10B981]/40 bg-[#10B981]/5" style={{ boxShadow: 'inset 3px 0 0 #10B981' }}>
                  <p className="text-[10px] text-accent-light uppercase tracking-[0.18em] font-bold mb-0.5">Amount Lost</p>
                  <p className="text-[16px] font-bold font-mono text-accent-light">₹{Number(node.amount_lost).toLocaleString('en-IN')}</p>
                </div>
              )}
              {node.bank && <AttributeRow icon={Building2}  label="Bank"  value={node.bank} />}
              {node.ifsc && <AttributeRow icon={Hash}       label="IFSC"  value={node.ifsc} mono />}
              {node.fingerprint && <AttributeRow icon={Fingerprint} label="Device FP" value={node.fingerprint} mono />}
              {node.os && <AttributeRow icon={Smartphone}  label="Device OS" value={node.os} />}
              {node.first_seen && <AttributeRow icon={Calendar}  label="First seen" value={node.first_seen} />}
              {node.opened_on && <AttributeRow icon={Calendar}  label="Opened on" value={node.opened_on} />}
              {node.reports_filed != null && <AttributeRow icon={FileText}  label="Reports"   value={`${node.reports_filed} victim report(s)`} />}
              {node.amount_lost == null && !node.bank && !node.fingerprint && (
                <div className="col-span-2 text-[12px] text-muted italic">No additional attributes.</div>
              )}
            </div>
          </section>

          {/* Connections */}
          <section
            className="p-5 rounded-2xl border border-white/5 bg-card"
            style={{ boxShadow: 'inset 0 0 24px rgba(255,255,255,0.02)' }}
          >
            <div className="flex items-center justify-between mb-3">
              <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold flex items-center gap-1.5">
                <Network size={11} className="text-accent-light" />
                Network Links · {incoming.length + outgoing.length}
              </p>
            </div>

            {incoming.length > 0 && (
              <div className="mb-4">
                <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold mb-2">
                  Incoming · {incoming.length}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {incoming.map((c, i) => (
                    <button
                      key={i}
                      onClick={() => onSelectEntity?.(c.source)}
                      className="text-left"
                    >
                      <ConnectionRow conn={c} direction="from" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {outgoing.length > 0 && (
              <div>
                <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold mb-2">
                  Outgoing · {outgoing.length}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {outgoing.map((c, i) => (
                    <button
                      key={i}
                      onClick={() => onSelectEntity?.(c.target)}
                      className="text-left"
                    >
                      <ConnectionRow conn={c} direction="to" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {incoming.length === 0 && outgoing.length === 0 && (
              <p className="text-[12px] text-muted italic">No connections in the active cluster.</p>
            )}
          </section>
        </div>

        {/* Side column */}
        <div className="space-y-4">
          {/* Risk profile */}
          <section
            className="p-5 rounded-2xl border border-white/5 bg-card"
            style={{ boxShadow: 'inset 0 0 24px rgba(255,255,255,0.02)' }}
          >
            <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold mb-3">
              Risk Profile
            </p>
            <div className="space-y-2.5">
              <StatBlock label="Entity Type"     value={meta.label}                  accent={meta.accent} />
              <StatBlock label="Risk Tier"       value={riskTier.label}              accent={riskTier.color} />
              <StatBlock label="Total Links"     value={incoming.length + outgoing.length} accent="#10B981" />
              <StatBlock label="Inbound"         value={`${incoming.length} source(s)`}     accent="#6EE7B7" />
              <StatBlock label="Outbound"        value={`${outgoing.length} target(s)`}     accent="#A7F3D0" />
              {centrality && (
                <StatBlock label="Centrality"   value={centrality.centrality_score}        accent="#34D399" />
              )}
            </div>
          </section>

          {/* Case file summary */}
          <section
            className="p-5 rounded-2xl border border-accent/20 bg-card"
            style={{ boxShadow: 'inset 0 0 24px rgba(16,185,129,0.04)' }}
          >
            <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold mb-3 flex items-center gap-1.5">
              <FileText size={11} className="text-accent-light" />
              Case File · Auto-generated
            </p>
            <p className="text-[12px] text-primary leading-relaxed">
              {node.type === 'kingpin_account' && `This account sits at the top of the money flow. It receives forwards from every mule in the network and is the primary destination for the operation's proceeds. Mark for seizure.`}
              {node.type === 'mule_account' && `Mule account that receives victim transfers and forwards them to the central kingpin. The account was opened recently, which is consistent with a freshly recruited money mule.`}
              {node.type === 'scammer_number' && `Outbound scammer line. Initiated voice calls to multiple victims in the network. The device fingerprint linked to this number is shared with other scammer numbers — a strong signal of one coordinated ring.`}
              {node.type === 'victim' && `Reported victim of a digital fraud attempt. The amount listed represents the loss recorded in the citizen report file. Recommend follow-up with 1930 and a freeze request on the receiving accounts.`}
              {node.type === 'device' && `Shared device fingerprint observed across multiple scammer numbers in this cluster. Strong indicator of a single coordinated operation using rotating SIM cards.`}
            </p>
            <div className="mt-3 pt-3 border-t border-white/5 flex items-center gap-1.5 text-[10px] text-muted uppercase tracking-wider font-bold">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent-light opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-accent-light"></span>
              </span>
              Live · 24×7 ingestion across India
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
