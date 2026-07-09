import React, { useState, useEffect, useRef, useCallback } from 'react';
import ForceGraph2D from 'react-force-graph-2d';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Network,
  ShieldAlert,
  X,
  Zap,
  Cpu,
  Users,
  IndianRupee,
  Plus,
  Minus,
  Maximize2,
  Target,
  Activity,
  Calendar,
  ChevronRight,
  Link as LinkIcon,
  FileText,
  Building2,
  Fingerprint,
  Smartphone,
  Phone,
  Crown,
  Eye,
  EyeOff,
  PhoneCall,
  ArrowRight,
  Hash,
} from 'lucide-react';

import { API_BASE } from '../../api.js';

// ---------------------------------------------------------------------------
// Type metadata — single source of truth for colors, labels, and side-panel
// icons (no icons are drawn in the graph canvas itself).
// ---------------------------------------------------------------------------
// Monochrome GREEN palette — each node type uses a different green intensity
// so the layered layout stays visually distinguishable without any other hue.
const TYPE_META = {
  scammer_number:  { label: 'Scammer',         color: '#34D399', glow: 'rgba(52,211,153,0.65)', Icon: Phone },
  victim:          { label: 'Victim',          color: '#6EE7B7', glow: 'rgba(110,231,183,0.55)', Icon: Users },
  mule_account:    { label: 'Mule Account',    color: '#10B981', glow: 'rgba(16,185,129,0.55)', Icon: Building2 },
  kingpin_account: { label: 'Kingpin',         color: '#047857', glow: 'rgba(52,211,153,0.85)', Icon: Crown },
  device:          { label: 'Shared Device',   color: '#A7F3D0', glow: 'rgba(167,243,208,0.55)', Icon: Fingerprint },
};

const EDGE_STYLE = {
  scammer_number:  { color: '#34D399', dashed: false, label: 'CALLED',      Icon: PhoneCall },
  victim:          { color: '#10B981', dashed: true,  label: 'TRANSFERRED', Icon: ArrowRight },
  mule_account:    { color: '#6EE7B7', dashed: true,  label: 'FORWARDED',   Icon: ArrowRight },
  device:          { color: '#A7F3D0', dashed: true,  label: 'SAME DEVICE', Icon: Hash },
};

const NODE_R = { scammer_number: 12, victim: 10, mule_account: 12, kingpin_account: 15, device: 10 };

function StatusPill({ children, tone = 'emerald' }) {
  const tones = {
    emerald: 'border-accent/40 bg-accent/10 text-accent-light',
    red:     'border-accent/40 bg-accent/10 text-accent-light',
  };
  return (
    <span
      className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full border text-[10px] font-bold uppercase tracking-[0.18em] ${tones[tone]}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
      {children}
    </span>
  );
}

function StatTile({ icon: Icon, label, value, accent }) {
  return (
    <div
      className="flex items-center gap-4 px-5 py-4 rounded-2xl bg-card border border-white/5 min-w-[200px]"
      style={{ boxShadow: 'inset 0 0 24px rgba(255,255,255,0.02)' }}
    >
      <div
        className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
        style={{
          backgroundColor: `${accent}15`,
          border: `1px solid ${accent}40`,
          boxShadow: `0 0 16px ${accent}25`,
        }}
      >
        <Icon size={20} style={{ color: accent }} strokeWidth={2.2} />
      </div>
      <div className="leading-tight">
        <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold">{label}</p>
        <p className="text-[22px] font-bold font-mono text-primary mt-1">{value}</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------
export default function FraudNetworkGraph() {
  const [graphData, setGraphData] = useState({ nodes: [], links: [] });
  const [clusters, setClusters] = useState([]);
  const [selectedNode, setSelectedNode] = useState(null);
  const [nodeDetails, setNodeDetails] = useState(null);
  const [highlightNodes, setHighlightNodes] = useState(new Set());
  const [highlightLinks, setHighlightLinks] = useState(new Set());
  const [kingpins, setKingpins] = useState([]);
  const [isKingpinsHighlighted, setIsKingpinsHighlighted] = useState(false);
  const [hoveredNode, setHoveredNode] = useState(null);
  const [containerSize, setContainerSize] = useState({ width: 800, height: 600 });
  const [legendOpen, setLegendOpen] = useState(true);
  const containerRef = useRef(null);
  const fgRef = useRef(null);

  // Resize observer
  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver((entries) => {
      for (let entry of entries) {
        setContainerSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  // Fetch network + clusters. Then FREEZE positions and fit-to-viewport.
  useEffect(() => {
    const fetchAll = async () => {
      try {
        const [net, cls] = await Promise.all([
          axios.get(`${API_BASE}/fraud-network`),
          axios.get(`${API_BASE}/fraud-clusters`),
        ]);
        const nodes = net.data.nodes.map((n) => ({ ...n }));
        const links = net.data.edges.map((e) => ({ ...e }));
        setGraphData({ nodes, links });
        setClusters(cls.data.clusters);

        // After the component paints, lock all forces off so the layered
        // coords stay exactly where we put them, and fit the graph to the
        // viewport by hand (zoomToFit alone produces a tiny centered graph).
        requestAnimationFrame(() => {
          if (!fgRef.current) return;
          fgRef.current.d3Force('center', null);
          fgRef.current.d3Force('charge', null);
          fgRef.current.d3Force('link', null);
          fgRef.current.d3Force('collide', null);
          fitToViewport();
        });
      } catch (err) {
        console.error('Failed to load fraud network data', err);
      }
    };
    fetchAll();
  }, []);

  // Whenever the container size changes, re-fit.
  useEffect(() => {
    fitToViewport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerSize.width, containerSize.height]);

  // Manual fit-to-viewport: compute the node bbox, then pick a zoom +
  // center that fills the available canvas with sensible padding.
  const fitToViewport = useCallback(() => {
    if (!fgRef.current || graphData.nodes.length === 0) return;
    const w = containerSize.width;
    const h = containerSize.height;
    if (!w || !h) return;

    // Compute node bbox
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const n of graphData.nodes) {
      if (n.x == null || n.y == null) continue;
      if (n.x < minX) minX = n.x;
      if (n.x > maxX) maxX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.y > maxY) maxY = n.y;
    }
    if (!isFinite(minX)) return;
    const bboxW = maxX - minX || 1;
    const bboxH = maxY - minY || 1;

    const padX = 80; // pixels of padding each side
    const padY = 60;
    const availW = Math.max(100, w - padX * 2);
    const availH = Math.max(100, h - padY * 2);
    const zoom = Math.min(availW / bboxW, availH / bboxH);

    // Cap so it never gets pixelated
    const cappedZoom = Math.min(zoom, 1.6);

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    fgRef.current.centerAt(cx, cy, 0);
    fgRef.current.zoom(cappedZoom, 0);
  }, [graphData, containerSize]);

  // Stats
  const totalVictims = graphData.nodes.filter((n) => n.type === 'victim').length;
  const totalAmountAtRisk = graphData.nodes
    .filter((n) => n.type === 'victim')
    .reduce((a, n) => a + (n.amount_lost || 0), 0);
  const highestRiskCluster = clusters.length > 0 ? clusters[0] : null;

  const getNodeColor = (node) => {
    if (
      highlightNodes.has(node.id) ||
      (isKingpinsHighlighted && kingpins.some((k) => k.id === node.id))
    ) {
      return '#34D399';
    }
    return TYPE_META[node.type]?.color || '#8D96B4';
  };

  const handleNodeClick = useCallback(
    async (node) => {
      if (fgRef.current) {
        fgRef.current.centerAt(node.x, node.y, 600);
        fgRef.current.zoom(Math.max(1.6, (fgRef.current.zoom() || 1) * 1.3), 800);
      }
      setSelectedNode(node);
      try {
        const res = await axios.get(`${API_BASE}/node/${node.id}`);
        setNodeDetails(res.data);
        const newHLN = new Set([node.id]);
        const newHLL = new Set();
        graphData.links.forEach((link) => {
          const sId = link.source?.id || link.source;
          const tId = link.target?.id || link.target;
          if (sId === node.id || tId === node.id) {
            newHLL.add(link);
            newHLN.add(sId);
            newHLN.add(tId);
          }
        });
        setHighlightNodes(newHLN);
        setHighlightLinks(newHLL);
        setIsKingpinsHighlighted(false);
      } catch (err) {
        console.error('Failed to fetch node details', err);
      }
    },
    [graphData]
  );

  const handleBackgroundClick = useCallback(() => {
    setSelectedNode(null);
    setNodeDetails(null);
    setHighlightNodes(new Set());
    setHighlightLinks(new Set());
    setHoveredNode(null);
  }, []);

  const handleNodeHover = useCallback((node) => setHoveredNode(node || null), []);

  const toggleKingpins = async () => {
    if (isKingpinsHighlighted) {
      setIsKingpinsHighlighted(false);
      setHighlightNodes(new Set());
      setKingpins([]);
      fitToViewport();
      return;
    }
    try {
      const res = await axios.get(`${API_BASE}/central-nodes`);
      const topNodes = res.data.central_nodes;
      setKingpins(topNodes);
      setHighlightNodes(new Set(topNodes.map((n) => n.id)));
      setHighlightLinks(new Set());
      setIsKingpinsHighlighted(true);
      setSelectedNode(null);
      setNodeDetails(null);
    } catch (err) {
      console.error('Failed to fetch kingpins', err);
    }
  };

  // ------------------------------------------------------------------
  // Node painter — CLEAN colored circle + label. No icons.
  // ------------------------------------------------------------------
  const paintNode = useCallback(
    (node, ctx, globalScale) => {
      const r = NODE_R[node.type] || 10;
      const isHighlighted =
        highlightNodes.has(node.id) ||
        (isKingpinsHighlighted && kingpins.some((k) => k.id === node.id));
      const isHovered = hoveredNode && hoveredNode.id === node.id;
      const isSelected = selectedNode && selectedNode.id === node.id;
      const color = getNodeColor(node);

      // Halo for highlighted / hovered / selected
      if (isHighlighted || isHovered || isSelected) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, r + 6, 0, Math.PI * 2);
        ctx.fillStyle = isHighlighted ? 'rgba(52,211,153,0.30)' : `${color}44`;
        ctx.fill();
      }

      // Solid fill
      ctx.beginPath();
      ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();

      // White border (thicker for kingpins + selected)
      ctx.lineWidth = (node.type === 'kingpin_account' || isSelected) ? 2 : 1.4;
      ctx.strokeStyle = isHighlighted ? '#FFFFFF' : 'rgba(255,255,255,0.7)';
      ctx.stroke();

      // Label — only the first line, small monospace, no pill background
      if (globalScale > 0.55) {
        const fontPx = Math.max(11 / globalScale, 7);
        ctx.font = `${fontPx}px "JetBrains Mono", "Fira Code", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const primary = String(node.label || '').split('\n')[0];
        const txt = primary.length > 24 ? primary.slice(0, 24) + '…' : primary;
        const w = ctx.measureText(txt).width;
        // Subtle dark backdrop strip
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(node.x - w / 2 - 4, node.y + r + 3, w + 8, fontPx + 4);
        ctx.fillStyle = isHighlighted ? '#34D399' : '#E2E8F0';
        ctx.fillText(txt, node.x, node.y + r + 5);
      }
    },
    [highlightNodes, isKingpinsHighlighted, kingpins, hoveredNode, selectedNode]
  );

  // ------------------------------------------------------------------
  // Link painter — typed color + dashed style + amount chip.
  // ------------------------------------------------------------------
  const linkPaint = useCallback(
    (link, ctx) => {
      const sId = link.source?.id || link.source;
      const tId = link.target?.id || link.target;
      const source = graphData.nodes.find((n) => n.id === sId);
      const target = graphData.nodes.find((n) => n.id === tId);
      if (!source || !target || source.x == null || target.x == null) return;

      const isHL = highlightLinks.has(link);
      const style = EDGE_STYLE[source.type] || { color: '#94A3B8', dashed: true };
      const color = isHL ? '#34D399' : style.color;

      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = isHL ? 2.2 : 1.4;
      ctx.setLineDash(style.dashed ? [6, 4] : []);

      // Trim line so it doesn't overlap the node body
      const dx = target.x - source.x;
      const dy = target.y - source.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const ux = dx / dist;
      const uy = dy / dist;
      const sr = NODE_R[source.type] || 12;
      const tr = NODE_R[target.type] || 12;
      const sx = source.x + ux * sr;
      const sy = source.y + uy * sr;
      const tx = target.x - ux * tr;
      const ty = target.y - uy * tr;

      ctx.beginPath();
      ctx.moveTo(sx, sy);
      // Slight perpendicular curve for visual separation of parallel edges
      const perpX = -uy * 10;
      const perpY =  ux * 10;
      const midX = (sx + tx) / 2 + perpX;
      const midY = (sy + ty) / 2 + perpY;
      ctx.quadraticCurveTo(midX, midY, tx, ty);
      ctx.stroke();

      // Arrowhead
      const angle = Math.atan2(ty - midY, tx - midX);
      const len = 6;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - len * Math.cos(angle - Math.PI / 6), ty - len * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(tx - len * Math.cos(angle + Math.PI / 6), ty - len * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();

      // Amount chip on transferred_to edges
      if (link.relationship_type === 'transferred_to' && link.amount) {
        const fontPx = 10;
        ctx.font = `bold ${fontPx}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const txt = `₹${Number(link.amount).toLocaleString('en-IN')}`;
        const w = ctx.measureText(txt).width + 10;
        const px = midX - w / 2;
        const py = midY - fontPx / 2 - 2;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        const rd = 6;
        ctx.moveTo(px + rd, py);
        ctx.arcTo(px + w, py, px + w, py + fontPx + 4, rd);
        ctx.arcTo(px + w, py + fontPx + 4, px, py + fontPx + 4, rd);
        ctx.arcTo(px, py + fontPx + 4, px, py, rd);
        ctx.arcTo(px, py, px + w, py, rd);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#16A34A';
        ctx.fillText(txt, midX, midY);
      }
      ctx.restore();
    },
    [highlightLinks, graphData]
  );

  // Zoom controls
  const zoomIn  = () => { fgRef.current?.zoom((fgRef.current?.zoom() || 1) * 1.4, 250); };
  const zoomOut = () => { fgRef.current?.zoom((fgRef.current?.zoom() || 1) / 1.4, 250); };
  const zoomCenter = () => fitToViewport();

  // Helpers for the side panel
  const labelOf = (ref) => {
    if (!ref) return '—';
    if (typeof ref === 'string') {
      const found = graphData.nodes.find((n) => n.id === ref);
      return found?.label || ref;
    }
    return ref.label || ref.id;
  };
  const typeOf = (ref) => {
    const id = typeof ref === 'string' ? ref : ref?.id;
    return graphData.nodes.find((n) => n.id === id)?.type;
  };
  const dataOf = (ref) => {
    const id = typeof ref === 'string' ? ref : ref?.id;
    return graphData.nodes.find((n) => n.id === id);
  };

  return (
    <div className="w-full h-full flex flex-col text-primary relative min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-3">
          <div className="leading-tight">
            <div className="flex items-center gap-3">
              <h1 className="text-[24px] font-bold text-white tracking-tight">Fraud Network Intelligence</h1>
              <StatusPill>Live Intel Feed</StatusPill>
              {isKingpinsHighlighted && (
                <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border text-[10px] font-bold uppercase tracking-[0.18em] border-accent/40 bg-accent/10 text-accent-light">
                  <span className="w-1.5 h-1.5 rounded-full bg-accent-light animate-pulse" />
                  Kingpins Targeted
                </span>
              )}
            </div>
            <p className="text-[12px] text-muted mt-1">
              Coordinated scam rings · mule chains · shared-device correlations across India
            </p>
          </div>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        <StatTile icon={Users}       label="Total Victims"     value={totalVictims}                                accent="#6EE7B7" />
        <StatTile icon={IndianRupee} label="Value At Risk"     value={`₹${totalAmountAtRisk.toLocaleString('en-IN')}`} accent="#10B981" />
        <StatTile icon={Network}     label="Networks Detected" value={clusters.length}                              accent="#34D399" />
        <div
          className="flex items-center justify-between gap-4 px-5 py-4 rounded-2xl bg-card border min-w-[230px]"
          style={{
            borderColor: highestRiskCluster ? 'rgba(52,211,153,0.55)' : 'rgba(255,255,255,0.05)',
            boxShadow: highestRiskCluster
              ? '0 0 22px rgba(52,211,153,0.18), inset 0 0 22px rgba(52,211,153,0.06)'
              : 'inset 0 0 24px rgba(16,185,129,0.04)',
          }}
        >
          <div className="flex items-center gap-4">
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'rgba(52,211,153,0.12)', border: '1px solid rgba(52,211,153,0.45)', boxShadow: '0 0 16px rgba(52,211,153,0.30)' }}
            >
              <ShieldAlert size={20} style={{ color: '#34D399' }} strokeWidth={2.3} />
            </div>
            <div className="leading-tight">
              <p className="text-[10px] text-accent-light uppercase tracking-[0.18em] font-bold">Highest Risk Score</p>
              {highestRiskCluster ? (
                <p className="text-[22px] font-bold font-mono text-primary mt-1">
                  {highestRiskCluster.risk_score}
                  <span className="text-muted text-xs font-sans ml-2">{highestRiskCluster.cluster_id}</span>
                </p>
              ) : (
                <p className="text-[16px] font-bold font-mono text-muted mt-1">—</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Action row */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2 text-[11px] text-muted uppercase tracking-[0.18em] font-semibold">
          <Cpu size={14} className="text-accent-light" />
          Graph Engine:{' '}
          <span className="text-primary font-mono normal-case tracking-normal">
            NetworkX · force-directed 2D · layered layout
          </span>
        </div>
        <button
          onClick={toggleKingpins}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold transition-all duration-300 border text-[13px] uppercase tracking-wider ${
            isKingpinsHighlighted
              ? 'bg-white text-black border-white shadow-[0_0_18px_rgba(255,255,255,0.30)]'
              : 'bg-black text-white border-accent/40 hover:bg-accent/10 hover:border-accent'
          }`}
        >
          <Zap size={16} strokeWidth={2.5} />
          {isKingpinsHighlighted ? 'Clear Highlights' : 'Highlight Kingpins'}
        </button>
      </div>

      {/* Graph + overlays */}
      <div
        className="flex-1 min-h-0 bg-black rounded-[20px] overflow-hidden relative border border-white/5"
        ref={containerRef}
        style={{
          boxShadow:
            'inset 0 0 60px rgba(5,150,105,0.08), 0 0 30px rgba(5,150,105,0.15)',
        }}
      >
        <ForceGraph2D
          ref={fgRef}
          width={containerSize.width}
          height={containerSize.height}
          graphData={graphData}
          nodeCanvasObject={paintNode}
          nodePointerAreaPaint={(node, color, ctx) => {
            const r = NODE_R[node.type] || 12;
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(node.x, node.y, r + 4, 0, Math.PI * 2);
            ctx.fill();
          }}
          linkCanvasObjectMode={() => 'replace'}
          linkCanvasObject={linkPaint}
          linkDirectionalArrowLength={0}
          enableNodeDrag={false}
          onNodeClick={handleNodeClick}
          onBackgroundClick={handleBackgroundClick}
          onNodeHover={handleNodeHover}
          backgroundColor="#000000"
          cooldownTicks={0}
          warmupTicks={0}
        />

        {/* Legend (bottom-left) — collapsible */}
        <div className="absolute bottom-5 left-5 flex flex-col items-start gap-2 z-10">
          <AnimatePresence initial={false}>
            {legendOpen && (
              <motion.div
                key="legend"
                initial={{ opacity: 0, y: 8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                transition={{ duration: 0.2 }}
                className="bg-card/95 p-4 rounded-2xl border border-white/10 backdrop-blur-md pointer-events-auto"
                style={{ boxShadow: 'inset 0 0 24px rgba(255,255,255,0.02), 0 8px 24px rgba(0,0,0,0.40)' }}
              >
                <div className="flex items-center justify-between mb-3">
                  <p className="text-[10px] uppercase text-muted font-bold tracking-[0.18em] flex items-center gap-1.5">
                    <Eye size={11} className="text-accent-light" />
                    Legend
                  </p>
                  <button
                    onClick={() => setLegendOpen(false)}
                    className="text-muted hover:text-primary p-0.5 -mr-1 rounded transition-colors"
                    title="Hide legend"
                  >
                    <X size={13} />
                  </button>
                </div>

                <p className="text-[10px] uppercase text-muted font-bold tracking-[0.18em] mb-2">Entities</p>
                <div className="space-y-2 text-[12px] font-medium">
                  {Object.entries(TYPE_META).map(([key, meta]) => {
                    const Icon = meta.Icon;
                    return (
                      <div key={key} className="flex items-center gap-3">
                        <span
                          className="w-7 h-7 rounded-md flex items-center justify-center shrink-0"
                          style={{ backgroundColor: meta.color, boxShadow: `0 0 10px ${meta.glow}` }}
                        >
                          <Icon size={14} className="text-white" strokeWidth={2.4} />
                        </span>
                        <span className="text-primary">{meta.label}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3 pt-3 border-t border-white/5 space-y-2">
                  <p className="text-[10px] uppercase text-muted font-bold tracking-[0.18em]">Edges</p>
                  {Object.entries(EDGE_STYLE).map(([src, st]) => {
                    const Icon = st.Icon;
                    return (
                      <div key={src} className="flex items-center gap-3 text-[11px]">
                        <span
                          className="inline-flex items-center justify-center w-7 h-5 shrink-0"
                          style={{
                            backgroundColor: `${st.color}22`,
                            border: `1px solid ${st.color}66`,
                            borderRadius: 4,
                          }}
                        >
                          <Icon size={11} style={{ color: st.color }} strokeWidth={2.4} />
                        </span>
                        <span
                          className="inline-block w-5 h-[2px] shrink-0"
                          style={{
                            backgroundColor: st.color,
                            backgroundImage: st.dashed
                              ? `repeating-linear-gradient(90deg, ${st.color} 0 3px, transparent 3px 6px)`
                              : 'none',
                          }}
                        />
                        <span className="text-muted">{st.label}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3 pt-3 border-t border-white/5 flex items-center gap-3">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: '#34D399', boxShadow: '0 0 8px rgba(52,211,153,0.7)' }}
                  />
                  <span className="text-accent-light text-[12px]">AI-Selected Kingpin</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {!legendOpen && (
            <motion.button
              key="legend-toggle"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              onClick={() => setLegendOpen(true)}
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-card/95 border border-accent/40 text-accent-light text-[12px] font-bold uppercase tracking-wider backdrop-blur-md hover:bg-accent/10"
              style={{ boxShadow: '0 0 12px rgba(16,185,129,0.20)' }}
              title="Show legend"
            >
              <EyeOff size={14} />
              Show Legend
            </motion.button>
          )}
        </div>

        {/* Zoom controls (bottom-right) */}
        <div className="absolute bottom-5 right-5 flex flex-col gap-2 bg-black border border-white/15 rounded-2xl p-1.5 backdrop-blur-md"
             style={{ boxShadow: '0 4px 18px rgba(0,0,0,0.6)' }}>
          <button onClick={zoomIn}  className="w-9 h-9 rounded-xl bg-white/5 hover:bg-accent/20 text-white flex items-center justify-center transition-colors">
            <Plus size={16} />
          </button>
          <button onClick={zoomOut} className="w-9 h-9 rounded-xl bg-white/5 hover:bg-accent/20 text-white flex items-center justify-center transition-colors">
            <Minus size={16} />
          </button>
          <button onClick={zoomCenter} className="w-9 h-9 rounded-xl bg-white/5 hover:bg-accent/20 text-white flex items-center justify-center transition-colors" title="Recenter & fit">
            <Maximize2 size={15} />
          </button>
          <button onClick={zoomCenter} className="w-9 h-9 rounded-xl bg-white/5 hover:bg-accent/20 text-white flex items-center justify-center transition-colors" title="Center">
            <Target size={15} />
          </button>
        </div>

        {/* Side detail panel */}
        <AnimatePresence>
          {selectedNode && nodeDetails && (
            <NodeDetailPanel
              selectedNode={selectedNode}
              nodeDetails={nodeDetails}
              onClose={handleBackgroundClick}
              labelOf={labelOf}
              typeOf={typeOf}
              dataOf={dataOf}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Rich node-detail side panel
// ---------------------------------------------------------------------------
function NodeDetailPanel({ selectedNode, nodeDetails, onClose, labelOf, typeOf, dataOf }) {
  const meta = TYPE_META[selectedNode.type];
  const Icon = meta?.Icon;
  const incoming = nodeDetails.connections.incoming || [];
  const outgoing = nodeDetails.connections.outgoing || [];

  return (
    <motion.aside
      initial={{ x: '100%', opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: '100%', opacity: 0 }}
      transition={{ type: 'spring', damping: 25, stiffness: 200 }}
      className="absolute top-0 right-0 h-full w-[380px] bg-black/95 backdrop-blur-md border-l border-white/10 shadow-[-12px_0_30px_rgba(0,0,0,0.5)] overflow-hidden flex flex-col"
    >
      <div className="p-6 border-b border-white/10 relative">
        <div className="absolute top-0 left-0 right-0 h-1 bg-white" />
        <div className="flex items-start justify-between gap-3 mb-4">
          <span
            className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-[0.18em] border bg-accent/10 border-accent/40 text-accent-light"
          >
            {Icon && <Icon size={11} strokeWidth={2.6} />}
            {meta?.label}
          </span>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-muted hover:text-white transition-colors"
          >
            <X size={18} />
          </button>
        </div>
        <h3 className="text-[18px] font-bold font-mono break-all leading-tight text-white whitespace-pre-line">
          {selectedNode.label}
        </h3>
        <p className="text-[10px] text-muted font-mono mt-1 break-all">ID · {selectedNode.id}</p>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        <section className="space-y-3">
          <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold mb-2">
            Identity & Attributes
          </p>
          {selectedNode.name && <AttributeRow icon={Users}        label="Name"    value={selectedNode.name} />}
          {selectedNode.city && <AttributeRow icon={Target}       label="Location" value={selectedNode.city} />}
          {selectedNode.amount_lost != null && (
            <div className="p-3.5 rounded-xl border border-[#10B981]/40 bg-[#10B981]/5" style={{ boxShadow: 'inset 3px 0 0 #10B981' }}>
              <p className="text-[10px] text-accent-light uppercase tracking-[0.18em] font-bold mb-1">Amount Lost</p>
              <p className="text-[16px] font-bold font-mono text-accent-light">₹{selectedNode.amount_lost.toLocaleString('en-IN')}</p>
            </div>
          )}
          {selectedNode.bank && <AttributeRow icon={Building2}  label="Bank"  value={selectedNode.bank} mono />}
          {selectedNode.ifsc && <AttributeRow icon={LinkIcon}   label="IFSC"  value={selectedNode.ifsc} mono />}
          {selectedNode.fingerprint && <AttributeRow icon={Fingerprint} label="Device FP" value={selectedNode.fingerprint} mono />}
          {selectedNode.os && <AttributeRow icon={Smartphone}  label="Device OS" value={selectedNode.os} />}
          {selectedNode.first_seen && <AttributeRow icon={Calendar}  label="First Seen" value={selectedNode.first_seen} />}
          {selectedNode.reports_filed != null && <AttributeRow icon={FileText}  label="Reports Filed" value={`${selectedNode.reports_filed} victim report(s)`} />}
          {selectedNode.centrality_score != null && (
            <div className="p-3.5 rounded-xl border border-accent/40 bg-accent/5" style={{ boxShadow: 'inset 3px 0 0 #10B981' }}>
              <p className="text-[10px] text-accent-light uppercase tracking-[0.18em] font-bold mb-1">Centrality Score</p>
              <p className="text-[16px] font-bold font-mono text-accent-light">{selectedNode.centrality_score}</p>
            </div>
          )}
        </section>

        <section>
          <h4 className="text-[12px] font-bold text-primary mb-4 flex items-center gap-2 uppercase tracking-[0.18em]">
            <Activity size={14} className="text-accent-light" />
            Network Links · {incoming.length + outgoing.length}
          </h4>
          {incoming.length > 0 && (
            <div className="mb-5">
              <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold mb-2">Incoming · {incoming.length}</p>
              <div className="space-y-2">
                {incoming.map((conn, idx) => {
                  const t = typeOf(conn.source);
                  const m = TYPE_META[t];
                  return (
                    <ConnectionRow key={idx} accent={m?.color} badge={conn.relationship_type?.replace('_', ' ')} fromLabel="from"
                      primary={labelOf(conn.source)} sub={t ? TYPE_META[t].label : ''} meta={dataOf(conn.source) ? `ID: ${dataOf(conn.source).id}` : ''}
                      amount={conn.amount} />
                  );
                })}
              </div>
            </div>
          )}
          {outgoing.length > 0 && (
            <div>
              <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold mb-2">Outgoing · {outgoing.length}</p>
              <div className="space-y-2">
                {outgoing.map((conn, idx) => {
                  const t = typeOf(conn.target);
                  const m = TYPE_META[t];
                  return (
                    <ConnectionRow key={idx} accent={m?.color} badge={conn.relationship_type?.replace('_', ' ')} fromLabel="to"
                      primary={labelOf(conn.target)} sub={t ? TYPE_META[t].label : ''} meta={dataOf(conn.target) ? `ID: ${dataOf(conn.target).id}` : ''}
                      amount={conn.amount} />
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <section>
          <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold mb-2">Risk Profile</p>
          <div className="p-4 rounded-xl border border-white/5 space-y-3" style={{ backgroundColor: 'rgba(255,255,255,0.02)' }}>
            <RiskRow label="Connection volume" value={`${incoming.length + outgoing.length} links`} accent="#10B981" />
            <RiskRow label="Inbound exposure"   value={`${incoming.length} source(s)`}            accent="#6EE7B7" />
            <RiskRow label="Outbound reach"     value={`${outgoing.length} target(s)`}            accent="#A7F3D0" />
            <RiskRow label="Entity type"        value={meta?.label}                                accent={meta?.color} />
          </div>
        </section>

        <button onClick={onClose} className="w-full py-3 rounded-xl border border-accent/30 text-accent-light text-[12px] font-bold uppercase tracking-[0.18em] hover:bg-accent/5 transition-colors">
          Close investigation
        </button>
      </div>
    </motion.aside>
  );
}

function AttributeRow({ icon: Icon, label, value, mono = false }) {
  return (
    <div className="bg-[#0d130d] p-3 rounded-xl border border-white/5 flex items-start gap-3">
      <Icon size={14} className="text-accent-light mt-0.5" />
      <div className="flex-1 min-w-0">
        <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold mb-0.5">{label}</p>
        <p className={`text-[13px] ${mono ? 'font-mono' : 'font-semibold'} text-primary break-all`}>{value}</p>
      </div>
    </div>
  );
}

function ConnectionRow({ accent, badge, fromLabel, primary, sub, meta, amount }) {
  return (
    <div className="bg-[#0d130d] p-3 rounded-xl border border-white/5 hover:border-accent/30 transition-colors">
      <div className="flex items-center gap-2 mb-1">
        {accent && <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: accent }} />}
        <span className="text-[10px] font-mono text-accent-light uppercase tracking-[0.18em] font-bold">{badge}</span>
        <ChevronRight size={11} className="text-muted" />
        <span className="text-[10px] text-muted uppercase tracking-[0.18em]">{fromLabel}</span>
      </div>
      <p className="text-[12px] font-mono text-primary whitespace-pre-line break-all">{primary}</p>
      {sub && <p className="text-[10px] text-muted uppercase tracking-[0.18em] mt-1">{sub}</p>}
      {meta && <p className="text-[10px] text-muted font-mono mt-1">{meta}</p>}
      {amount != null && <p className="text-[12px] font-mono text-accent-light mt-1.5">₹{Number(amount).toLocaleString('en-IN')}</p>}
    </div>
  );
}

function RiskRow({ label, value, accent }) {
  return (
    <div className="flex items-center justify-between text-[12px]">
      <span className="text-muted uppercase tracking-[0.16em] text-[10px] font-bold">{label}</span>
      <span className="font-mono font-bold" style={{ color: accent }}>{value}</span>
    </div>
  );
}
