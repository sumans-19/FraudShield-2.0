import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import {
  MessageSquare,
  X,
  Send,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  FileText
} from 'lucide-react';
import { API_BASE } from '../../api.js';
import GuidedReportModal from '../reports/GuidedReportModal';

const VERDICT_STYLES = {
  SAFE: {
    label: 'Looks Safe',
    color: '#34D399',
    bg: 'rgba(52,211,153,0.10)',
    border: 'rgba(52,211,153,0.40)',
    text: '#34D399',
    Icon: ShieldCheck,
  },
  SUSPICIOUS: {
    label: 'Suspicious',
    color: '#6EE7B7',
    bg: 'rgba(110,231,183,0.10)',
    border: 'rgba(110,231,183,0.40)',
    text: '#6EE7B7',
    Icon: AlertTriangle,
  },
  HIGH_RISK_SCAM: {
    label: 'High Risk Scam',
    color: '#A7F3D0',
    bg: 'rgba(167,243,208,0.10)',
    border: 'rgba(167,243,208,0.55)',
    text: '#A7F3D0',
    Icon: ShieldAlert,
  },
};

export default function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState([
    {
      sender: 'assistant',
      text: 'Hello! I am your FraudShield AI Assistant. Have you received a suspicious phone call, WhatsApp video request, or UPI payment link? Describe it to me below (10+ characters) and I will analyze it instantly.',
      ts: new Date().toISOString()
    }
  ]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeReport, setActiveReport] = useState(null);

  const messagesEndRef = useRef(null);

  // Initialize session on first open
  const initSession = async () => {
    if (sessionId) return;
    try {
      const res = await axios.post(`${API_BASE}/channel/session`, { channel: 'web' });
      setSessionId(res.data.session_id);
    } catch (err) {
      console.error('Failed to initialize channel session', err);
    }
  };

  useEffect(() => {
    if (isOpen) {
      initSession();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (e) => {
    e.preventDefault();
    const txt = inputText.trim();
    if (!txt || txt.length < 10) return;

    // Append user message
    const userMsg = { sender: 'user', text: txt, ts: new Date().toISOString() };
    setMessages(prev => [...prev, userMsg]);
    setInputText('');
    setLoading(true);

    try {
      let activeSession = sessionId;
      if (!activeSession) {
        const resSession = await axios.post(`${API_BASE}/channel/session`, { channel: 'web' });
        activeSession = resSession.data.session_id;
        setSessionId(activeSession);
      }

      const res = await axios.post(`${API_BASE}/channel/message`, {
        session_id: activeSession,
        text: txt
      });

      const { ai_analysis, guided_report } = res.data;
      
      const assistantMsg = {
        sender: 'assistant',
        text: ai_analysis.explanation,
        action: ai_analysis.recommended_action,
        verdict: ai_analysis.risk_level,
        report: guided_report,
        ts: new Date().toISOString()
      };
      
      setMessages(prev => [...prev, assistantMsg]);
    } catch (err) {
      console.error('Failed to submit message to assistant', err);
      let errMsg = 'Failed to analyze your message. Please check your network connection and try again.';
      if (err.response && err.response.data && err.response.data.detail) {
        errMsg = err.response.data.detail;
      }
      setMessages(prev => [...prev, {
        sender: 'assistant',
        text: errMsg,
        ts: new Date().toISOString()
      }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="fixed bottom-6 right-6 z-[90]">
        <AnimatePresence>
          {isOpen ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="w-[360px] h-[500px] bg-black border border-[#10B981]/30 rounded-[24px] shadow-[0_15px_40px_rgba(16,185,129,0.15)] flex flex-col overflow-hidden"
            >
              {/* Header */}
              <div className="bg-[#0A0A0A] p-4 border-b border-white/10 flex justify-between items-center shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-white text-black shrink-0"
                       style={{ boxShadow: '0 0 10px rgba(16,185,129,0.30)' }}>
                    <MessageSquare size={16} strokeWidth={2.4} />
                  </div>
                  <div>
                    <h3 className="text-[13px] font-bold text-white tracking-tight">FraudShield AI Assistant</h3>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent-light opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-accent-light"></span>
                      </span>
                      <p className="text-[9px] uppercase font-bold tracking-widest text-accent-light">Online</p>
                    </div>
                  </div>
                </div>
                <button onClick={() => setIsOpen(false)} className="p-1 rounded-lg hover:bg-white/5 text-muted hover:text-white transition-colors cursor-pointer">
                  <X size={16} />
                </button>
              </div>

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0 bg-[#060606]">
                {messages.map((msg, i) => {
                  const isUser = msg.sender === 'user';
                  const style = !isUser && msg.verdict ? VERDICT_STYLES[msg.verdict] : null;
                  const Icon = style ? style.Icon : null;
                  return (
                    <div key={i} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[85%] rounded-2xl p-3.5 text-[12.5px] leading-relaxed ${
                        isUser 
                          ? 'bg-[#10B981]/15 text-white border border-[#10B981]/30 rounded-tr-none font-sans' 
                          : 'bg-[#121212] text-primary border border-white/5 rounded-tl-none font-sans'
                      }`}>
                        
                        {/* Render Verdict Banner inside helper response */}
                        {!isUser && style && (
                          <div className="mb-2.5 p-2 rounded-xl flex items-center gap-2 border" 
                               style={{ backgroundColor: style.bg, borderColor: style.border, color: style.color }}>
                            {Icon && <Icon size={14} strokeWidth={2.4} />}
                            <span className="text-[10px] font-bold uppercase tracking-wider">{style.label}</span>
                          </div>
                        )}
                        
                        <p>{msg.text}</p>
                        
                        {!isUser && msg.action && (
                          <div className="mt-3 pt-3 border-t border-white/5 space-y-1 text-muted text-[11.5px]">
                            <p className="font-bold text-primary uppercase text-[9px] tracking-wider">Recommended Action:</p>
                            <p>{msg.action}</p>
                          </div>
                        )}

                        {/* View Guided Report Option */}
                        {!isUser && msg.report && (
                          <button onClick={() => setActiveReport(msg.report)}
                                  className="mt-3 w-full py-2.5 rounded-xl bg-accent text-black hover:bg-accent-light font-bold text-[11px] uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-[0_0_10px_rgba(16,185,129,0.2)]">
                            <FileText size={13} />
                            View Guided Incident Report
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
                {loading && (
                  <div className="flex justify-start">
                    <div className="bg-[#121212] border border-white/5 rounded-2xl rounded-tl-none p-3.5 flex items-center gap-2 text-muted text-[12px] font-sans">
                      <Loader2 size={14} className="animate-spin text-accent-light" />
                      Analyzing security patterns...
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Message Input */}
              <form onSubmit={handleSend} className="p-3 border-t border-white/10 bg-[#0A0A0A] flex gap-2 shrink-0">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Describe call or text (10+ chars)..."
                  className="flex-1 px-4 py-2.5 rounded-xl bg-black border border-white/10 text-white placeholder-muted text-[12.5px] focus:outline-none focus:border-[#10B981]/50 focus:ring-0"
                />
                <button
                  type="submit"
                  disabled={inputText.trim().length < 10 || loading}
                  className="w-10 h-10 rounded-xl bg-accent hover:bg-accent-light text-black flex items-center justify-center shrink-0 disabled:opacity-30 disabled:hover:bg-accent transition-all cursor-pointer"
                >
                  <Send size={15} />
                </button>
              </form>
            </motion.div>
          ) : (
            <motion.button
              layoutId="chat-widget-bubble"
              onClick={() => setIsOpen(true)}
              className="w-14 h-14 rounded-2xl bg-accent hover:bg-accent-light text-black flex items-center justify-center transition-all cursor-pointer shadow-[0_0_20px_rgba(16,185,129,0.40)] border border-accent-light/20"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              <MessageSquare size={24} strokeWidth={2.2} />
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Guided Report Modal overlay */}
      <AnimatePresence>
        {activeReport && (
          <GuidedReportModal
            report={activeReport}
            onClose={() => setActiveReport(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
