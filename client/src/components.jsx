import React, { useState, useEffect } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from './icons';
import { useAuth, useSite, useMoney } from './store';
import { fmtDate } from './api';

export function Loading({ text = 'Loading...' }) {
  return <div className="loading"><div className="spinner" />{text}</div>;
}

export function Empty({ text = 'Nothing here yet.' }) {
  return <div className="empty">{text}</div>;
}

const STATUS_MAP = {
  pending: ['gold', 'Pending'], approved: ['green', 'Approved'], rejected: ['red', 'Rejected'],
  completed: ['green', 'Completed'], won: ['green', 'Won'], lost: ['red', 'Lost'],
  void: ['blue', 'Void'], active: ['green', 'Active'], inactive: ['red', 'Inactive'],
  open: ['green', 'Open'], suspended: ['gold', 'Suspended'], settled: ['blue', 'Settled'],
  upcoming: ['blue', 'Upcoming'], live: ['red', 'Live'], finished: ['', 'Finished'],
  blocked: ['red', 'Blocked'], admin: ['gold', 'Admin'], user: ['blue', 'User'],
};

export function StatusTag({ status }) {
  const [cls, label] = STATUS_MAP[status] || ['', status || '—'];
  return <span className={'tag ' + cls}>{label}</span>;
}

const EMOJI = { dice: '🎲', coinflip: '🪙', lucky6: '🎯', spin: '🎡' };

export function GameCard({ game }) {
  return (
    <Link to={'/games/' + game.slug} className="game-card" aria-label={game.title}>
      <div className="game-thumb" style={{ background: `linear-gradient(140deg, ${game.color || '#16b76a'}, #0b1220 85%)` }}>
        {game.badge && <span className="game-badge">{game.badge}</span>}
        <span>{EMOJI[game.play_type] || '🎮'}</span>
      </div>
      <div className="game-meta">
        <div className="game-title">{game.title}</div>
        <div className="game-provider"><span>{game.provider || 'Bissas Originals'}</span><span>RTP {game.rtp}%</span></div>
      </div>
    </Link>
  );
}

export function BannerSlider({ banners = [] }) {
  const [i, setI] = useState(0);
  const nav = useNavigate();
  useEffect(() => {
    if (banners.length < 2) return undefined;
    const t = setInterval(() => setI((v) => (v + 1) % banners.length), 4500);
    return () => clearInterval(t);
  }, [banners.length]);
  if (!banners.length) return null;
  const b = banners[Math.min(i, banners.length - 1)];
  const go = () => {
    if (!b.link) return;
    if (/^https?:\/\//.test(b.link)) window.location.href = b.link;
    else nav(b.link);
  };
  return (
    <div className="hero" style={{ background: b.image_url ? `url(${b.image_url}) center/cover, ${b.gradient || '#0f9d58'}` : (b.gradient || 'linear-gradient(120deg,#0f9d58,#0a5c3a)') }} onClick={go} role="button" tabIndex={0}>
      <div className="hero-slide">
        <span className="hero-badge">★ {b.title ? 'Featured' : 'Offer'}</span>
        <h2>{b.title}</h2>
        {b.subtitle && <p>{b.subtitle}</p>}
        {b.cta_text && <span className="hero-cta">{b.cta_text} →</span>}
      </div>
      {banners.length > 1 && (
        <div className="hero-dots">
          {banners.map((x, idx) => (
            <i key={x.id} className={idx === i ? 'on' : ''} onClick={(e) => { e.stopPropagation(); setI(idx); }} />
          ))}
        </div>
      )}
    </div>
  );
}

export function StatCard({ k, v, label, value, hint }) {
  const key = k ?? label;
  const val = v ?? value;
  return (
    <div className="stat-card">
      <div className="k">{key}</div>
      <div className="v">{val}</div>
      {hint && <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>{hint}</div>}
    </div>
  );
}

export function TxTable({ transactions = [], showUser = false }) {
  const money = useMoney();
  if (!transactions.length) return <Empty text="No transactions yet." />;
  return (
    <div className="table-wrap">
      <table className="tbl">
        <thead>
          <tr>{showUser && <th>User</th>}<th>Date</th><th>Type</th><th>Method</th><th>Note</th><th>Amount</th><th>Status</th></tr>
        </thead>
        <tbody>
          {transactions.map((t) => (
            <tr key={t.id}>
              {showUser && <td>{t.username ? <b>{t.username}</b> : '—'}</td>}
              <td>{fmtDate(t.created_at)}</td>
              <td style={{ textTransform: 'capitalize' }}>{t.type}</td>
              <td>{t.method || '—'}</td>
              <td>{t.note || '—'}</td>
              <td className={t.amount >= 0 ? 'amount-pos' : 'amount-neg'}>{t.amount >= 0 ? '+' : ''}{money(t.amount)}</td>
              <td><StatusTag status={t.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Loading />;
  if (!user) {
    const next = encodeURIComponent(loc.pathname + loc.search);
    return <Navigate to={'/login?next=' + next} replace />;
  }
  return children;
}

export function SettingsGate({ children }) {
  const { site, loaded } = useSite();
  const { user, loading } = useAuth();
  if (!loaded || loading) return <Loading />;
  if (site.settings.maintenance === '1' && !(user && user.role === 'admin')) {
    return (
      <div className="page">
        <div className="card" style={{ maxWidth: 480, margin: '40px auto', textAlign: 'center' }}>
          <Icon name="shield" size={40} style={{ color: 'var(--gold)', margin: '0 auto 10px' }} />
          <h2 style={{ marginBottom: 8 }}>Under Maintenance</h2>
          <p style={{ color: 'var(--muted)' }}>We are upgrading our systems. Please come back shortly.</p>
        </div>
      </div>
    );
  }
  return children;
}
