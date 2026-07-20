import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import {
  Shield, ShieldCheck, Mail, Lock, User, Eye, EyeOff,
  ArrowRight, Activity, Network, Globe2, Check, X as XIcon,
  AlertTriangle, Loader2, Phone,
} from 'lucide-react';
import { API_BASE } from '../../api.js';

// ─── Inject global keyframes once ─────────────────────────────
const CYBER_CSS = `
@keyframes fs-border-surge {
  0%   { box-shadow: 0 0 60px -10px rgba(16,185,129,0.35), inset 0 0 30px rgba(16,185,129,0.05); }
  45%  { box-shadow: 0 0 0 2px #10B981, 0 0 60px 8px rgba(16,185,129,0.8), 0 0 140px 20px rgba(52,211,153,0.35), inset 0 0 60px rgba(16,185,129,0.15); }
  100% { box-shadow: 0 0 60px -10px rgba(16,185,129,0.35), inset 0 0 30px rgba(16,185,129,0.05); }
}
@keyframes fs-scan-in {
  0%   { clip-path: inset(50% 0 50% 0); opacity:0; filter:brightness(2); }
  60%  { clip-path: inset(2% 0 2% 0);   opacity:1; filter:brightness(1.2); }
  100% { clip-path: inset(0% 0 0% 0);   opacity:1; filter:brightness(1); }
}
@keyframes fs-scan-out {
  0%   { clip-path: inset(0% 0 0% 0);   opacity:1; filter:brightness(1); }
  40%  { clip-path: inset(2% 0 2% 0);   opacity:1; filter:brightness(1.5); }
  100% { clip-path: inset(50% 0 50% 0); opacity:0; filter:brightness(3); }
}
@keyframes fs-glitch-r {
  0%,100% { transform: translateX(0); }
  20%     { transform: translateX(-3px); }
  40%     { transform: translateX(3px); }
  60%     { transform: translateX(-2px); }
  80%     { transform: translateX(2px); }
}
`;
let cssInjected = false;
function injectCSS() {
  if (cssInjected || typeof document === 'undefined') return;
  cssInjected = true;
  const s = document.createElement('style');
  s.textContent = CYBER_CSS;
  document.head.appendChild(s);
}

// ─── Constants ─────────────────────────────────────────────────
const FEATURES = [
  { Icon: Network,     title: 'Graph Intel',  sub: 'live',      accent: '#34D399' },
  { Icon: ShieldCheck, title: 'Scam Shield',  sub: 'always on', accent: '#6EE7B7' },
  { Icon: Globe2,      title: 'Geo Intel',    sub: 'real-time', accent: '#A7F3D0' },
  { Icon: Activity,    title: 'AI Verdicts',  sub: 'response',  accent: '#10B981' },
];
const RAIN_CHARS = '0123456789ABCDEF$%@#!?><|{}[]FRAUDSCAMFAKEREALBLOCKSCANVERIFY'.split('');
const SCRAMBLE_CHARS = 'ABCDEF0123456789!@#$%^&*<>[]{}|\\/?';

// ─── FallingLetters ────────────────────────────────────────────
function FallingLetters({ paused = false }) {
  const canvasRef = useRef(null);
  const pausedRef = useRef(paused);
  useEffect(() => { pausedRef.current = paused; }, [paused]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const FS = 13, FPS = 30, IV = 1000 / FPS;
    let cols, drops, animId, last = 0;

    const init = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      cols = Math.floor(canvas.width / FS);
      drops = Array.from({ length: cols }, () => ({
        y:      Math.random() * -60,
        speed:  pausedRef.current ? 0.8 + Math.random() * 1.5 : 0.3 + Math.random() * 0.85,
        alpha:  0.12 + Math.random() * 0.5,
        bright: Math.random() > 0.72,
      }));
    };
    init();

    const draw = (ts) => {
      if (ts - last < IV) { animId = requestAnimationFrame(draw); return; }
      last = ts;
      const speedMult = pausedRef.current ? 2.5 : 1;
      ctx.fillStyle = 'rgba(0,0,0,0.055)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      drops.forEach((d, i) => {
        const ch = RAIN_CHARS[Math.floor(Math.random() * RAIN_CHARS.length)];
        ctx.font = `${FS}px 'Courier New', monospace`;
        if (d.bright) {
          ctx.fillStyle = `rgba(167,243,208,${d.alpha})`;
          ctx.shadowColor = '#10B981'; ctx.shadowBlur = pausedRef.current ? 14 : 8;
        } else {
          ctx.fillStyle = `rgba(16,185,129,${d.alpha * 0.65})`;
          ctx.shadowBlur = 0;
        }
        ctx.fillText(ch, i * FS, d.y * FS);
        ctx.shadowBlur = 0;
        d.y += d.speed * speedMult;
        if (d.y * FS > canvas.height && Math.random() > 0.975) {
          d.y = Math.random() * -20;
          d.speed = 0.3 + Math.random() * 0.85;
          d.alpha = 0.12 + Math.random() * 0.5;
          d.bright = Math.random() > 0.72;
        }
      });
      animId = requestAnimationFrame(draw);
    };
    animId = requestAnimationFrame(draw);
    const onResize = () => { ctx.clearRect(0, 0, canvas.width, canvas.height); init(); };
    window.addEventListener('resize', onResize);
    return () => { cancelAnimationFrame(animId); window.removeEventListener('resize', onResize); };
  }, []);

  return (
    <canvas ref={canvasRef} style={{
      position: 'fixed', inset: 0, width: '100%', height: '100%',
      pointerEvents: 'none', zIndex: 0, opacity: paused ? 0.75 : 0.48,
      transition: 'opacity 0.4s',
    }} />
  );
}

// ─── Neural Laser Scan Transition ─────────────────────────────
// CRT collapse → green laser sweep + circuit traces + particles → CRT expand
function NeuralScanOverlay({ isVisible, onMidpoint, onDone }) {
  const canvasRef  = useRef(null);
  const activeRef  = useRef(false);

  useEffect(() => {
    if (!isVisible) { activeRef.current = false; return; }
    activeRef.current = true;
    injectCSS();

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width  = window.innerWidth;
    canvas.height = window.innerHeight;
    const W = canvas.width, H = canvas.height;

    // Pre-compute circuit branch data (stable per transition)
    const BRANCHES = Array.from({ length: 24 }, (_, i) => ({
      x:      (i / 24) * W * 0.9 + W * 0.05,
      branchY: (0.1 + Math.random() * 0.8) * H,
      len:    25 + Math.random() * 70,
      dir:    Math.random() > 0.5 ? 1 : -1,
      thick:  Math.random() > 0.7,
    }));

    // Pre-compute burst particles
    const PARTICLES = Array.from({ length: 80 }, () => ({
      angle: Math.random() * Math.PI * 2,
      speed: 2 + Math.random() * 5,
      size:  0.8 + Math.random() * 2.8,
      decay: 0.55 + Math.random() * 0.45,
      col:   Math.random() > 0.65 ? '#A7F3D0' : '#10B981',
    }));

    const HEX = '0123456789ABCDEF';
    const rh = () => HEX[Math.floor(Math.random() * HEX.length)];

    const DURATION   = 1150; // ms
    const MID_FRAC   = 0.48;  // fraction where view swaps
    let startTime    = null;
    let midFired     = false;
    let rafId;

    const draw = (ts) => {
      if (!activeRef.current) return;
      if (!startTime) startTime = ts;
      const t = Math.min((ts - startTime) / DURATION, 1.0);

      ctx.clearRect(0, 0, W, H);

      // ── PHASE 1: CRT collapse (t 0 → 0.30) ──────────────────
      if (t < 0.32) {
        const p    = t / 0.32;
        const ease = p * p;
        const barH = (H / 2) * ease;

        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, W, barH);
        ctx.fillRect(0, H - barH, W, barH);

        // Glow at the pinch points
        [[barH - 1], [H - barH]].forEach(([y]) => {
          if (y < 2) return;
          const g = ctx.createLinearGradient(0, y - 10, 0, y + 10);
          g.addColorStop(0,   'rgba(16,185,129,0)');
          g.addColorStop(0.5, `rgba(52,211,153,${ease * 0.85})`);
          g.addColorStop(1,   'rgba(16,185,129,0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, y - 10, W, 20);
        });

        // Horizontal scanline glitch inside the visible band
        const visTop = barH, visBot = H - barH, visH = visBot - visTop;
        if (visH > 10 && ease > 0.3) {
          for (let i = 0; i < 6; i++) {
            const gy = visTop + Math.random() * visH;
            const gw = 40 + Math.random() * 200;
            const gx = Math.random() * (W - gw);
            ctx.fillStyle = `rgba(16,185,129,${Math.random() * 0.08})`;
            ctx.fillRect(gx, gy, gw, 1 + Math.random() * 3);
          }
        }
      }

      // ── PHASE 2: Laser sweep (t 0.24 → 0.68) ────────────────
      if (t >= 0.22 && t < 0.70) {
        const p    = (t - 0.22) / 0.48;
        const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        const lx   = ease * (W + 20);

        // Full black veil (screen fully collapsed)
        ctx.fillStyle = 'rgba(0,0,0,0.97)';
        ctx.fillRect(0, 0, W, H);

        // Fire midpoint swap
        if (!midFired && p >= MID_FRAC / 0.48 * 0.48) {
          if (ease >= MID_FRAC) { midFired = true; onMidpoint?.(); }
        }

        // ── Laser beam ──
        const lg = ctx.createLinearGradient(Math.max(0, lx - 140), 0, lx + 12, 0);
        lg.addColorStop(0,    'rgba(16,185,129,0)');
        lg.addColorStop(0.55, 'rgba(16,185,129,0.35)');
        lg.addColorStop(0.82, 'rgba(52,211,153,0.85)');
        lg.addColorStop(0.95, 'rgba(180,255,230,1)');
        lg.addColorStop(1,    'rgba(255,255,255,1)');
        ctx.fillStyle = lg;
        ctx.fillRect(0, H / 2 - 1.5, lx + 12, 3);

        // Glow bloom around beam
        const halo = ctx.createLinearGradient(Math.max(0, lx - 100), 0, lx + 8, 0);
        halo.addColorStop(0, 'rgba(16,185,129,0)');
        halo.addColorStop(1, 'rgba(16,185,129,0.10)');
        ctx.fillStyle = halo;
        ctx.fillRect(0, H / 2 - 50, lx + 8, 100);

        // ── Circuit traces from beam ──
        ctx.lineWidth = 1;
        BRANCHES.forEach((br) => {
          if (br.x > lx) return;
          const lag  = Math.max(0, (lx - br.x) / (W * 0.18));
          const ap   = Math.min(1, lag);
          const alpha = ap * (br.thick ? 0.55 : 0.38);
          if (alpha < 0.04) return;

          ctx.strokeStyle = `rgba(16,185,129,${alpha})`;
          ctx.lineWidth   = br.thick ? 1.5 : 1;
          const midY      = H / 2;
          const yd        = br.branchY - midY;
          const legH      = Math.min(Math.abs(yd) * ap, Math.abs(yd));
          const hLeg      = Math.min(br.len * Math.max(0, ap - 0.5) * 2, br.len);

          ctx.beginPath();
          ctx.moveTo(br.x, midY);
          ctx.lineTo(br.x, midY + Math.sign(yd) * legH);
          if (hLeg > 0) ctx.lineTo(br.x + br.dir * hLeg, midY + Math.sign(yd) * legH);
          ctx.stroke();

          if (hLeg >= br.len * 0.85) {
            ctx.fillStyle = `rgba(52,211,153,${alpha * 1.6})`;
            ctx.beginPath();
            ctx.arc(br.x + br.dir * br.len, midY + Math.sign(yd) * Math.abs(yd), 2.5, 0, Math.PI * 2);
            ctx.fill();
            // Small horizontal tick at node
            ctx.strokeStyle = `rgba(52,211,153,${alpha})`;
            ctx.lineWidth   = 1;
            ctx.beginPath();
            ctx.moveTo(br.x + br.dir * br.len,       midY + Math.sign(yd) * Math.abs(yd));
            ctx.lineTo(br.x + br.dir * (br.len + 8), midY + Math.sign(yd) * Math.abs(yd));
            ctx.stroke();
          }
        });

        // ── Particle burst from laser tip ──
        const burst = Math.sin(p * Math.PI);
        if (burst > 0.05) {
          ctx.save();
          ctx.translate(lx, H / 2);
          PARTICLES.forEach((par) => {
            const dist  = par.speed * 30 * burst * par.decay;
            const px    = Math.cos(par.angle) * dist;
            const py    = Math.sin(par.angle) * dist * 0.55; // flatten vertically
            const alpha = burst * 0.85 * par.decay;
            ctx.globalAlpha = alpha;
            ctx.fillStyle   = par.col;
            ctx.beginPath();
            ctx.arc(px, py, par.size * burst, 0, Math.PI * 2);
            ctx.fill();
          });
          ctx.restore();
          ctx.globalAlpha = 1;

          // Tip bright flare
          const flare = ctx.createRadialGradient(lx, H / 2, 0, lx, H / 2, 22 * burst);
          flare.addColorStop(0,   `rgba(255,255,255,${burst * 0.9})`);
          flare.addColorStop(0.4, `rgba(52,211,153,${burst * 0.5})`);
          flare.addColorStop(1,    'rgba(16,185,129,0)');
          ctx.fillStyle = flare;
          ctx.beginPath();
          ctx.ellipse(lx, H / 2, 22 * burst, 14 * burst, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // ── Hex rain behind the laser trail ──
        ctx.font = '10px Courier New';
        for (let x = 0; x < lx - 20; x += 30) {
          const row = Math.floor(Math.random() * 2);
          const sy  = H / 2 + (row === 0 ? -1 : 1) * (14 + Math.floor(Math.random() * 30));
          ctx.fillStyle = `rgba(16,185,129,${0.12 + Math.random() * 0.2})`;
          ctx.fillText(rh() + rh() + rh(), x, sy);
        }
      }

      // ── PHASE 3: CRT expand (t 0.65 → 1.0) ──────────────────
      if (t >= 0.64) {
        const p    = (t - 0.64) / 0.36;
        const ease = 1 - Math.pow(1 - p, 3);
        const barH = (H / 2) * (1 - ease);

        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, W, barH + 1);
        ctx.fillRect(0, H - barH - 1, W, barH + 1);

        [[barH], [H - barH]].forEach(([y]) => {
          if (y < 1) return;
          const a = (1 - ease) * 0.55;
          const g = ctx.createLinearGradient(0, y - 12, 0, y + 12);
          g.addColorStop(0,   'rgba(16,185,129,0)');
          g.addColorStop(0.5, `rgba(52,211,153,${a})`);
          g.addColorStop(1,   'rgba(16,185,129,0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, y - 12, W, 24);
        });

        // Scanlines over newly revealed content
        const sa = (1 - ease) * 0.13;
        for (let y = barH; y < H - barH; y += 3) {
          ctx.fillStyle = `rgba(0,0,0,${sa})`;
          ctx.fillRect(0, y, W, 1);
        }

        // RGB chromatic split fading
        const cAmt = (1 - ease) * 3;
        if (cAmt > 0.5) {
          for (let i = 0; i < 5; i++) {
            if (Math.random() > 0.4) continue;
            const gy = barH + Math.random() * (H - 2 * barH);
            const gh = 1 + Math.random() * 4;
            ctx.fillStyle = `rgba(255,0,80,${(1 - ease) * 0.07})`;
            ctx.fillRect(cAmt, gy, W, gh);
            ctx.fillStyle = `rgba(0,255,220,${(1 - ease) * 0.07})`;
            ctx.fillRect(-cAmt, gy + gh, W, gh);
          }
        }
      }

      if (t < 1) {
        rafId = requestAnimationFrame(draw);
      } else {
        ctx.clearRect(0, 0, W, H);
        onDone?.();
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(rafId); };
  }, [isVisible]);

  if (!isVisible) return null;
  return (
    <canvas ref={canvasRef} style={{
      position: 'fixed', inset: 0, zIndex: 200,
      pointerEvents: 'none', width: '100%', height: '100%',
    }} />
  );
}

// ─── TextScramble hook ─────────────────────────────────────────
function useScramble(target) {
  const [text, setText] = useState(target);
  const rafRef = useRef(null);

  const scramble = () => {
    let iter = 0;
    const total = target.length;
    cancelAnimationFrame(rafRef.current);
    const tick = () => {
      setText(
        target.split('').map((ch, i) => {
          if (ch === ' ') return ' ';
          if (i < iter) return target[i];
          return SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
        }).join('')
      );
      iter += 0.55;
      if (iter < total) rafRef.current = requestAnimationFrame(tick);
      else setText(target);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);
  return [text, scramble];
}

// ─── CyberSwitchBtn ────────────────────────────────────────────
function CyberSwitchBtn({ label, cta, onClick }) {
  const [display, scramble] = useScramble(cta);
  const [active, setActive] = useState(false);

  const handleClick = () => {
    setActive(true);
    scramble();
    setTimeout(() => { onClick(); setActive(false); }, 120);
  };

  return (
    <p className="text-center text-[12px] text-muted mt-6 select-none">
      {label}{' '}
      <button
        type="button"
        onClick={handleClick}
        onMouseEnter={scramble}
        className="relative font-bold transition-colors duration-200 focus:outline-none"
        style={{
          fontFamily: 'monospace',
          color: active ? '#34D399' : '#fff',
          textShadow: active ? '0 0 12px #10B981' : 'none',
          letterSpacing: '0.03em',
        }}
      >
        {display}
        {/* Underline sweep */}
        <span style={{
          position: 'absolute', bottom: -1, left: 0, height: 1,
          width: active ? '100%' : '0%',
          background: 'linear-gradient(90deg, transparent, #10B981, transparent)',
          transition: 'width 0.3s',
        }} />
      </button>
    </p>
  );
}

// ─── AuthShell ─────────────────────────────────────────────────
function AuthShell({ children, side = 'right', surging = false }) {
  return (
    <div className="min-h-screen w-full flex bg-black relative overflow-hidden">
      <FallingLetters paused={surging} />
      <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 1 }}>
        <div className="absolute inset-0" style={{
          background:
            'radial-gradient(60% 60% at 30% 30%, rgba(16,185,129,0.09), transparent 60%),' +
            'radial-gradient(60% 60% at 70% 70%, rgba(16,185,129,0.07), transparent 60%)',
        }} />
      </div>

      <div
        className="flex w-full max-w-[1280px] mx-auto my-6 rounded-[28px] overflow-hidden border border-[#10B981]/40 relative z-10"
        style={{
          backdropFilter: 'blur(2px)', WebkitBackdropFilter: 'blur(2px)',
          animation: surging ? 'fs-border-surge 1.1s ease-in-out' : 'none',
          boxShadow: '0 0 60px -10px rgba(16,185,129,0.35), inset 0 0 30px rgba(16,185,129,0.05)',
        }}
      >
        {/* Brand pane */}
        <motion.div
          className={`hidden md:flex flex-col justify-between p-10 w-[45%] relative ${side === 'left' ? 'order-2' : 'order-1'}`}
          style={{ background: 'linear-gradient(135deg, rgba(6,95,70,0.55) 0%, rgba(6,78,59,0.30) 50%, rgba(16,185,129,0.10) 100%)' }}
          animate={{ rotateY: surging ? [0, -4, 3, 0] : 0 }}
          transition={{ duration: 0.6 }}
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl flex items-center justify-center bg-white"
              style={{ boxShadow: '0 0 24px rgba(16,185,129,0.45)' }}>
              <Shield size={22} className="text-black" strokeWidth={2.4} />
            </div>
            <div>
              <p className="text-[22px] font-bold text-white tracking-tight leading-none">FraudShield</p>
              <p className="text-[10px] text-accent-light uppercase tracking-[0.24em] font-bold mt-1">AI · INDIA</p>
            </div>
          </div>

          <div>
            <h2 className="text-[38px] font-bold text-white leading-[1.05] tracking-tight">
              The national fraud<br />command centre.
            </h2>
            <p className="text-[14px] text-muted mt-4 max-w-md leading-relaxed">
              Live fraud network, citizen scam-shield chatbot, and a real-time geospatial dashboard — all on one platform.
            </p>
            <div className="grid grid-cols-2 gap-3 mt-8 max-w-md">
              {FEATURES.map(({ Icon, title, sub, accent }) => (
                <div key={title}
                  className="relative p-4 rounded-2xl border border-white/10 bg-black/60 overflow-hidden text-center">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-3 mx-auto"
                    style={{ backgroundColor: `${accent}1A`, border: `1px solid ${accent}55`, boxShadow: `0 0 14px ${accent}66` }}>
                    <Icon size={20} style={{ color: accent }} strokeWidth={2.4} />
                  </div>
                  <p className="text-[14px] text-white font-bold leading-tight">{title}</p>
                  <p className="mt-1.5 text-[10px] text-accent-light uppercase tracking-[0.18em] font-bold">{sub}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent-light opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-accent-light" />
            </span>
            <span className="text-white uppercase tracking-widest font-bold text-[10px]">Live · 24x7 ingestion across India</span>
          </div>
        </motion.div>

        {/* Form pane */}
        <div className={`flex-1 bg-[#050505] p-10 ${side === 'left' ? 'order-1' : 'order-2'}`}>
          {children}
        </div>
      </div>
    </div>
  );
}

// ─── Field ─────────────────────────────────────────────────────
function Field({ icon: Icon, label, type = 'text', value, onChange, placeholder, autoComplete, name }) {
  const [show, setShow] = useState(false);
  const isPwd = type === 'password';
  return (
    <div className="space-y-1.5">
      <label className="text-[10px] text-white uppercase tracking-[0.18em] font-bold">{label}</label>
      <div className="flex items-center gap-2.5 bg-black border border-white/10 rounded-xl px-4 py-3 focus-within:border-accent focus-within:ring-1 focus-within:ring-accent/40 transition-all">
        <Icon size={16} className="text-muted shrink-0" />
        <input
          type={isPwd && show ? 'text' : type}
          name={name} value={value} onChange={onChange}
          placeholder={placeholder} autoComplete={autoComplete}
          className="flex-1 bg-transparent text-[14px] text-white placeholder:text-dim outline-none font-medium"
        />
        {isPwd && (
          <button type="button" onClick={() => setShow(s => !s)} className="text-muted hover:text-accent-light transition-colors">
            {show ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Auth Button ───────────────────────────────────────────────
function AuthButton({ loading, text, loadingText }) {
  const [display, setDisplay] = useState(loadingText);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';

  useEffect(() => {
    if (!loading) return;
    let iter = 0;
    const interval = setInterval(() => {
      setDisplay(
        loadingText.split('').map((ch, i) => {
          if (ch === ' ') return ' ';
          if (i < iter) return loadingText[i];
          return chars[Math.floor(Math.random() * chars.length)];
        }).join('')
      );
      iter += 1/3; // Speed of decoding
    }, 30);
    return () => clearInterval(interval);
  }, [loading, loadingText]);

  return (
    <button type="submit" disabled={loading}
      className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold uppercase tracking-wider text-[13px] transition-all relative overflow-hidden"
      style={{ 
        background: loading ? '#050505' : '#fff', 
        color: loading ? '#10B981' : '#000',
        border: loading ? '1px solid #10B981' : 'none',
        boxShadow: loading ? '0 0 30px rgba(16,185,129,0.2) inset' : '0 0 22px rgba(16,185,129,0.45), 0 0 0 1px rgba(16,185,129,0.45)' 
      }}>
      {loading ? (
        <span className="font-mono tracking-[0.15em] flex items-center gap-2">
           <Loader2 size={16} className="animate-spin text-[#10B981]" />
           {display}
        </span>
      ) : (
        <>{text} <ArrowRight size={15} /></>
      )}
      
      {/* Loading Scan Overlay */}
      {loading && (
        <motion.div 
          className="absolute inset-0 bg-[#10B981]/10"
          initial={{ x: '-100%' }}
          animate={{ x: '100%' }}
          transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
        />
      )}
    </button>
  );
}

// ─── Login form ─────────────────────────────────────────────────
function LoginForm({ onAuth, onSwitch }) {
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [error, setError]       = useState(null);
  const [loading, setLoading]   = useState(false);

  const handle = async (e) => {
    e.preventDefault(); setError(null); setLoading(true);
    try {
      const res = await axios.post(`${API_BASE}/auth/login`, { email, password });
      onAuth?.(res.data.user, res.data.token, res.data.auth_backend);
    } catch (err) {
      setError(err.response?.data?.detail || 'Login failed. Check your credentials.');
    } finally { setLoading(false); }
  };

  return (
    <div className="max-w-md mx-auto w-full h-full flex flex-col justify-center">
      <div className="mb-8">
        <p className="text-[10px] uppercase tracking-[0.22em] font-bold text-accent-light mb-2 font-mono">
          {'> ACCESS_PORTAL'}
        </p>
        <h1 className="text-[32px] font-bold text-white tracking-tight leading-none">Welcome back</h1>
        <p className="text-[13px] text-muted mt-3">Sign in to the FraudShield command centre.</p>
      </div>
      <form onSubmit={handle} className="space-y-4">
        <Field icon={Mail} label="Email" type="email" name="email"
          value={email} onChange={e => setEmail(e.target.value)}
          placeholder="you@fraudshield.in" autoComplete="email" />
        <Field icon={Lock} label="Password" type="password" name="password"
          value={password} onChange={e => setPassword(e.target.value)}
          placeholder="••••••••" autoComplete="current-password" />
        <AnimatePresence>
          {error && (
            <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="flex items-start gap-2 p-3 rounded-xl bg-[#10B981]/10 border border-[#10B981]/40 text-accent-light text-[12px] font-semibold">
              <AlertTriangle size={14} className="shrink-0 mt-0.5" /><span>{error}</span>
            </motion.div>
          )}
        </AnimatePresence>
        <AuthButton loading={loading} text="Sign In" loadingText="AUTHENTICATING..." />
      </form>
      <CyberSwitchBtn label="New here?" cta="Create an analyst account" onClick={onSwitch} />
    </div>
  );
}

// ─── Signup form ────────────────────────────────────────────────
function SignupForm({ onAuth, onSwitch }) {
  const [form, setForm]   = useState({ name: '', email: '', phone: '', password: '', confirm: '' });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));

  const phoneOk = !form.phone || /^(?:\+?91[\s-]?|0)?[6-9]\d{9}$/.test(form.phone);
  const pwRules = useMemo(() => ([
    { ok: form.password.length >= 6,                                    label: '6+ chars' },
    { ok: /[A-Za-z]/.test(form.password),                               label: 'a letter' },
    { ok: /[0-9]/.test(form.password),                                  label: 'a number' },
    { ok: form.password === form.confirm && form.password.length > 0,   label: 'match' },
  ]), [form]);

  const handle = async (e) => {
    e.preventDefault(); setError(null);
    if (!phoneOk) { setError('Please enter a valid 10-digit Indian mobile number.'); return; }
    if (form.password !== form.confirm) { setError('Passwords do not match.'); return; }
    setLoading(true);
    try {
      const res = await axios.post(`${API_BASE}/auth/signup`, {
        name: form.name, email: form.email, phone: form.phone, password: form.password, role: 'analyst',
      });
      onAuth?.(res.data.user, res.data.token, res.data.auth_backend);
    } catch (err) {
      setError(err.response?.data?.detail || 'Signup failed.');
    } finally { setLoading(false); }
  };

  return (
    <div className="max-w-md mx-auto w-full h-full flex flex-col justify-center">
      <div className="mb-6">
        <p className="text-[10px] uppercase tracking-[0.22em] font-bold text-accent-light mb-2 font-mono">
          {'> NEW_IDENTITY_PROTOCOL'}
        </p>
        <h1 className="text-[32px] font-bold text-white tracking-tight leading-none">Create an account</h1>
        <p className="text-[13px] text-muted mt-3">Set up your FraudShield analyst access in seconds.</p>
      </div>
      <form onSubmit={handle} className="space-y-3.5">
        <Field icon={User} label="Full name" name="name" value={form.name} onChange={set('name')} placeholder="e.g. Riya Sharma" autoComplete="name" />
        <Field icon={Mail} label="Email" type="email" name="email" value={form.email} onChange={set('email')} placeholder="you@fraudshield.in" autoComplete="email" />
        <Field icon={Phone} label="Phone number" type="tel" name="phone" value={form.phone} onChange={set('phone')} placeholder="+91 98765 43210" autoComplete="tel" />
        {form.phone && !phoneOk && <p className="text-[11px] text-accent-light font-semibold -mt-2 ml-1">Must be a valid 10-digit Indian mobile number.</p>}
        <Field icon={Lock} label="Password" type="password" name="password" value={form.password} onChange={set('password')} placeholder="Min 6 chars" autoComplete="new-password" />
        <Field icon={Lock} label="Confirm password" type="password" name="confirm" value={form.confirm} onChange={set('confirm')} placeholder="Re-type password" autoComplete="new-password" />
        <div className="grid grid-cols-4 gap-1">
          {pwRules.map(r => (
            <div key={r.label} className="flex items-center gap-1 text-[10px] font-mono"
              style={{ color: r.ok ? '#10B981' : '#4B5563' }}>
              {r.ok ? <Check size={9} /> : <XIcon size={9} />}
              <span>{r.label}</span>
            </div>
          ))}
        </div>
        <AnimatePresence>
          {error && (
            <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="flex items-start gap-2 p-3 rounded-xl bg-[#10B981]/10 border border-[#10B981]/40 text-accent-light text-[12px] font-semibold">
              <AlertTriangle size={14} className="shrink-0 mt-0.5" /><span>{error}</span>
            </motion.div>
          )}
        </AnimatePresence>
        <AuthButton loading={loading} text="Create Account" loadingText="REGISTERING..." />
      </form>
      <CyberSwitchBtn label="Already have an account?" cta="Sign in instead" onClick={onSwitch} />
    </div>
  );
}

// ─── AuthRoot — orchestrates the full cyber switch ──────────────
function AuthRoot({ initialView, onAuth, onSwitchToSignup, onSwitchToLogin }) {
  const [view,         setView]         = useState(initialView);
  const [transitioning, setTransitioning] = useState(false);
  const [showOverlay,  setShowOverlay]  = useState(false);
  const [surging,      setSurging]      = useState(false);
  const [animKey,      setAnimKey]      = useState(0);
  const pendingRef = useRef(null);

  const triggerSwitch = (next) => {
    if (transitioning) return;
    pendingRef.current = next;
    setTransitioning(true);
    setSurging(true);
    // slight delay so the border surge is visible before overlay
    setTimeout(() => setShowOverlay(true), 60);
    if (next === 'signup') onSwitchToSignup?.();
    else onSwitchToLogin?.();
  };

  const handleMidpoint = () => {
    if (pendingRef.current) setView(pendingRef.current);
    setAnimKey(k => k + 1);
  };

  const handleDone = () => {
    setShowOverlay(false);
    setSurging(false);
    setTransitioning(false);
    pendingRef.current = null;
  };

  const side = view === 'login' ? 'right' : 'left';

  return (
    <>
      <NeuralScanOverlay
        isVisible={showOverlay}
        onMidpoint={handleMidpoint}
        onDone={handleDone}
      />

      <AuthShell side={side} surging={surging}>
        <AnimatePresence mode="wait">
          <motion.div
            key={view + '-' + animKey}
            initial={{ opacity: 0, scaleY: 0.92, filter: 'brightness(2.5) blur(5px)' }}
            animate={{ opacity: 1, scaleY: 1,    filter: 'brightness(1) blur(0px)' }}
            exit={{   opacity: 0, scaleY: 0.92,  filter: 'brightness(2.5) blur(5px)' }}
            transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
            style={{ height: '100%', transformOrigin: 'center center' }}
          >
            {view === 'login'
              ? <LoginForm  onAuth={onAuth} onSwitch={() => triggerSwitch('signup')} />
              : <SignupForm onAuth={onAuth} onSwitch={() => triggerSwitch('login')} />
            }
          </motion.div>
        </AnimatePresence>
      </AuthShell>
    </>
  );
}

// ─── Public exports (same API as before — App.jsx unchanged) ───
export function Login({ onAuth, onSwitchToSignup }) {
  return <AuthRoot initialView="login"  onAuth={onAuth} onSwitchToSignup={onSwitchToSignup} />;
}
export function Signup({ onAuth, onSwitchToLogin }) {
  return <AuthRoot initialView="signup" onAuth={onAuth} onSwitchToLogin={onSwitchToLogin} />;
}
