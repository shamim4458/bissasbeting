import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { get, post, fmtMoney } from './api';

const SiteCtx = createContext(null);
const AuthCtx = createContext(null);
const ToastCtx = createContext(null);

export function SiteProvider({ children }) {
  const [site, setSite] = useState({ settings: {}, banners: [], promotions: [], vip_levels: [] });
  const [loaded, setLoaded] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const data = await get('/site');
      setSite(data);
    } catch (e) { /* keep defaults */ }
    setLoaded(true);
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  return <SiteCtx.Provider value={{ site, loaded, refresh, setSite }}>{children}</SiteCtx.Provider>;
}

export function useSite() {
  return useContext(SiteCtx);
}

export function useMoney() {
  const { site } = useSite();
  const cur = site.settings.currency || '৳';
  return useCallback((v) => fmtMoney(v, cur), [cur]);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [vip, setVip] = useState(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try {
      const d = await get('/auth/me');
      setUser(d.user);
      setVip(d.vip || null);
    } catch (e) {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  const logout = useCallback(async () => {
    try { await post('/auth/logout'); } catch (e) { /* ignore */ }
    setUser(null);
    setVip(null);
  }, []);
  return <AuthCtx.Provider value={{ user, setUser, vip, loading, refresh, logout, setVip }}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  return useContext(AuthCtx);
}

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timer = useRef(null);
  const show = useCallback((msg, type = 'info') => {
    setToast({ msg, type, key: Date.now() });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 2800);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {toast && <div className="toast" role="status">{toast.msg}</div>}
    </ToastCtx.Provider>
  );
}

export function useToast() {
  return useContext(ToastCtx);
}

export async function copyText(text, toast) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    if (toast) toast('Copied!');
  } catch (e) {
    if (toast) toast('Copy failed — please copy manually');
  }
}
