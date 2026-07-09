import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import {
  Shield,
  ShieldCheck,
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  ArrowRight,
  Activity,
  Network,
  Globe2,
  Check,
  X as XIcon,
  AlertTriangle,
  Loader2,
  Hash,
  TrendingUp,
  Phone,
} from 'lucide-react';

import { API_BASE } from '../../api.js';

const FEATURES = [
  { Icon: Network,     title: 'Graph Intel',    metric: '23 nodes',  sub: 'live',      accent: '#34D399' },
  { Icon: ShieldCheck, title: 'Scam Shield',    metric: '3 LLMs',    sub: 'always on', accent: '#6EE7B7' },
  { Icon: Globe2,      title: 'Geo Intel',      metric: '20 metros', sub: 'real-time', accent: '#A7F3D0' },
  { Icon: Activity,    title: 'AI Verdicts',    metric: '< 3s',      sub: 'response',  accent: '#10B981' },
];

function AuthShell({ children, side = 'right' }) {
  return (
    <div className="min-h-screen w-full flex bg-black relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none opacity-40">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(60% 60% at 30% 30%, rgba(16,185,129,0.12), transparent 60%),' +
              'radial-gradient(60% 60% at 70% 70%, rgba(16,185,129,0.10), transparent 60%)',
          }}
        />
      </div>

      <div
        className="flex w-full max-w-[1280px] mx-auto my-6 rounded-[28px] overflow-hidden border border-[#10B981]/40 relative z-10"
        style={{ boxShadow: '0 0 60px -10px rgba(16,185,129,0.35), inset 0 0 30px rgba(16,185,129,0.05)' }}
      >
        {/* Brand pane */}
        <div
          className={`hidden md:flex flex-col justify-between p-10 w-[45%] relative ${
            side === 'left' ? 'order-2' : 'order-1'
          }`}
          style={{
            background:
              'linear-gradient(135deg, rgba(6,95,70,0.55) 0%, rgba(6,78,59,0.30) 50%, rgba(16,185,129,0.10) 100%)',
          }}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center bg-white"
              style={{ boxShadow: '0 0 24px rgba(16,185,129,0.45)' }}
            >
              <Shield size={22} className="text-black" strokeWidth={2.4} />
            </div>
            <div>
              <p className="text-[22px] font-bold text-white tracking-tight leading-none">FraudShield</p>
              <p className="text-[10px] text-accent-light uppercase tracking-[0.24em] font-bold mt-1">AI · INDIA</p>
            </div>
          </div>

          <div>
            <h2 className="text-[38px] font-bold text-white leading-[1.05] tracking-tight">
              The national fraud
              <br /> command centre.
            </h2>
            <p className="text-[14px] text-muted mt-4 max-w-md leading-relaxed">
              Live fraud network, citizen scam-shield chatbot, and a real-time
              geospatial dashboard — all on one platform.
            </p>
            <div className="grid grid-cols-2 gap-3 mt-8 max-w-md">
              {FEATURES.map(({ Icon, title, sub, accent }) => (
                <div
                  key={title}
                  className="relative p-4 rounded-2xl border border-white/10 bg-black/60 overflow-hidden text-center"
                >
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center mb-3 mx-auto"
                    style={{
                      backgroundColor: `${accent}1A`,
                      border: `1px solid ${accent}55`,
                      boxShadow: `0 0 14px ${accent}66`,
                    }}
                  >
                    <Icon size={20} style={{ color: accent }} strokeWidth={2.4} />
                  </div>
                  <p className="text-[14px] text-white font-bold leading-tight">{title}</p>
                  <p className="mt-1.5 text-[10px] text-accent-light uppercase tracking-[0.18em] font-bold">
                    {sub}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3 text-[11px]">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent-light opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-accent-light"></span>
            </span>
            <span className="text-white uppercase tracking-widest font-bold text-[10px]">
              Live · 24×7 ingestion across India
            </span>
          </div>
        </div>

        {/* Form pane */}
        <div className={`flex-1 bg-[#050505] p-10 ${side === 'left' ? 'order-1' : 'order-2'}`}>
          {children}
        </div>
      </div>
    </div>
  );
}

function Field({ icon: Icon, label, type = 'text', value, onChange, placeholder, autoComplete, name }) {
  const [show, setShow] = useState(false);
  const isPassword = type === 'password';
  const inputType = isPassword && show ? 'text' : type;
  return (
    <div className="space-y-1.5">
      <label className="text-[10px] text-white uppercase tracking-[0.18em] font-bold">
        {label}
      </label>
      <div className="flex items-center gap-2.5 bg-[#000000] border border-white/10 rounded-xl px-4 py-3 focus-within:border-accent focus-within:ring-1 focus-within:ring-accent/40">
        <Icon size={16} className="text-muted" />
        <input
          type={inputType}
          name={name}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className="flex-1 bg-transparent text-[14px] text-white placeholder:text-dim outline-none font-medium"
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="text-muted hover:text-accent-light transition-colors"
          >
            {show ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        )}
      </div>
    </div>
  );
}

// ============================================================
// Login
// ============================================================
export function Login({ onAuth, onSwitchToSignup }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const handle = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await axios.post(`${API_BASE}/auth/login`, { email, password });
      onAuth?.(res.data.user, res.data.token, res.data.auth_backend);
    } catch (err) {
      setError(err.response?.data?.detail || 'Login failed. Check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell side="right">
      <div className="max-w-md mx-auto w-full h-full flex flex-col justify-center">
        <div className="mb-8">
          <p className="text-[10px] uppercase tracking-[0.22em] font-bold text-accent-light mb-2">Sign In</p>
          <h1 className="text-[32px] font-bold text-white tracking-tight leading-none">Welcome back</h1>
          <p className="text-[13px] text-muted mt-3">
            Sign in to the FraudShield command centre.
          </p>
        </div>

        <form onSubmit={handle} className="space-y-4">
          <Field
            icon={Mail} label="Email" type="email" name="email"
            value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder="you@fraudshield.in" autoComplete="email"
          />
          <Field
            icon={Lock} label="Password" type="password" name="password"
            value={password} onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••" autoComplete="current-password"
          />

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="flex items-start gap-2 p-3 rounded-xl bg-[#10B981]/10 border border-[#10B981]/40 text-accent-light text-[12px] font-semibold"
              >
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold uppercase tracking-wider text-[13px] transition-all text-black"
            style={{
              background: '#FFFFFF',
              boxShadow: '0 0 22px rgba(16,185,129,0.45), 0 0 0 1px rgba(16,185,129,0.45)',
            }}
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <>Sign In <ArrowRight size={15} /></>}
          </button>
        </form>

        <p className="text-center text-[12px] text-muted mt-6">
          New here?{' '}
          <button
            type="button"
            onClick={onSwitchToSignup}
            className="text-white font-semibold hover:text-accent-light transition-colors"
          >
            Create an analyst account
          </button>
        </p>
      </div>
    </AuthShell>
  );
}

// ============================================================
// Signup
// ============================================================
export function Signup({ onAuth, onSwitchToLogin }) {
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '' });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const phoneOk = !form.phone || /^(?:\+?91[\s-]?|0)?[6-9]\d{9}$/.test(form.phone);

  const pwRules = useMemo(() => ([
    { ok: form.password.length >= 6,           label: '6+ characters' },
    { ok: /[A-Za-z]/.test(form.password),      label: 'a letter' },
    { ok: /[0-9]/.test(form.password),         label: 'a number' },
    { ok: form.password === form.confirm && form.password.length > 0, label: 'passwords match' },
  ]), [form]);

  const handle = async (e) => {
    e.preventDefault();
    setError(null);
    if (!phoneOk) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (form.password !== form.confirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await axios.post(`${API_BASE}/auth/signup`, {
        name: form.name,
        email: form.email,
        phone: form.phone,
        password: form.password,
        role: 'analyst',
      });
      onAuth?.(res.data.user, res.data.token, res.data.auth_backend);
    } catch (err) {
      setError(err.response?.data?.detail || 'Signup failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell side="left">
      <div className="max-w-md mx-auto w-full h-full flex flex-col justify-center">
        <div className="mb-6">
          <p className="text-[10px] uppercase tracking-[0.22em] font-bold text-accent-light mb-2">Sign Up</p>
          <h1 className="text-[32px] font-bold text-white tracking-tight leading-none">Create an account</h1>
          <p className="text-[13px] text-muted mt-3">
            Set up your FraudShield analyst access in seconds.
          </p>
        </div>

        <form onSubmit={handle} className="space-y-3.5">
          <Field
            icon={User} label="Full name" name="name" value={form.name} onChange={set('name')}
            placeholder="e.g. Riya Sharma" autoComplete="name"
          />
          <Field
            icon={Mail} label="Email" type="email" name="email" value={form.email} onChange={set('email')}
            placeholder="you@fraudshield.in" autoComplete="email"
          />
          <Field
            icon={Phone} label="Phone number" type="tel" name="phone" value={form.phone} onChange={set('phone')}
            placeholder="+91 98765 43210" autoComplete="tel"
          />
          {form.phone && !phoneOk && (
            <p className="text-[11px] text-accent-light font-semibold -mt-2 ml-1">
              Must be a valid 10-digit Indian mobile number.
            </p>
          )}
          <Field
            icon={Lock} label="Password" type="password" name="password" value={form.password} onChange={set('password')}
            placeholder="Min 6 chars" autoComplete="new-password"
          />
          <Field
            icon={Lock} label="Confirm password" type="password" name="confirm" value={form.confirm} onChange={set('confirm')}
            placeholder="Re-type password" autoComplete="new-password"
          />

          {/* Live password strength indicators */}
          <div className="grid grid-cols-2 gap-1.5">
            {pwRules.map((r) => (
              <div
                key={r.label}
                className="flex items-center gap-1.5 text-[10.5px] font-mono"
                style={{ color: r.ok ? '#10B981' : '#8B96A1' }}
              >
                {r.ok ? <Check size={11} /> : <XIcon size={11} />}
                {r.label}
              </div>
            ))}
          </div>

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="flex items-start gap-2 p-3 rounded-xl bg-[#10B981]/10 border border-[#10B981]/40 text-accent-light text-[12px] font-semibold"
              >
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold uppercase tracking-wider text-[13px] transition-all text-black"
            style={{
              background: '#FFFFFF',
              boxShadow: '0 0 22px rgba(16,185,129,0.45), 0 0 0 1px rgba(16,185,129,0.45)',
            }}
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <>Create Account <ArrowRight size={15} /></>}
          </button>
        </form>

        <p className="text-center text-[12px] text-muted mt-6">
          Already have an account?{' '}
          <button
            type="button"
            onClick={onSwitchToLogin}
            className="text-white font-semibold hover:text-accent-light transition-colors"
          >
            Sign in instead
          </button>
        </p>
      </div>
    </AuthShell>
  );
}

// ============================================================
// useMemo helper
// ============================================================
