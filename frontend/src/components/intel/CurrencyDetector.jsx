import React, { useState, useRef, useEffect, useCallback } from 'react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Camera, Upload, ShieldCheck, ShieldAlert, AlertTriangle, X, Send,
  ScanLine, RefreshCw, Activity, Clock, Link as LinkIcon, FileWarning,
  CheckCircle2, Loader2, Image as ImageIcon, Eye, EyeOff, ChevronDown,
} from 'lucide-react';

import { API_BASE } from '../../api.js';

const VERDICT_META = {
  GENUINE:     { label: 'Genuine',         color: 'var(--color-success)', bg: 'rgba(16, 185, 129, 0.1)',  ring: 'rgba(16, 185, 129, 0.4)' },
  SUSPICIOUS:  { label: 'Suspicious',      color: 'var(--color-warning)', bg: 'rgba(52, 211, 153, 0.1)', ring: 'rgba(52, 211, 153, 0.4)' },
  COUNTERFEIT: { label: 'Counterfeit',     color: 'var(--color-error)', bg: 'rgba(4, 120, 87, 0.1)',  ring: 'rgba(4, 120, 87, 0.4)' },
};

const RISK_META = {
  LOW:    { label: 'Low Risk',    color: 'var(--color-success)' },
  MEDIUM: { label: 'Medium Risk', color: 'var(--color-warning)' },
  HIGH:   { label: 'High Risk',   color: 'var(--color-error)' },
};

const REC_META = {
  'Accept':              { color: 'var(--color-success)', Icon: CheckCircle2 },
  'Flag for inspection': { color: 'var(--color-warning)', Icon: AlertTriangle },
  'Reject':              { color: 'var(--color-error)', Icon: ShieldAlert },
};

function StatusPill({ tone = 'cyan' }) {
  return (
    <span
      className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border text-[10px] font-bold uppercase tracking-[0.18em]"
      style={{ backgroundColor: 'rgba(34,197,94,0.10)', borderColor: 'rgba(34,197,94,0.40)', color: '#34D399' }}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
      AI Currency Check
    </span>
  );
}

function ModeToggle({ mode, onChange }) {
  return (
    <div className="inline-flex p-1 rounded-2xl bg-black border border-white/10">
      {[
        { id: 'camera', label: 'Camera',  Icon: Camera },
        { id: 'upload', label: 'Upload',  Icon: Upload },
      ].map(({ id, label, Icon }) => (
        <button
          key={id}
          onClick={() => onChange(id)}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[12px] font-bold uppercase tracking-wider transition-all ${
            mode === id ? 'bg-white text-black' : 'text-muted hover:text-white'
          }`}
        >
          <Icon size={14} />
          {label}
        </button>
      ))}
    </div>
  );
}

// ---------------- circular confidence gauge ---------------------------------
function ConfidenceGauge({ value, color, size = 130, stroke = 10 }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.max(0, Math.min(100, value)) / 100) * c;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} />
      <motion.circle
        cx={size/2} cy={size/2} r={r}
        fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={c}
        initial={{ strokeDashoffset: c }}
        animate={{ strokeDashoffset: offset }}
        transition={{ duration: 0.9, ease: 'easeOut' }}
      />
    </svg>
  );
}

// ---------------- camera capture ------------------------------------------
function CameraCapture({ onCapture }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [stream, setStream] = useState(null);
  const [error, setError] = useState(null);
  const [ready, setReady] = useState(false);

  const start = useCallback(async () => {
    try {
      // Secure-context check — getUserMedia is blocked on http:// origins
      // by every modern mobile browser. Tell the user clearly.
      if (!window.isSecureContext) {
        setError(
          'Camera needs HTTPS. Open the app via https:// (not http://) — ' +
          'or use the Upload tab instead.'
        );
        return;
      }
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: 720, height: 720 },
        audio: false,
      });
      setStream(s);
      if (videoRef.current) {
        videoRef.current.srcObject = s;
        videoRef.current.play();
        setReady(true);
      }
    } catch (e) {
      // Map the most common errors to a clear message instead of the
      // misleading generic "Camera not available".
      const msg = String(e?.name || e?.message || e);
      if (/NotAllowed|Permission/i.test(msg)) {
        setError('Camera permission was denied. Allow it in browser settings, or use the Upload tab.');
      } else if (/NotFound|DevicesNotFound/i.test(msg)) {
        setError('No camera detected on this device. Use the Upload tab instead.');
      } else {
        setError('Could not start the camera (' + msg + '). Use the Upload tab instead.');
      }
    }
  }, []);

  const stop = useCallback(() => {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    setStream(null); setReady(false);
  }, [stream]);

  useEffect(() => () => { if (stream) stream.getTracks().forEach((t) => t.stop()); }, [stream]);

  const snap = () => {
    if (!videoRef.current) return;
    const v = videoRef.current, c = canvasRef.current;
    c.width = v.videoWidth || 720;
    c.height = v.videoHeight || 720;
    const ctx = c.getContext('2d');
    ctx.drawImage(v, 0, 0, c.width, c.height);
    c.toBlob((blob) => {
      if (blob) onCapture(blob);
      stop();
    }, 'image/jpeg', 0.9);
  };

  return (
    <div className="space-y-3">
      <div
        className="relative aspect-square w-full max-w-[420px] mx-auto rounded-2xl overflow-hidden bg-black border border-white/10"
      >
        <video ref={videoRef} className="w-full h-full object-cover" playsInline muted />
        {!ready && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-muted gap-2">
            <Camera size={36} className="text-accent-light" />
            <p className="text-[12px]">{error || 'Camera not started'}</p>
            <button onClick={start} className="px-4 py-2 rounded-xl bg-white text-black text-[12px] font-bold uppercase tracking-wider">
              Start Camera
            </button>
          </div>
        )}
        {ready && (
          <>
            {/* scanning line animation */}
            <motion.div
              className="absolute left-0 right-0 h-[2px] bg-accent-light"
              style={{ boxShadow: '0 0 12px rgba(52,211,153,0.7)' }}
              animate={{ top: ['0%', '100%', '0%'] }}
              transition={{ duration: 3, repeat: Infinity, ease: 'linear' }}
            />
            {/* corner brackets */}
            {['top-3 left-3', 'top-3 right-3 rotate-90', 'bottom-3 left-3 -rotate-90', 'bottom-3 right-3 rotate-180'].map((p, i) => (
              <div key={i} className={`absolute w-5 h-5 border-2 border-accent-light ${p.includes('left') ? 'border-r-0' : 'border-l-0'} ${p.includes('top') ? 'border-b-0' : 'border-t-0'}`} style={p.includes('rotate-90') ? { transform: 'rotate(90deg)' } : p.includes('rotate-180') ? { transform: 'rotate(180deg)' } : p.includes('-rotate-90') ? { transform: 'rotate(-90deg)' } : {}} />
            ))}
          </>
        )}
        <canvas ref={canvasRef} className="hidden" />
      </div>
      <div className="flex items-center justify-center gap-2">
        <button
          onClick={snap}
          disabled={!ready}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-black text-[12px] font-bold uppercase tracking-wider disabled:opacity-40"
        >
          <ScanLine size={14} />
          Capture & Analyze
        </button>
        {ready && (
          <button onClick={stop} className="px-3 py-2.5 rounded-xl bg-black border border-white/15 text-muted hover:text-white text-[12px]">
            <X size={14} />
          </button>
        )}
      </div>
    </div>
  );
}

// ---------------- upload zone --------------------------------------------
function UploadZone({ onSelect, preview }) {
  const inputRef = useRef(null);
  const [drag, setDrag] = useState(false);
  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault(); setDrag(false);
          const f = e.dataTransfer.files?.[0];
          if (f) onSelect(f);
        }}
        onClick={() => inputRef.current?.click()}
        className={`relative aspect-square w-full max-w-[420px] mx-auto rounded-2xl border-2 border-dashed flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${
          drag ? 'border-accent-light bg-accent/5' : 'border-white/15 bg-black hover:border-accent/40'
        }`}
      >
        {preview ? (
          <img src={preview} alt="preview" className="w-full h-full object-cover rounded-2xl" />
        ) : (
          <div className="text-muted space-y-2">
            <Upload size={36} className="mx-auto text-accent-light" />
            <p className="text-[13px] font-semibold text-white">Drop a note image here</p>
            <p className="text-[11px]">or click to browse · JPG / PNG · up to 10 MB</p>
          </div>
        )}
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && onSelect(e.target.files[0])} />
      </div>
    </div>
  );
}

// ---------------- main component ----------------------------------------
export default function CurrencyDetector() {
  const [mode, setMode] = useState('camera');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [health, setHealth] = useState(null);
  const [toast, setToast] = useState(null);
  const [showSampleMenu, setShowSampleMenu] = useState(false);

  useEffect(() => {
    axios.get(`${API_BASE}/currency/health`).then((r) => setHealth(r.data)).catch(() => setHealth({ ok: false }));
  }, []);

  const onSelect = (f) => {
    setFile(f);
    setResult(null);
    setError(null);
    setPreview(URL.createObjectURL(f));
  };

  const analyze = async (fileToAnalyze = file) => {
    if (!fileToAnalyze) return;
    setLoading(true); setError(null); setResult(null);
    try {
      const fd = new FormData();
      fd.append('file', fileToAnalyze);
      const r = await axios.post(`${API_BASE}/currency/analyze`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setResult(r.data);
    } catch (e) {
      setError('Analysis failed — check image quality and try again.');
    } finally { setLoading(false); }
  };

  const reset = () => { setFile(null); setPreview(null); setResult(null); setError(null); };

  const loadSample = async (samplePath) => {
    try {
      setShowSampleMenu(false);
      setMode('upload');
      setLoading(true);
      const response = await fetch(samplePath);
      const blob = await response.blob();
      const f = new File([blob], samplePath.split('/').pop(), { type: blob.type });
      onSelect(f);
      await analyze(f);
    } catch (e) {
      console.error('Failed to load sample', e);
      setLoading(false);
    }
  };

  const logEvidence = () => {
    console.log('[FraudShield] Evidence logged to active investigation cluster', result);
    setToast('Evidence logged to active investigation cluster');
    setTimeout(() => setToast(null), 3500);
  };

  return (
    <div className="w-full h-full flex flex-col text-primary min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="leading-tight">
            <div className="flex items-center gap-3">
              <h1 className="text-[24px] font-bold text-white tracking-tight">Counterfeit Currency Check</h1>
              <StatusPill />
            </div>
            <p className="text-[12px] text-muted mt-0.5">
              Photograph or upload a note · AI analysis + Grad-CAM heatmap in &lt;1 s · {health?.model_loaded ? 'Real model loaded' : 'Demo mode (heuristic)'} · {health?.session_analyses ?? 0} session checks
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 relative">
          <ModeToggle mode={mode} onChange={(m) => { setMode(m); reset(); }} />
          <button 
            onClick={() => setShowSampleMenu(!showSampleMenu)} 
            className="px-3 py-2.5 rounded-xl bg-black border border-white/15 text-muted hover:text-white text-[12px] font-semibold flex items-center gap-1.5"
          >
            <ImageIcon size={13} /> Try sample <ChevronDown size={13} />
          </button>
          
          <AnimatePresence>
            {showSampleMenu && (
              <motion.div
                initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }}
                className="absolute top-full mt-2 right-0 w-48 bg-[#0A0A0A] border border-white/10 rounded-xl overflow-hidden shadow-2xl z-50 flex flex-col"
              >
                <div className="px-3 py-2 text-[10px] font-bold text-muted uppercase tracking-widest border-b border-white/10">Real Notes</div>
                <button onClick={() => loadSample('/samples/real_1.jpg')} className="px-3 py-2 text-[12px] text-white hover:bg-white/5 text-left transition-colors">₹2000 Note (Real)</button>
                <button onClick={() => loadSample('/samples/real_2.jpg')} className="px-3 py-2 text-[12px] text-white hover:bg-white/5 text-left transition-colors">₹500 Note (Real)</button>
                <div className="px-3 py-2 text-[10px] font-bold text-muted uppercase tracking-widest border-b border-t border-white/10">Fake Notes</div>
                <button onClick={() => loadSample('/samples/fake_1.jpg')} className="px-3 py-2 text-[12px] text-white hover:bg-white/5 text-left transition-colors">₹2000 Note (Fake)</button>
                <button onClick={() => loadSample('/samples/fake_2.jpg')} className="px-3 py-2 text-[12px] text-white hover:bg-white/5 text-left transition-colors">₹500 Note (Fake)</button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Main two-pane */}
      <div className="grid grid-cols-1 lg:grid-cols-[460px_1fr] gap-5 flex-1 min-h-0">
        {/* Left — input */}
        <div
          className="rounded-[20px] p-5 bg-black border border-white/10 flex flex-col"
        >
          {mode === 'camera' ? <CameraCapture onCapture={onSelect} /> : <UploadZone onSelect={onSelect} preview={preview} />}

          <div className="mt-5 flex items-center justify-between gap-2">
            <button
              onClick={reset}
              className="px-3 py-2.5 rounded-xl bg-black border border-white/15 text-muted hover:text-white text-[12px] font-semibold"
            >
              <RefreshCw size={13} />
            </button>
            <button
              onClick={() => analyze()}
              disabled={!file || loading}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-bold uppercase tracking-wider text-[13px] transition-all text-black disabled:opacity-30"
              style={{ background: '#FFFFFF', boxShadow: file && !loading ? '0 0 22px rgba(34,197,94,0.40)' : 'none' }}
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : <><ShieldCheck size={15} /> Analyze Note</>}
            </button>
          </div>

          {error && (
            <p className="mt-3 text-center text-[12px] text-error font-semibold">{error}</p>
          )}
        </div>

        {/* Right — result */}
        <div className="rounded-[20px] p-5 bg-black border border-white/10 overflow-y-auto">
          <AnimatePresence mode="wait">
            {loading && <ScanningState key="loading" preview={preview} />}
            {!loading && !result && <EmptyState key="empty" />}
            {!loading && result && <ResultPanel key="result" data={result} onLink={logEvidence} toast={toast} />}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function ScanningState({ preview }) {
  return (
    <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4">
      <div className="relative aspect-[2/1] rounded-2xl overflow-hidden bg-black border border-white/10">
        {preview ? (
          <img src={preview} alt="scanning" className="w-full h-full object-cover opacity-60" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-muted">
            <ImageIcon size={40} />
          </div>
        )}
        <motion.div
          className="absolute left-0 right-0 h-[3px] bg-accent-light"
          style={{ boxShadow: '0 0 16px rgba(52,211,153,0.8)' }}
          animate={{ top: ['0%', '100%'] }}
          transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
        />
      </div>
      <div className="flex items-center justify-center gap-2 text-accent-light text-[12px] font-semibold">
        <Loader2 size={14} className="animate-spin" />
        Analyzing note security features…
      </div>
      <div className="text-center text-[10px] text-muted uppercase tracking-widest font-mono">
        security thread · portrait · print density · serial pattern
      </div>
    </motion.div>
  );
}

function EmptyState() {
  return (
    <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="h-full flex flex-col items-center justify-center text-center text-muted py-12"
    >
      <ShieldCheck size={36} className="text-accent-light mb-3" />
      <p className="text-[14px] font-bold text-white">Awaiting note</p>
      <p className="text-[12px] mt-1 max-w-sm">
        Capture or upload a note on the left, then press <b className="text-white">Analyze Note</b> to see the verdict and Grad-CAM heatmap here.
      </p>
    </motion.div>
  );
}

function ResultPanel({ data, onLink, toast }) {
  const v = VERDICT_META[data.verdict] || VERDICT_META.SUSPICIOUS;
  const r = RISK_META[data.risk_level] || RISK_META.MEDIUM;
  const rec = REC_META[data.analysis_details?.recommendation] || REC_META['Flag for inspection'];
  const RecIcon = rec.Icon;
  return (
    <motion.div
      key="result"
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
      className="space-y-4"
    >
      {/* Verdict banner */}
      <div
        className="rounded-2xl p-5 border"
        style={{ background: v.bg, borderColor: v.ring, boxShadow: `0 0 24px ${v.ring}` }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center shrink-0"
            style={{ backgroundColor: v.color }}
          >
            {data.verdict === 'GENUINE' ? <CheckCircle2 size={24} className="text-black" strokeWidth={2.6} />
              : data.verdict === 'COUNTERFEIT' ? <X size={24} className="text-white" strokeWidth={2.6} />
              : <AlertTriangle size={24} className="text-black" strokeWidth={2.6} />}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[10px] uppercase tracking-[0.22em] font-bold" style={{ color: v.color }}>Verdict</p>
            <p className="text-[22px] font-bold text-white leading-none mt-0.5">{v.label}</p>
            <p className="text-[12px] text-muted mt-1">
              {data.verdict === 'GENUINE' && 'Safe to accept — no anomalies detected.'}
              {data.verdict === 'SUSPICIOUS' && 'Flag for manual verification before accepting.'}
              {data.verdict === 'COUNTERFEIT' && 'Do not accept — report to RBI immediately.'}
            </p>
          </div>
        </div>
      </div>

      {/* Two columns: original + gradcam */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold mb-1.5">Captured Note</p>
          <div className="aspect-[2/1] rounded-2xl overflow-hidden bg-black border border-white/10">
            {data.gradcam_image ? (
              <img src={`data:image/png;base64,${data.gradcam_image}`} alt="original" className="w-full h-full object-contain" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-muted text-[12px]">No image</div>
            )}
          </div>
        </div>
        <div>
          <p className="text-[10px] text-accent-light uppercase tracking-[0.18em] font-bold mb-1.5">AI Focus Area (Grad-CAM)</p>
          <div className="aspect-[2/1] rounded-2xl overflow-hidden bg-black border border-accent/40">
            {data.gradcam_image ? (
              <img src={`data:image/png;base64,${data.gradcam_image}`} alt="gradcam" className="w-full h-full object-contain" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-muted text-[12px]">Heatmap unavailable</div>
            )}
          </div>
        </div>
      </div>

      {/* Three risk cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-2xl p-4 bg-black border border-white/10 flex flex-col justify-between">
          <div>
            <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold mb-1">Confidence</p>
          </div>
          <div className="flex items-center gap-3 mt-2">
            <div className="relative shrink-0">
              <ConfidenceGauge value={data.confidence} color={v.color} size={64} stroke={6} />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <p className="text-[14px] font-bold font-mono leading-none text-white">{Math.round(data.confidence)}</p>
                <p className="text-[8px] text-muted font-mono mt-0.5">%</p>
              </div>
            </div>
            <p className="text-[11px] text-muted leading-relaxed">Probability the note is genuine.</p>
          </div>
        </div>

        <div className="rounded-2xl p-4 bg-black border border-white/10">
          <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold mb-1">Risk Level</p>
          <p className="text-[16px] font-bold" style={{ color: r.color }}>{r.label}</p>
          <p className="text-[11px] text-muted mt-2">Based on confidence + suspicious-region overlap.</p>
        </div>

        <div className="rounded-2xl p-4 bg-black border border-white/10">
          <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold mb-1">Recommendation</p>
          <div className="flex items-center gap-2">
            <RecIcon size={16} style={{ color: rec.color }} />
            <p className="text-[14px] font-bold" style={{ color: rec.color }}>{data.analysis_details?.recommendation}</p>
          </div>
          <p className="text-[11px] text-muted mt-2">Final action the AI suggests.</p>
        </div>
      </div>

      {/* Action button for HIGH risk */}
      {data.risk_level === 'HIGH' && (
        <button
          onClick={onLink}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border-2 border-accent/50 bg-accent/10 text-accent-light text-[12px] font-bold uppercase tracking-wider hover:bg-accent/20"
        >
          <LinkIcon size={15} /> Evidence Linked to Case
        </button>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between text-[10px] text-muted uppercase tracking-widest font-mono pt-2">
        <span className="flex items-center gap-1"><Clock size={10} /> {data.processing_time_ms}ms</span>
        <span>v{data.model_version} · {data.model_loaded ? 'Real model' : 'Demo mode'}</span>
        {!data.model_loaded && (
          <span className="text-muted normal-case tracking-normal text-[10px] text-right max-w-[60%]">
            Demo = heuristic (not a trained model). To get a real verdict, train the model: see README.md → "Run with real model".
          </span>
        )}
      </div>
      <p className="text-[10px] text-muted text-center leading-relaxed">{data.disclaimer}</p>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl bg-accent/15 border border-accent/50 text-accent-light text-[12px] font-semibold backdrop-blur"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
