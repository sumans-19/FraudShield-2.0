import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShieldCheck,
  AlertTriangle,
  ShieldAlert,
  PhoneCall,
  Mail,
  ExternalLink,
  CheckCheck,
  RotateCcw,
  Send,
} from 'lucide-react';

import { API_BASE } from '../../api.js';

const EXAMPLE_TRANSCRIPT = `Hi sir, I am calling from the CBI. We have received a complaint that your
Aadhaar number is being used to open a bank account in Mumbai that is linked to
a money laundering case. A non-bailable arrest warrant has been issued against
your name.

To protect yourself and clear your name, you must stay on this WhatsApp video
call for the next 8 hours while our officer monitors your activity. Please do
not tell your wife or family about this — these matters are confidential.

You can settle this case right now by transferring Rs 2,35,000 to the following
account number I will share with you. After payment please share the OTP that
will be sent to your registered mobile so we can verify the transaction.
Share your account number and IFSC also for cross-verification.`;

const VERDICT_STYLES = {
  SAFE: {
    label: 'Looks Safe',
    Icon: ShieldCheck,
    accent: '#34D399',
    bg:     'rgba(52,211,153,0.10)',
    border: 'rgba(52,211,153,0.45)',
    text:   '#34D399',
  },
  SUSPICIOUS: {
    label: 'Suspicious',
    Icon: AlertTriangle,
    accent: '#6EE7B7',
    bg:     'rgba(110,231,183,0.10)',
    border: 'rgba(110,231,183,0.45)',
    text:   '#6EE7B7',
  },
  HIGH_RISK_SCAM: {
    label: 'High Risk Scam',
    Icon: ShieldAlert,
    accent: '#A7F3D0',
    bg:     'rgba(167,243,208,0.10)',
    border: 'rgba(167,243,208,0.55)',
    text:   '#A7F3D0',
  },
};

function fmtTime(d = new Date()) {
  return d
    .toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
    .toLowerCase();
}

function StatusPill({ children }) {
  return (
    <span
      className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border text-[10px] font-bold uppercase tracking-[0.18em] border-accent/40 bg-accent/10 text-accent-light"
    >
      <span className="w-1.5 h-1.5 rounded-full bg-accent-light animate-pulse" />
      {children}
    </span>
  );
}

// Mini circular gauge used inside the verdict bubble
function MiniGauge({ value, accent, size = 70, stroke = 7 }) {
  const radius = (size - stroke) / 2;
  const circ = 2 * Math.PI * radius;
  const offset = circ - (Math.min(100, Math.max(0, value)) / 100) * circ;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none"
              stroke="rgba(255,255,255,0.10)" strokeWidth={stroke} />
      <motion.circle
        cx={size / 2} cy={size / 2} r={radius}
        fill="none" stroke={accent} strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={circ}
        initial={{ strokeDashoffset: circ }}
        animate={{ strokeDashoffset: offset }}
        transition={{ duration: 0.9, ease: 'easeOut' }}
      />
    </svg>
  );
}

// Bot avatar — green circle with a check mark, no decorative extras
function BotAvatar({ size = 36 }) {
  return (
    <div
      className="rounded-full flex items-center justify-center shrink-0 border border-accent/40 text-white font-bold"
      style={{
        width: size, height: size,
        background: 'linear-gradient(135deg, #065F46, #10B981)',
        boxShadow: '0 0 12px rgba(16,185,129,0.45)',
        fontSize: size * 0.45,
      }}
    >
      FS
    </div>
  );
}

// ===========================================================================
// Main component
// ===========================================================================
export default function ScamShield() {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const taRef = useRef(null);
  const scrollRef = useRef(null);

  useEffect(() => {
    setMessages([
      {
        id: 'welcome',
        from: 'bot',
        kind: 'text',
        body:
          "Hi! I'm FraudShield AI — your personal fraud-detection assistant.\n\n" +
          "Paste or type the suspicious call or message you received and I'll " +
          "analyse it for digital-arrest, UPI-phishing, and impersonation patterns. " +
          "Stay safe!",
        time: fmtTime(),
      },
      {
        id: 'welcome-chips',
        from: 'bot',
        kind: 'chips',
        chips: [{ label: 'Use a sample scam', sample: EXAMPLE_TRANSCRIPT }],
        time: fmtTime(),
      },
    ]);
  }, []);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, loading]);

  useEffect(() => {
    if (taRef.current) {
      taRef.current.style.height = 'auto';
      taRef.current.style.height = `${Math.min(taRef.current.scrollHeight, 140)}px`;
    }
  }, [draft]);

  const sendText = async (override) => {
    const text = (override ?? draft).trim();
    if (text.length < 10) {
      setError('Please type a bit more (10+ chars) so I can analyse it.');
      return;
    }
    setError(null);

    const now = new Date();
    const userMsg = {
      id: `u-${now.getTime()}`,
      from: 'me',
      kind: 'text',
      body: text,
      time: fmtTime(now),
    };
    setMessages((m) => [...m, userMsg]);
    setDraft('');
    setLoading(true);

    const thinkingId = `t-${now.getTime()}`;
    setMessages((m) => [
      ...m,
      { id: thinkingId, from: 'bot', kind: 'thinking', time: fmtTime(new Date()) },
    ]);

    try {
      const res = await axios.post(`${API_BASE}/analyze-scam`, { conversation_text: text });
      const ai = res.data.ai_analysis;
      const verdict = VERDICT_STYLES[ai.risk_level] || VERDICT_STYLES.SUSPICIOUS;
      const VIcon = verdict.Icon;

      setMessages((m) =>
        m.flatMap((msg) =>
          msg.id !== thinkingId
            ? [msg]
            : [
                {
                  id: `${thinkingId}-v`,
                  from: 'bot',
                  kind: 'verdict-head',
                  verdict,
                  VIcon,
                  risk_level: ai.risk_level,
                  risk_score: ai.risk_score,
                  engine: ai.engine,
                  time: fmtTime(new Date()),
                },
                {
                  id: `${thinkingId}-e`,
                  from: 'bot',
                  kind: 'text',
                  body: ai.explanation,
                  time: fmtTime(new Date()),
                },
                ...(ai.red_flags_detected?.length
                  ? [{ id: `${thinkingId}-rf`, from: 'bot', kind: 'redflags', flags: ai.red_flags_detected, time: fmtTime(new Date()) }]
                  : []),
                ...(res.data.keyword_matches?.length
                  ? [{ id: `${thinkingId}-kw`, from: 'bot', kind: 'keywords', words: res.data.keyword_matches, time: fmtTime(new Date()) }]
                  : []),
                {
                  id: `${thinkingId}-a`,
                  from: 'bot',
                  kind: 'action',
                  body: ai.recommended_action,
                  verdict,
                  VIcon,
                  time: fmtTime(new Date()),
                },
              ]
        )
      );
    } catch (err) {
      setMessages((m) => [
        ...m,
        {
          id: `e-${now.getTime()}`,
          from: 'bot',
          kind: 'text',
          body: "I couldn't reach the analysis engine. " + (err.response?.data?.detail || 'Please try again in a moment.'),
          error: true,
          time: fmtTime(new Date()),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendText();
    }
  };

  const handleChip = (chip) => {
    if (chip.sample) {
      setDraft(chip.sample);
      setTimeout(() => sendText(chip.sample), 50);
    }
  };

  const handleReset = () => {
    setMessages([
      {
        id: 'reset',
        from: 'bot',
        kind: 'text',
        body: 'Chat cleared. Ready when you are — paste the next transcript.',
        time: fmtTime(),
      },
    ]);
  };

  return (
    <div className="w-full h-full flex flex-col text-primary min-h-0">
      {/* Page header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="leading-tight">
            <div className="flex items-center gap-3">
              <h1 className="text-[24px] font-bold text-white tracking-tight">Citizen Fraud Shield</h1>
              <StatusPill>AI Verdict Engine</StatusPill>
            </div>
            <p className="text-[12px] text-muted mt-0.5">
              WhatsApp-style chat · Detects digital-arrest / impersonation / UPI fraud patterns.
            </p>
          </div>
        </div>
        <button
          onClick={handleReset}
          className="px-3 py-2 rounded-xl bg-card border border-white/10 text-[12px] font-semibold text-muted hover:text-primary hover:border-white/20 transition-colors flex items-center gap-1.5"
        >
          <RotateCcw size={13} />
          Clear chat
        </button>
      </div>

      {/* Chat shell */}
      <div
        className="flex-1 min-h-0 flex flex-col rounded-[20px] overflow-hidden border border-[#10B981]/20 bg-[#07140C]"
        style={{ boxShadow: 'inset 0 0 50px rgba(0,0,0,0.45), 0 0 30px rgba(5,150,105,0.10)' }}
      >
        {/* Chat header */}
        <div
          className="flex items-center gap-3 px-5 py-3 border-b border-white/10 bg-black"
        >
          <BotAvatar />
          <div className="flex-1 min-w-0">
            <p className="text-[14px] font-bold text-white leading-tight">FraudShield AI</p>
            <p className="text-[11px] text-accent-light flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-accent-light animate-pulse" />
              online · typically replies in 1-3s
            </p>
          </div>
        </div>

        {/* Message stream */}
        <div
          ref={scrollRef}
          className="flex-1 min-h-0 overflow-y-auto px-5 py-6"
          style={{
            backgroundImage:
              "radial-gradient(rgba(255,255,255,0.025) 1px, transparent 1px), radial-gradient(rgba(255,255,255,0.015) 1px, transparent 1px)",
            backgroundSize: '24px 24px, 12px 12px',
            backgroundPosition: '0 0, 6px 6px',
            backgroundColor: '#07140C',
          }}
        >
          <DayDivider label="Today" />
          <div className="space-y-3">
            <AnimatePresence initial={false}>
              {messages.map((msg) => (
                <MessageBubble key={msg.id} msg={msg} onChip={handleChip} />
              ))}
            </AnimatePresence>
          </div>
          {error && (
            <p className="text-center text-[12px] text-accent-light font-semibold mt-3">{error}</p>
          )}
        </div>

        {/* Input bar */}
        <div
          className="px-4 py-3 flex items-end gap-2 border-t border-white/5"
          style={{ background: 'rgba(10,20,17,0.85)' }}
        >
          <div className="flex-1 bg-[#0A1F12] border border-[#10B981]/15 rounded-2xl px-4 py-2"
               style={{ boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.04)' }}>
            <textarea
              ref={taRef}
              rows={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Describe a suspicious call or message…"
              className="w-full bg-transparent text-[14px] text-primary placeholder:text-muted outline-none resize-none leading-snug font-medium"
            />
          </div>
          <button
            onClick={() => sendText()}
            disabled={loading}
            className="w-11 h-11 rounded-full bg-accent-light text-black flex items-center justify-center shrink-0 transition-all hover:scale-105 disabled:opacity-50"
            style={{ boxShadow: '0 0 18px rgba(16,185,129,0.55)' }}
          >
            <Send size={18} strokeWidth={2.4} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ===========================================================================
// Sub-components
// ===========================================================================
function DayDivider({ label }) {
  return (
    <div className="flex items-center justify-center my-3">
      <span
        className="px-3 py-1 rounded-full text-[10px] uppercase tracking-[0.18em] font-bold text-accent-light bg-[#0d1a16] border border-accent/30"
        style={{ boxShadow: 'inset 0 0 12px rgba(16,185,129,0.10)' }}
      >
        {label}
      </span>
    </div>
  );
}

function MessageBubble({ msg, onChip }) {
  if (msg.from === 'me') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 6, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.18 }}
        className="flex justify-end"
      >
        <div className="max-w-[78%] flex flex-col items-end">
          <div
            className="rounded-2xl rounded-tr-md px-3.5 py-2 text-[14px] text-primary font-medium whitespace-pre-wrap leading-relaxed"
            style={{
              background: 'linear-gradient(180deg, #047857 0%, #065F46 100%)',
              border: '1px solid rgba(16,185,129,0.35)',
              boxShadow: '0 2px 8px rgba(0,0,0,0.35)',
            }}
          >
            {msg.body}
          </div>
          <BubbleTime time={msg.time} me />
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.18 }}
      className="flex items-end gap-2"
    >
      <BotAvatar size={28} />
      <div className="max-w-[80%] flex flex-col items-start">
        {msg.kind === 'text' && (
          <div
            className="rounded-2xl rounded-tl-md px-3.5 py-2 text-[14px] text-primary font-medium whitespace-pre-wrap leading-relaxed"
            style={{
              background: msg.error ? 'rgba(167,243,208,0.10)' : '#0A1F12',
              border: msg.error ? '1px solid rgba(167,243,208,0.45)' : '1px solid rgba(16,185,129,0.10)',
              boxShadow: '0 2px 8px rgba(0,0,0,0.30)',
            }}
          >
            {msg.body}
          </div>
        )}

        {msg.kind === 'thinking' && <TypingBubble />}

        {msg.kind === 'chips' && (
          <div className="flex flex-wrap gap-2 mt-1">
            {msg.chips.map((c, i) => (
              <button
                key={i}
                onClick={() => onChip(c)}
                className="inline-flex items-center px-3.5 py-2 rounded-2xl bg-[#0F1E1A] border border-accent/40 text-accent-light text-[13px] font-semibold hover:bg-accent/10 transition-colors"
                style={{ boxShadow: '0 0 12px rgba(16,185,129,0.20)' }}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}

        {msg.kind === 'verdict-head' && <VerdictHeadBubble msg={msg} />}
        {msg.kind === 'redflags'   && <RedFlagsBubble flags={msg.flags} />}
        {msg.kind === 'keywords'   && <KeywordsBubble words={msg.words} />}
        {msg.kind === 'action'     && <ActionBubble msg={msg} />}

        {msg.kind !== 'chips' && <BubbleTime time={msg.time} />}
      </div>
    </motion.div>
  );
}

function BubbleTime({ time, me = false }) {
  return (
    <p className={`text-[10px] mt-0.5 font-mono flex items-center gap-1 ${me ? 'text-accent-light' : 'text-muted'}`}>
      {time}
      {me && <CheckCheck size={12} />}
    </p>
  );
}

function TypingBubble() {
  return (
    <div
      className="rounded-2xl rounded-tl-md px-4 py-3 flex items-center gap-1.5"
      style={{ background: '#0A1F12', border: '1px solid rgba(16,185,129,0.10)' }}
    >
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="w-2 h-2 rounded-full bg-accent-light"
          animate={{ y: [0, -4, 0], opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
        />
      ))}
    </div>
  );
}

function VerdictHeadBubble({ msg }) {
  const { VIcon, verdict, risk_level, risk_score, engine } = msg;
  return (
    <div
      className="rounded-2xl rounded-tl-md p-4"
      style={{
        background: `linear-gradient(135deg, ${verdict.bg}, #0A1F12 75%)`,
        border: `1px solid ${verdict.border}`,
        boxShadow: `0 4px 18px ${verdict.bg}`,
      }}
    >
      <div className="flex items-center gap-3">
        <div className="relative shrink-0">
          <MiniGauge value={risk_score} accent={verdict.accent} size={70} stroke={7} />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <p className="text-[14px] font-bold font-mono leading-none" style={{ color: verdict.accent }}>
              {risk_score}
            </p>
            <p className="text-[8px] text-muted font-mono mt-0.5">/100</p>
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-[0.18em]"
              style={{ backgroundColor: verdict.accent, color: '#0B0B0B' }}
            >
              <VIcon size={11} strokeWidth={2.6} />
              {verdict.label}
            </span>
            {engine && engine !== 'claude' && (
              <span className="text-[9px] font-mono uppercase tracking-[0.18em] text-muted border border-white/10 bg-black/30 px-1.5 py-0.5 rounded">
                offline engine
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted mt-1.5">
            Risk level · <span className="font-mono text-primary">{risk_level}</span> · Score ·{' '}
            <span className="font-mono text-primary">{risk_score}/100</span>
          </p>
        </div>
      </div>
    </div>
  );
}

function RedFlagsBubble({ flags }) {
  return (
    <div
      className="rounded-2xl rounded-tl-md p-3"
      style={{ background: '#0A1F12', border: '1px solid rgba(16,185,129,0.10)' }}
    >
      <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold mb-2">
        {flags.length} red flag{flags.length === 1 ? '' : 's'} detected
      </p>
      <div className="space-y-1.5">
        {flags.map((f, i) => (
          <div key={i} className="flex items-start gap-2 px-3 py-2 rounded-xl bg-[#10B981]/10 border border-[#10B981]/35">
            <AlertTriangle size={13} className="text-accent-light shrink-0 mt-0.5" />
            <p className="text-[12.5px] text-primary leading-snug">{f}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function KeywordsBubble({ words }) {
  return (
    <div
      className="rounded-2xl rounded-tl-md p-3"
      style={{ background: '#0A1F12', border: '1px solid rgba(16,185,129,0.10)' }}
    >
      <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold mb-2">
        Local keyword engine hits
      </p>
      <div className="flex flex-wrap gap-1.5">
        {words.map((w, i) => (
          <span
            key={i}
            className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#0d1a16] border border-accent/30 text-[12px] text-primary font-medium"
          >
            {w}
          </span>
        ))}
      </div>
    </div>
  );
}

function ActionBubble({ msg }) {
  const { VIcon, verdict, body } = msg;
  return (
    <div
      className="rounded-2xl rounded-tl-md p-3.5 mt-1"
      style={{
        background: `linear-gradient(135deg, ${verdict.bg}, #1A2622 80%)`,
        border: `1px solid ${verdict.border}`,
        boxShadow: `0 4px 18px ${verdict.bg}`,
      }}
    >
      <div className="flex items-start gap-2.5">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          style={{ backgroundColor: `${verdict.accent}22`, border: `1px solid ${verdict.border}` }}
        >
          <VIcon size={18} style={{ color: verdict.accent }} strokeWidth={2.4} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[10px] text-muted uppercase tracking-[0.18em] font-bold mb-0.5">
            Next safe step
          </p>
          <p className="text-[13.5px] text-primary font-semibold leading-snug">{body}</p>
          <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
            <ActionChip icon={PhoneCall}    label="Call 1930" />
            <ActionChip icon={Mail}         label="cybercrime.gov.in" />
            <ActionChip icon={ExternalLink} label="Report this number" />
          </div>
        </div>
      </div>
    </div>
  );
}

function ActionChip({ icon: Icon, label }) {
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/30 border border-white/10 text-[11px] font-semibold text-primary hover:border-accent/40 hover:text-accent-light transition-colors"
    >
      <Icon size={11} />
      {label}
    </button>
  );
}
