import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import ForceGraph2D from 'react-force-graph-2d';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Zap, Users, IndianRupee, Plus, Minus, Maximize2,
  Activity, Calendar, ChevronRight, Link as LinkIcon, FileText,
  Building2, Fingerprint, Phone, Crown, Eye, EyeOff, ArrowRight,
  Wallet, Network, ShieldAlert, Cpu, BookOpen, Target, ChevronDown,
} from 'lucide-react';
import { API_BASE } from '../../api.js';

// ─── Design tokens ──────────────────────────────────────────────────────────
const T = {
  device:          { label:'Device FP',       color:'#60A5FA', bg:'#0d1f3d', Icon:Fingerprint },
  scammer_number:  { label:'Phone Number',    color:'#34D8FB', bg:'#0d2e35', Icon:Phone       },
  victim:          { label:'Individual',      color:'#C084FC', bg:'#1e0d3d', Icon:Users        },
  bank_account:    { label:'Bank Account',    color:'#FBBF24', bg:'#2e1c00', Icon:Building2   },
  mule_account:    { label:'Mule A/C',        color:'#34D399', bg:'#0d2e20', Icon:Wallet      },
  kingpin_account: { label:'Kingpin A/C',     color:'#F87171', bg:'#2e0808', Icon:Crown       },
};

const E = {
  controls_benefits:      { label:'Controls / Benefits',    color:'#F87171', dash:[8,5] },
  uses_for_transactions:  { label:'Uses For Transactions',  color:'#34D399', dash:[]    },
  owned_linked:           { label:'Owned / Linked To',      color:'#C084FC', dash:[]    },
  captured_on:            { label:'Captured On',            color:'#94A3B8', dash:[5,5] },
  transferred_to:         { label:'Transferred To',         color:'#34D399', dash:[]    },
  called:                 { label:'Called',                 color:'#60A5FA', dash:[]    },
  default:                { label:'Linked',                 color:'#3B4B63', dash:[4,4] },
};

// Max nodes to show per type (reduces clutter)
const TYPE_LIMIT = {
  kingpin_account:5, mule_account:8, bank_account:8,
  victim:12, scammer_number:8, device:8,
};

// Node box size [half-width, half-height]
const NS = {
  kingpin_account:[46,46], mule_account:[34,28], bank_account:[34,28],
  victim:[32,26], scammer_number:[36,24], device:[32,24],
};

// Radii for concentric rings
const RADII = {
  kingpin_account:0, mule_account:175, bank_account:335,
  victim:470, scammer_number:595, device:720,
};

// Build icon images from inline SVG
const SVG_D = {
  device:`<path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4M14 13.12c0 2.38 0 6.38-1 8.88M17.29 21.02c.12-2.43.29-7.06-4.29-7.06M5 21c.23-4.65 1-8 6-8m-3.11-7.39A6 6 0 0 1 18 12" stroke-linecap="round"/>`,
  scammer_number:`<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.15 12 19.79 19.79 0 0 1 1.07 3.42A2 2 0 0 1 3 1h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.09 8.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 21 16z" stroke-linecap="round"/>`,
  victim:`<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" stroke-linecap="round"/><circle cx="12" cy="7" r="4"/>`,
  bank_account:`<line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 20 7 4 7"/>`,
  mule_account:`<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>`,
  kingpin_account:`<path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14" stroke-linecap="round" stroke-linejoin="round"/>`,
};

function makeIconImg(type) {
  const meta=T[type]; if (!meta) return null;
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${meta.color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${SVG_D[type]||''}</svg>`;
  const img=new Image(); img.src='data:image/svg+xml;base64,'+btoa(svg); return img;
}

// ─── Helper: compute circular layout, trim per type ─────────────────────────
function buildGraph(nodes, links) {
  const byType = {};
  nodes.forEach(n => (byType[n.type]=byType[n.type]||[]).push(n));

  const kept = [];
  Object.entries(byType).forEach(([type, group]) => {
    // Prioritize mobile reports so they are always included in the visible slice
    group.sort((a, b) => {
      const aMobile = a.source === 'mobile_app' ? 1 : 0;
      const bMobile = b.source === 'mobile_app' ? 1 : 0;
      return bMobile - aMobile;
    });

    const lim = TYPE_LIMIT[type] ?? 5;
    const slice = group.slice(0, lim);
    const r = RADII[type] ?? 500;
    slice.forEach((n, i) => {
      const angle = r === 0 ? 0 : (i/slice.length)*Math.PI*2 - Math.PI/2;
      n.x = r===0 ? 0 : Math.cos(angle)*r;
      n.y = r===0 ? 0 : Math.sin(angle)*r;
      n.fx = n.x; n.fy = n.y;
      kept.push(n);
    });
  });
  const keptIds = new Set(kept.map(n=>n.id));
  const keptLinks = links.filter(l => {
    const s=l.source?.id??l.source, t=l.target?.id??l.target;
    return keptIds.has(s) && keptIds.has(t);
  });
  return { nodes:kept, links:keptLinks };
}

// ─── Tiny UI atoms ──────────────────────────────────────────────────────────
const Pill = ({children,color='emerald'}) => (
  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-bold uppercase tracking-widest border-${color}-500/40 bg-${color}-500/10 text-${color}-400`}>
    <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse"/>{children}
  </span>
);

const KPI = ({icon:Icon,label,value,accent}) => (
  <div className="flex items-center gap-3 px-4 py-3 rounded-2xl border border-white/5" style={{background:'rgba(8,15,30,0.85)'}}>
    <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{background:`${accent}1a`,border:`1px solid ${accent}44`}}>
      <Icon size={16} style={{color:accent}}/>
    </div>
    <div>
      <p className="text-[9px] text-slate-500 uppercase tracking-widest font-bold">{label}</p>
      <p className="text-[17px] font-bold font-mono text-white mt-0.5">{value}</p>
    </div>
  </div>
);

const LegendTypeBtn = ({typeKey,meta,hidden,onToggle,count}) => {
  const Icon=meta.Icon;
  return (
    <button onClick={()=>onToggle(typeKey)}
      className="flex items-center gap-2 w-full text-left rounded-lg px-2 py-1.5 transition-all hover:bg-white/4"
      style={{opacity:hidden?0.35:1}}>
      <span className="w-6 h-6 rounded-md flex items-center justify-center border shrink-0 transition-all"
        style={{background:hidden?'rgba(15,23,42,0.8)':`${meta.color}20`,borderColor:hidden?'#334155':`${meta.color}60`}}>
        <Icon size={12} style={{color:hidden?'#475569':meta.color}}/>
      </span>
      <span className={`text-[11px] flex-1 ${hidden?'text-slate-600 line-through':'text-slate-300'}`}>{meta.label}</span>
      <span className="text-[10px] font-mono font-bold" style={{color:hidden?'#475569':meta.color}}>{count}</span>
      {hidden ? <Eye size={10} className="text-slate-600"/> : <EyeOff size={10} className="text-slate-700"/>}
    </button>
  );
};

const EdgeRow = ({label,color,dash}) => (
  <div className="flex items-center gap-2 px-2 py-0.5">
    <svg width="30" height="10" className="shrink-0">
      <line x1="0" y1="5" x2="24" y2="5" stroke={color} strokeWidth="1.7" strokeDasharray={dash.length?dash.join(','):undefined}/>
      <polygon points="22,2 28,5 22,8" fill={color}/>
    </svg>
    <span className="text-[10px] text-slate-500">{label}</span>
  </div>
);

const FlowStop = ({Icon,label,sub,color,isLast}) => (
  <div className="flex items-center gap-2 shrink-0">
    <div className="flex flex-col items-center gap-1">
      <div className="w-12 h-12 rounded-xl flex items-center justify-center border-2"
        style={{background:`${color}18`,borderColor:`${color}60`,boxShadow:`0 0 14px ${color}30`}}>
        <Icon size={21} style={{color}}/>
      </div>
      <p className="text-[8px] font-bold uppercase tracking-wide text-center" style={{color}}>{label}</p>
      <p className="text-[7px] text-slate-600 text-center">{sub}</p>
    </div>
    {!isLast&&<ArrowRight size={13} className="text-slate-700 shrink-0 mb-5 mx-1"/>}
  </div>
);

// ─── Main ───────────────────────────────────────────────────────────────────
export default function FraudNetworkGraph() {
  const [graphData,   setGraphData]   = useState({nodes:[],links:[]});
  const [rawAll,      setRawAll]      = useState({nodes:[],links:[]});
  const [clusters,    setClusters]    = useState([]);
  const [selNode,     setSelNode]     = useState(null);
  const [selDetails,  setSelDetails]  = useState(null);
  const [hlNodes,     setHlNodes]     = useState(new Set());
  const [hlLinks,     setHlLinks]     = useState(new Set());
  const [kingpins,    setKingpins]    = useState([]);
  const [kingHL,      setKingHL]      = useState(false);
  const [hovered,     setHovered]     = useState(null);
  const [cSize,       setCSize]       = useState({width:900,height:540});
  const [legOpen,     setLegOpen]     = useState(true);
  const [hidden,      setHidden]      = useState(new Set());
  const [zoom,        setZoom]        = useState(1);
  const [flowOpen,    setFlowOpen]    = useState(false);

  const containerRef = useRef(null);
  const fgRef        = useRef(null);
  const icons        = useRef({});

  // Pre-load icons
  useEffect(()=>{ Object.keys(T).forEach(t=>{ icons.current[t]=makeIconImg(t); }); },[]);

  // Resize
  useEffect(()=>{
    if(!containerRef.current) return;
    const ro=new ResizeObserver(es=>{ for(const e of es) setCSize({width:e.contentRect.width,height:e.contentRect.height}); });
    ro.observe(containerRef.current); return ()=>ro.disconnect();
  },[]);

  // Fetch
  useEffect(()=>{
    (async()=>{
      try {
        const [net,cls]=await Promise.all([axios.get(`${API_BASE}/fraud-network`),axios.get(`${API_BASE}/fraud-clusters`)]);
        const all={nodes:net.data.nodes.map(n=>({...n})),links:net.data.edges.map(e=>({...e}))};
        setRawAll(all);
        setClusters(cls.data.clusters);
        const g=buildGraph(all.nodes,all.links);
        setGraphData(g);
        requestAnimationFrame(()=>{
          if(!fgRef.current) return;
          ['center','charge','link','collide'].forEach(f=>fgRef.current.d3Force(f,null));
          setTimeout(fitView,250);
        });
      } catch(e){console.error(e);}
    })();
  },[]);

  // Re-filter when hidden changes
  useEffect(()=>{
    if(!rawAll.nodes.length) return;
    const fresh=buildGraph(rawAll.nodes.map(n=>({...n})), rawAll.links.map(l=>({...l})));
    const visIds=new Set(fresh.nodes.filter(n=>!hidden.has(n.type)).map(n=>n.id));
    setGraphData({
      nodes:fresh.nodes.filter(n=>!hidden.has(n.type)),
      links:fresh.links.filter(l=>visIds.has(l.source?.id??l.source)&&visIds.has(l.target?.id??l.target)),
    });
    setTimeout(fitView,100);
  },[hidden]);

  useEffect(()=>{fitView();},[cSize.width,cSize.height]);

  const fitView=useCallback(()=>{
    if(!fgRef.current||!graphData.nodes.length) return;
    const {width:W,height:H}=cSize; if(!W||!H) return;
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
    graphData.nodes.forEach(n=>{if(n.x==null)return;x0=Math.min(x0,n.x);x1=Math.max(x1,n.x);y0=Math.min(y0,n.y);y1=Math.max(y1,n.y);});
    if(!isFinite(x0)) return;
    const pad=100;
    const z=Math.min((W-pad*2)/Math.max(x1-x0,1),(H-pad*2)/Math.max(y1-y0,1),1.8);
    fgRef.current.centerAt((x0+x1)/2,(y0+y1)/2,450);
    fgRef.current.zoom(Math.max(z,0.1),450);
  },[graphData,cSize]);

  const doZoom=useCallback(f=>{
    if(!fgRef.current) return;
    fgRef.current.zoom(Math.min(Math.max(fgRef.current.zoom()*f,0.05),10),280);
  },[]);

  const toggleType=t=>{
    setHidden(prev=>{const n=new Set(prev);n.has(t)?n.delete(t):n.add(t);return n;});
    if(selNode?.type===t){setSelNode(null);setSelDetails(null);}
    setHlNodes(new Set());setHlLinks(new Set());
  };

  // Stats
  const totalVictims=rawAll.nodes.filter(n=>n.type==='victim').length;
  const totalAmt=rawAll.nodes.filter(n=>n.type==='victim').reduce((a,n)=>a+(n.amount_lost||0),0);
  const topCluster=clusters[0]||null;
  const counts=useMemo(()=>{const m={};rawAll.nodes.forEach(n=>{m[n.type]=(m[n.type]||0)+1;});return m;},[rawAll]);

  // Interactions
  const onNodeClick=useCallback(async node=>{
    fgRef.current?.centerAt(node.x,node.y,500);
    fgRef.current?.zoom(Math.max((fgRef.current?.zoom()||1)*1.25,1.6),500);
    setSelNode(node);
    try{
      const r=await axios.get(`${API_BASE}/node/${node.id}`);
      setSelDetails(r.data);
      const hln=new Set([node.id]),hll=new Set();
      graphData.links.forEach(l=>{const s=l.source?.id??l.source,t=l.target?.id??l.target;if(s===node.id||t===node.id){hll.add(l);hln.add(s);hln.add(t);}});
      setHlNodes(hln);setHlLinks(hll);setKingHL(false);
    }catch{}
  },[graphData]);

  const onBgClick=useCallback(()=>{setSelNode(null);setSelDetails(null);setHlNodes(new Set());setHlLinks(new Set());setHovered(null);},[]);

  const toggleKingpins=async()=>{
    if(kingHL){setKingHL(false);setHlNodes(new Set());setKingpins([]);fitView();return;}
    try{
      const {data}=await axios.get(`${API_BASE}/central-nodes`);
      setKingpins(data.central_nodes);
      setHlNodes(new Set(data.central_nodes.map(n=>n.id)));
      setHlLinks(new Set());setKingHL(true);setSelNode(null);setSelDetails(null);
    }catch{}
  };

  // ── Canvas background painter (ring guides + grid dots) ─────────────────
  const paintBg=useCallback((ctx,W,H)=>{
    ctx.clearRect(0,0,W,H);
    ctx.fillStyle='#030712';
    ctx.fillRect(0,0,W,H);

    // Subtle radial dot grid
    const step=40;
    for(let x=step;x<W;x+=step){for(let y=step;y<H;y+=step){
      ctx.beginPath();ctx.arc(x,y,1,0,Math.PI*2);
      ctx.fillStyle='rgba(255,255,255,0.025)';ctx.fill();
    }}

    // Concentric ring guides centered on canvas
    const cx=W/2,cy=H/2;
    const rings=[175,335,470,595,720];
    rings.forEach((r,i)=>{
      const a=0.06-i*0.008;
      ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);
      ctx.setLineDash([6,10]);
      ctx.strokeStyle=`rgba(100,130,180,${Math.max(a,0.02)})`;
      ctx.lineWidth=0.8;
      ctx.stroke();ctx.setLineDash([]);
    });
  },[]);

  // ── Node painter ─────────────────────────────────────────────────────────
  const paintNode=useCallback((node,ctx,gScale)=>{
    const meta=T[node.type]||{color:'#64748B',bg:'#0d1829'};
    const [hw,hh]=NS[node.type]||[32,24];
    const color=meta.color;
    const isKing=node.type==='kingpin_account';
    const isHL=hlNodes.has(node.id)||(kingHL&&kingpins.some(k=>k.id===node.id));
    const isHov=hovered?.id===node.id;
    const isSel=selNode?.id===node.id;
    const nx=node.x,ny=node.y;
    const r=7;

    // ── Glow pulse ────────────────────────────────────────────────────────
    if(isHL||isHov||isSel||isKing){
      const gr=ctx.createRadialGradient(nx,ny,0,nx,ny,isKing?70:Math.max(hw,hh)+20);
      const a=isHL?0.4:isHov?0.3:0.18;
      gr.addColorStop(0,`${color}${Math.round(a*255).toString(16).padStart(2,'0')}`);
      gr.addColorStop(1,'transparent');
      ctx.beginPath();ctx.arc(nx,ny,isKing?70:Math.max(hw,hh)+20,0,Math.PI*2);
      ctx.fillStyle=gr;ctx.fill();
    }

    // ── Kingpin: large circle ─────────────────────────────────────────────
    if(isKing){
      // Dashed orbit ring
      ctx.beginPath();ctx.arc(nx,ny,hw+10,0,Math.PI*2);
      ctx.setLineDash([5,5]);ctx.strokeStyle=`${color}55`;ctx.lineWidth=1.2;ctx.stroke();ctx.setLineDash([]);
      // Radial gradient fill
      const gf=ctx.createRadialGradient(nx,ny-10,2,nx,ny,hw);
      gf.addColorStop(0,'#5a1212');gf.addColorStop(0.6,'#2a0808');gf.addColorStop(1,'#150404');
      ctx.beginPath();ctx.arc(nx,ny,hw,0,Math.PI*2);
      ctx.fillStyle=gf;ctx.fill();
      ctx.lineWidth=isHL||isSel?3:2;ctx.strokeStyle=isHL?'#fff':color;
      ctx.shadowColor=color;ctx.shadowBlur=24;ctx.stroke();ctx.shadowBlur=0;

    } else {
      // ── Regular: rounded rect ─────────────────────────────────────────
      ctx.beginPath();
      if(ctx.roundRect){ctx.roundRect(nx-hw,ny-hh,hw*2,hh*2,r);}
      else{
        ctx.moveTo(nx-hw+r,ny-hh);
        ctx.lineTo(nx+hw-r,ny-hh);ctx.arcTo(nx+hw,ny-hh,nx+hw,ny-hh+r,r);
        ctx.lineTo(nx+hw,ny+hh-r);ctx.arcTo(nx+hw,ny+hh,nx+hw-r,ny+hh,r);
        ctx.lineTo(nx-hw+r,ny+hh);ctx.arcTo(nx-hw,ny+hh,nx-hw,ny+hh-r,r);
        ctx.lineTo(nx-hw,ny-hh+r);ctx.arcTo(nx-hw,ny-hh,nx-hw+r,ny-hh,r);
        ctx.closePath();
      }
      // Fill with type-tinted dark
      ctx.fillStyle=meta.bg||'#0d1829';ctx.fill();
      // Border
      ctx.lineWidth=isHL||isSel?2.2:isHov?1.8:1.4;
      ctx.strokeStyle=isHL?'#fff':color;
      if(isHov){ctx.shadowColor=color;ctx.shadowBlur=12;}
      ctx.stroke();ctx.shadowBlur=0;
    }

    // ── SVG icon ──────────────────────────────────────────────────────────
    const img=icons.current[node.type];
    if(img?.complete&&img.naturalWidth>0){
      const is=isKing?26:Math.min(hw,hh)*0.85;
      ctx.drawImage(img,nx-is/2,ny-is/2,is,is);
    }

    // ── Label ─────────────────────────────────────────────────────────────
    if(gScale>0.28){
      const fp=Math.max(isKing?11/gScale:9.5/gScale,6);
      ctx.font=`600 ${fp}px Inter,system-ui,sans-serif`;
      ctx.textAlign='center';ctx.textBaseline='top';
      const raw=String(node.label||'').split('\n')[0];
      const txt=raw.length>18?raw.slice(0,18)+'…':raw;
      const tw=ctx.measureText(txt).width;
      const ty=ny+(isKing?hw:hh)+4;
      // Backdrop
      ctx.fillStyle='rgba(3,7,18,0.82)';
      ctx.beginPath();
      if(ctx.roundRect)ctx.roundRect(nx-tw/2-4,ty-1,tw+8,fp+5,3);
      else ctx.rect(nx-tw/2-4,ty-1,tw+8,fp+5);
      ctx.fill();
      ctx.fillStyle=isHL?'#fff':isKing?color:'#C8D6E8';
      ctx.fillText(txt,nx,ty+1);
    }
  },[hlNodes,kingHL,kingpins,hovered,selNode]);

  // ── Link painter ─────────────────────────────────────────────────────────
  const paintLink=useCallback((link,ctx)=>{
    const sId=link.source?.id??link.source,tId=link.target?.id??link.target;
    const src=graphData.nodes.find(n=>n.id===sId);
    const tgt=graphData.nodes.find(n=>n.id===tId);
    if(!src||!tgt||src.x==null||tgt.x==null) return;
    const isHL=hlLinks.has(link);
    const style=E[link.relationship_type||'default']||E.default;
    const color=isHL?'#FFFFFF':style.color;
    const dx=tgt.x-src.x,dy=tgt.y-src.y,dist=Math.sqrt(dx*dx+dy*dy)||1;
    const ux=dx/dist,uy=dy/dist;
    const [sHW,sHH]=NS[src.type]||[32,24];
    const [tHW,tHH]=NS[tgt.type]||[32,24];
    const srOff=src.type==='kingpin_account'?47:Math.max(sHW,sHH)+2;
    const trOff=tgt.type==='kingpin_account'?47:Math.max(tHW,tHH)+2;
    const sx=src.x+ux*srOff,sy=src.y+uy*srOff;
    const tx=tgt.x-ux*trOff,ty=tgt.y-uy*trOff;
    const bend=20;
    const midX=(sx+tx)/2-uy*bend,midY=(sy+ty)/2+ux*bend;

    ctx.save();
    ctx.strokeStyle=color;ctx.lineWidth=isHL?1.8:1;
    ctx.globalAlpha=isHL?0.95:0.55;
    ctx.setLineDash(style.dash);
    ctx.beginPath();ctx.moveTo(sx,sy);ctx.quadraticCurveTo(midX,midY,tx,ty);ctx.stroke();ctx.setLineDash([]);
    const ang=Math.atan2(ty-midY,tx-midX),al=6;
    ctx.globalAlpha=isHL?1:0.70;ctx.fillStyle=color;
    ctx.beginPath();ctx.moveTo(tx,ty);
    ctx.lineTo(tx-al*Math.cos(ang-Math.PI/6),ty-al*Math.sin(ang-Math.PI/6));
    ctx.lineTo(tx-al*Math.cos(ang+Math.PI/6),ty-al*Math.sin(ang+Math.PI/6));
    ctx.closePath();ctx.fill();
    // Amount chip
    if(link.amount&&(link.relationship_type==='transferred_to'||link.relationship_type==='uses_for_transactions')){
      const fp=8;ctx.globalAlpha=0.88;
      ctx.font=`bold ${fp}px monospace`;ctx.textAlign='center';ctx.textBaseline='middle';
      const t2=`₹${Number(link.amount).toLocaleString('en-IN')}`;
      const tw=ctx.measureText(t2).width+6;
      ctx.fillStyle='#091322';ctx.strokeStyle=style.color;ctx.lineWidth=1;
      ctx.beginPath();
      if(ctx.roundRect)ctx.roundRect(midX-tw/2,midY-fp,tw,fp*2,3);else ctx.rect(midX-tw/2,midY-fp,tw,fp*2);
      ctx.fill();ctx.stroke();
      ctx.fillStyle='#34D399';ctx.fillText(t2,midX,midY);
    }
    ctx.restore();
  },[hlLinks,graphData]);

  const labelOf=r=>{if(!r)return'—';if(typeof r==='string')return rawAll.nodes.find(n=>n.id===r)?.label||r;return r.label||r.id;};
  const typeOf=r=>{const id=typeof r==='string'?r:r?.id;return rawAll.nodes.find(n=>n.id===id)?.type;};

  return (
    <div className="w-full h-full flex flex-col min-h-0" style={{gap:'10px'}}>

      {/* Header */}
      <div className="flex items-center justify-between flex-shrink-0">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-[22px] font-bold text-white tracking-tight">Fraud Network Intelligence</h1>
            <Pill>Live Intel Feed</Pill>
            {kingHL&&<Pill color="red">Kingpins Targeted</Pill>}
          </div>
          <p className="text-[11px] text-slate-600 mt-0.5">Coordinated scam rings · mule chains · device correlations</p>
        </div>
        <div className="flex items-center gap-2 relative">
          {/* Fraud Flow dropdown */}
          <div className="relative">
            <button onClick={()=>setFlowOpen(v=>!v)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold border text-[12px] uppercase tracking-wider transition-all duration-200 ${
                flowOpen?'bg-slate-700 text-white border-slate-600':'bg-transparent text-slate-300 border-slate-700 hover:border-slate-500 hover:bg-slate-700/40'
              }`}>
              <Network size={14}/> Fraud Flow
              <ChevronDown size={12} className={`transition-transform duration-200 ${flowOpen?'rotate-180':''}`}/>
            </button>
            <AnimatePresence>
              {flowOpen&&(
                <motion.div
                  initial={{opacity:0,y:-6,scale:0.97}}
                  animate={{opacity:1,y:0,scale:1}}
                  exit={{opacity:0,y:-6,scale:0.97}}
                  transition={{duration:0.16}}
                  className="absolute right-0 top-full mt-2 z-50 rounded-2xl border border-slate-700/60 overflow-hidden"
                  style={{background:'rgba(4,9,20,0.98)',backdropFilter:'blur(16px)',boxShadow:'0 12px 40px rgba(0,0,0,0.9)',minWidth:'480px'}}>
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700/40">
                    <p className="text-[10px] uppercase text-slate-400 font-bold tracking-widest">Fraud Network Flow</p>
                    <button onClick={()=>setFlowOpen(false)} className="text-slate-600 hover:text-white transition-colors rounded p-0.5"><X size={12}/></button>
                  </div>
                  <div className="px-5 py-4 flex items-center justify-center gap-0 flex-wrap">
                    <FlowStop Icon={Fingerprint} label="Devices"       sub="(Fingerprint)"  color={T.device.color}/>
                    <FlowStop Icon={Phone}       label="Phone Numbers" sub="(Linked)"       color={T.scammer_number.color}/>
                    <FlowStop Icon={Users}       label="Individuals"   sub="(Persons)"      color={T.victim.color}/>
                    <FlowStop Icon={Building2}   label="Bank Accounts" sub="(Mule Accs.)"  color={T.bank_account.color}/>
                    <FlowStop Icon={Wallet}      label="Mule Accounts" sub="(Layered)"      color={T.mule_account.color}/>
                    <FlowStop Icon={Crown}       label="Kingpin"       sub="(Beneficiary)" color={T.kingpin_account.color} isLast/>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          {/* Highlight Kingpins */}
          <button onClick={toggleKingpins}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold border text-[12px] uppercase tracking-wider transition-all duration-200 ${kingHL?'bg-red-500 text-white border-red-500':'bg-transparent text-white border-slate-700 hover:border-red-500/60 hover:bg-red-500/8'}`}>
            <Zap size={14}/>{kingHL?'Clear':'Highlight Kingpins'}
          </button>
        </div>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 flex-shrink-0">
        <KPI icon={Users}       label="Total Victims"     value={totalVictims}                                accent="#C084FC"/>
        <KPI icon={IndianRupee} label="Value At Risk"     value={`₹${totalAmt.toLocaleString('en-IN')}`}  accent="#34D399"/>
        <KPI icon={Network}     label="Clusters Detected" value={clusters.length}                            accent="#60A5FA"/>
        <KPI icon={ShieldAlert} label="Highest Risk"      value={topCluster?.risk_score??'—'}               accent="#F87171"/>
      </div>

      {/* Graph */}
      <div className="flex-1 min-h-0 rounded-2xl overflow-hidden relative border border-slate-800/60"
           ref={containerRef}
           style={{background:'#030712',boxShadow:'0 0 0 1px rgba(255,255,255,0.04), inset 0 0 120px rgba(0,0,0,0.95)'}}>

        <ForceGraph2D
          ref={fgRef}
          width={cSize.width} height={cSize.height}
          graphData={graphData}
          nodeCanvasObject={paintNode}
          nodePointerAreaPaint={(node,color,ctx)=>{
            const [hw,hh]=NS[node.type]||[34,24];
            ctx.fillStyle=color;ctx.beginPath();
            ctx.arc(node.x,node.y,Math.max(hw,hh)+10,0,Math.PI*2);ctx.fill();
          }}
          linkCanvasObjectMode={()=>'replace'}
          linkCanvasObject={paintLink}
          linkDirectionalArrowLength={0}
          enableNodeDrag={true}
          enableZoomInteraction={true}
          enablePanInteraction={true}
          onNodeClick={onNodeClick}
          onBackgroundClick={onBgClick}
          onNodeHover={n=>setHovered(n||null)}
          onZoom={({k})=>setZoom(k)}
          backgroundColor="#030712"
          cooldownTicks={0} warmupTicks={0}
        />

        {/* Engine badge */}
        <div className="absolute top-3 left-3 flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-700/50 z-10 pointer-events-none"
             style={{background:'rgba(3,7,18,0.90)',backdropFilter:'blur(12px)'}}>
          <Cpu size={10} className="text-emerald-400"/>
          <span className="text-[9px] text-slate-500 uppercase tracking-widest font-bold">NetworkX · Force-Directed 2D</span>
        </div>

        {/* Zoom % */}
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 pointer-events-none px-3 py-1.5 rounded-xl border border-slate-700/50"
             style={{background:'rgba(3,7,18,0.88)',backdropFilter:'blur(12px)'}}>
          <span className="text-[10px] font-mono text-slate-500">{Math.round(zoom*100)}%</span>
        </div>

        {/* Legend */}
        <div className="absolute bottom-3 left-3 z-10">
          <AnimatePresence initial={false}>
            {legOpen ? (
              <motion.div key="leg"
                initial={{opacity:0,y:6,scale:0.97}} animate={{opacity:1,y:0,scale:1}}
                exit={{opacity:0,y:6,scale:0.97}} transition={{duration:0.15}}
                className="rounded-2xl border border-slate-700/50 overflow-hidden"
                style={{background:'rgba(4,9,20,0.96)',backdropFilter:'blur(16px)',boxShadow:'0 8px 32px rgba(0,0,0,0.85)'}}>

                <div className="flex items-center justify-between px-3 py-2.5 border-b border-slate-700/40">
                  <div className="flex items-center gap-2">
                    <BookOpen size={10} className="text-slate-500"/>
                    <span className="text-[9px] uppercase text-slate-400 font-bold tracking-widest">Legend</span>
                    <span className="text-[8px] text-slate-700">· click to collapse</span>
                  </div>
                  <button onClick={()=>setLegOpen(false)} className="text-slate-600 hover:text-white rounded p-0.5 transition-colors"><X size={11}/></button>
                </div>

                <div className="flex divide-x divide-slate-700/40">
                  <div className="px-2 py-2 min-w-[165px]">
                    <div className="flex items-center justify-between mb-1.5 px-2">
                      <p className="text-[8px] uppercase text-slate-600 font-bold tracking-widest">Entity Types</p>
                      {hidden.size>0&&<button onClick={()=>setHidden(new Set())} className="text-[8px] text-emerald-400 font-bold">Reset</button>}
                    </div>
                    {Object.entries(T).map(([k,m])=>(
                      <LegendTypeBtn key={k} typeKey={k} meta={m} hidden={hidden.has(k)} onToggle={toggleType} count={counts[k]||0}/>
                    ))}
                  </div>
                  <div className="px-2 py-2 min-w-[185px]">
                    <p className="text-[8px] uppercase text-slate-600 font-bold tracking-widest mb-2 px-2">Relationship Types</p>
                    {Object.entries(E).filter(([k])=>k!=='default').map(([k,s])=>(
                      <EdgeRow key={k} label={s.label} color={s.color} dash={s.dash}/>
                    ))}
                  </div>
                </div>
              </motion.div>
            ):(
              <motion.button key="leg-btn"
                initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
                onClick={()=>setLegOpen(true)}
                className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-700 text-slate-400 text-[11px] font-bold uppercase tracking-wider hover:bg-white/4 hover:text-white transition-colors"
                style={{background:'rgba(4,9,20,0.94)',backdropFilter:'blur(12px)'}}>
                <Eye size={12}/>Legend
              </motion.button>
            )}
          </AnimatePresence>
        </div>



        <AnimatePresence>
          {selNode&&selDetails&&(
            <DetailPanel node={selNode} details={selDetails} onClose={onBgClick}
              labelOf={labelOf} typeOf={typeOf}/>
          )}
        </AnimatePresence>
      </div>


    </div>
  );
}

// ─── Detail panel ───────────────────────────────────────────────────────────
function DetailPanel({node,details,onClose,labelOf,typeOf}){
  const meta=T[node.type]||{};
  const Icon=meta.Icon;
  const inc=details.connections.incoming||[];
  const out=details.connections.outgoing||[];
  return (
    <motion.aside
      initial={{x:'100%',opacity:0}} animate={{x:0,opacity:1}}
      exit={{x:'100%',opacity:0}} transition={{type:'spring',damping:28,stiffness:230}}
      className="absolute top-0 right-0 h-full w-[330px] border-l border-slate-700/50 flex flex-col z-20 overflow-hidden"
      style={{background:'rgba(3,7,18,0.98)',backdropFilter:'blur(20px)',boxShadow:'-10px 0 40px rgba(0,0,0,0.9)'}}>
      <div className="h-[3px] shrink-0" style={{background:meta.color}}/>
      <div className="p-4 border-b border-slate-700/40 shrink-0">
        <div className="flex items-start justify-between gap-2 mb-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border"
            style={{color:meta.color,borderColor:`${meta.color}50`,background:`${meta.color}12`}}>
            {Icon&&<Icon size={10}/>}{meta.label}
          </span>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-600 hover:text-white hover:bg-white/8 transition-colors"><X size={14}/></button>
        </div>
        <h3 className="text-[14px] font-bold font-mono break-all leading-snug text-white">{node.label}</h3>
        <p className="text-[9px] text-slate-600 font-mono mt-0.5">ID · {node.id}</p>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="space-y-1.5">
          <p className="text-[8px] text-slate-600 uppercase tracking-widest font-bold">Attributes</p>
          {node.name&&<AR icon={Users} l="Name" v={node.name}/>}
          {node.city&&<AR icon={Target} l="City" v={node.city}/>}
          {node.bank&&<AR icon={Building2} l="Bank" v={node.bank} mono/>}
          {node.fingerprint&&<AR icon={Fingerprint} l="FP" v={node.fingerprint} mono/>}
          {node.first_seen&&<AR icon={Calendar} l="First Seen" v={node.first_seen}/>}
          {node.amount_lost!=null&&(
            <div className="p-2.5 rounded-xl border" style={{borderColor:`${T.mule_account.color}40`,background:`${T.mule_account.color}10`}}>
              <p className="text-[8px] uppercase tracking-widest font-bold mb-0.5" style={{color:T.mule_account.color}}>Amount Lost</p>
              <p className="text-[14px] font-bold font-mono" style={{color:T.mule_account.color}}>₹{node.amount_lost.toLocaleString('en-IN')}</p>
            </div>
          )}

          {node.source === 'mobile_app' && (
            <div className="mt-3 p-3 rounded-xl border border-red-500/30 bg-red-950/20 space-y-3">
              <div className="flex items-center gap-2 text-red-400">
                <ShieldAlert size={16}/>
                <span className="text-[10px] uppercase font-bold tracking-wider">Scam Risk Alert</span>
              </div>
              
              <div className="space-y-1">
                <p className="text-[8px] text-slate-500 uppercase tracking-widest font-bold">Scam Classification</p>
                <p className="text-[12px] font-semibold text-slate-200">{node.classification || 'Unknown Scam'}</p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <p className="text-[8px] text-slate-500 uppercase tracking-widest font-bold">Risk Level</p>
                  <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold ${
                    node.risk_level === 'CRITICAL' || node.risk_level === 'HIGH' 
                      ? 'bg-red-500/20 text-red-400' 
                      : 'bg-yellow-500/20 text-yellow-400'
                  }`}>
                    {node.risk_level} ({node.risk_score}%)
                  </span>
                </div>
                <div className="space-y-1">
                  <p className="text-[8px] text-slate-500 uppercase tracking-widest font-bold">Confidence</p>
                  <p className="text-[11px] font-semibold text-slate-200">{node.confidence}%</p>
                </div>
              </div>

              {node.caller_type && (
                <div className="space-y-1">
                  <p className="text-[8px] text-slate-500 uppercase tracking-widest font-bold">Caller Type</p>
                  <p className="text-[11px] text-slate-300 font-semibold">{node.caller_type}</p>
                </div>
              )}

              {node.summary && (
                <div className="space-y-1">
                  <p className="text-[8px] text-slate-500 uppercase tracking-widest font-bold">AI Analysis Summary</p>
                  <p className="text-[10px] text-slate-300 leading-normal">{node.summary}</p>
                </div>
              )}

              {node.notes && (
                <div className="space-y-1 p-2 rounded bg-black/30 border border-slate-800">
                  <p className="text-[8px] text-slate-500 uppercase tracking-widest font-bold">Conversation Transcript / Notes</p>
                  <p className="text-[10px] text-slate-300 italic leading-normal">"{node.notes}"</p>
                </div>
              )}

              {node.reasons && node.reasons.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[8px] text-slate-500 uppercase tracking-widest font-bold">Red Flags Flagged</p>
                  <ul className="list-disc list-inside space-y-0.5">
                    {node.reasons.map((r, i) => (
                      <li key={i} className="text-[9px] text-slate-300 leading-normal">{r}</li>
                    ))}
                  </ul>
                </div>
              )}

              {node.actions && node.actions.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[8px] text-slate-500 uppercase tracking-widest font-bold">Actions Taken / Advised</p>
                  <ul className="list-disc list-inside space-y-0.5">
                    {node.actions.map((a, i) => (
                      <li key={i} className="text-[9px] text-slate-300 leading-normal">{a}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
        {(inc.length+out.length)>0&&(
          <div>
            <p className="text-[8px] text-slate-600 uppercase tracking-widest font-bold mb-2 flex items-center gap-1.5">
              <Activity size={10} className="text-emerald-400"/>Links · {inc.length+out.length}
            </p>
            {inc.length>0&&<div className="mb-2"><p className="text-[8px] text-slate-700 uppercase tracking-widest font-bold mb-1">Incoming</p><div className="space-y-1">{inc.map((c,i)=>{const t=typeOf(c.source);return<CR key={i} color={T[t]?.color} badge={c.relationship_type} dir="from" label={labelOf(c.source)} sub={T[t]?.label} amount={c.amount}/>;})}</div></div>}
            {out.length>0&&<div><p className="text-[8px] text-slate-700 uppercase tracking-widest font-bold mb-1">Outgoing</p><div className="space-y-1">{out.map((c,i)=>{const t=typeOf(c.target);return<CR key={i} color={T[t]?.color} badge={c.relationship_type} dir="to" label={labelOf(c.target)} sub={T[t]?.label} amount={c.amount}/>;})}</div></div>}
          </div>
        )}
        <button onClick={onClose} className="w-full py-2.5 rounded-xl border border-slate-700 text-slate-600 text-[10px] font-bold uppercase tracking-widest hover:bg-white/4 hover:text-white transition-colors">Close</button>
      </div>
    </motion.aside>
  );
}

function AR({icon:Icon,l,v,mono}){return(
  <div className="flex items-start gap-2 p-2 rounded-xl border border-slate-700/30" style={{background:'rgba(255,255,255,0.02)'}}>
    <Icon size={11} className="text-emerald-400 mt-0.5 shrink-0"/>
    <div className="min-w-0"><p className="text-[8px] text-slate-600 uppercase tracking-widest font-bold">{l}</p><p className={`text-[11px] ${mono?'font-mono':'font-semibold'} text-slate-200 break-all`}>{v}</p></div>
  </div>
);}

function CR({color,badge,dir,label,sub,amount}){return(
  <div className="p-2 rounded-xl border border-slate-700/30 hover:border-slate-600/50 transition-colors" style={{background:'rgba(255,255,255,0.02)'}}>
    <div className="flex items-center gap-1.5 mb-0.5">
      {color&&<span className="w-1.5 h-1.5 rounded-full shrink-0" style={{background:color}}/>}
      <span className="text-[8px] uppercase tracking-widest font-bold" style={{color:color||'#64748B'}}>{badge?.replace(/_/g,' ')}</span>
      <ChevronRight size={8} className="text-slate-700"/>
      <span className="text-[8px] text-slate-600 uppercase">{dir}</span>
    </div>
    <p className="text-[10px] font-mono text-slate-300 break-all">{label}</p>
    {sub&&<p className="text-[8px] text-slate-600 uppercase tracking-wider mt-0.5">{sub}</p>}
    {amount!=null&&<p className="text-[10px] font-mono text-emerald-400 mt-0.5">₹{Number(amount).toLocaleString('en-IN')}</p>}
  </div>
);}
