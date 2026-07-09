// api.js — single source of truth for the backend base URL.
//
// IMPORTANT: we use a RELATIVE path (`/api`) so every API call goes
// through the same origin as the page. This avoids the "Mixed Content"
// block in Chrome / Safari when the page is served over HTTPS but the
// backend is on plain HTTP.
//
// In dev:    the browser hits `/api/auth/login` → the Vite dev server
//           intercepts it (see vite.config.js `server.proxy`) and
//           forwards to http://127.0.0.1:8002/api/auth/login on the
//           same machine.
// In prod:   the bundle is served behind a real reverse proxy that
//           routes `/api/*` to the backend.
//
// To override the proxy target (e.g. you moved the backend to a
// different port), set VITE_BACKEND_HOST / VITE_BACKEND_PORT in
// frontend/.env.local.

const FALLBACK = '/api';
const base = (import.meta.env.VITE_API_BASE || FALLBACK).replace(/\/$/, '');

// If VITE_API_BASE is set to a non-relative URL, use it. Otherwise use
// a relative path so the proxy can intercept.
export const API_BASE = base.startsWith('http') ? `${base.replace(/\/api$/, '')}/api` : '/api';

if (typeof window !== 'undefined') {
  // eslint-disable-next-line no-console
  console.info(`[FraudShield] API base → ${API_BASE} (relative → goes through Vite proxy)`);
}
