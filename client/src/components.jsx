import React from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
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
  const [cls, label] = STATUS_MAP[status] || ['', String(status || '—')];
  return <span className={`tag ${cls}`}>{label}</span>;
}

export function GameCard({ game }) {
  return (
    <Link to={`/games/${game.slug}`} className="game-card" data-testid={`game-card-${game.slug}`}>
      <div className="game-thumb" style={{ background: `linear-gradient(140deg, ${game.color || '#16b76a'}, #0b1322 120%)` }}>
        {game.badge && <span className="game-badge">{game.badge}</span>}
        <Icon name="game" size={44} style={{ opacity: 0.92 }} />
      </div>
      <div className="game-meta">
        <div className="game-title">{game.title}</div>
        <div className="game-provider"><span>{game.provider}</span><span>RTP {game.rtp}%</span></div>
      </div>
    </Link>
  );
}

export function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Loading />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return children;
}

export function Stat({ k, v, icon }) {
  return (
    <div className="stat-card">
      <div className="k" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>{icon && <Icon name={icon} size={13} />}{k}</div>
      <div className="v">{v}</div>
    </div>
  );
}

export function TxTable({ transactions, showUser }) {
  const money = useMoney();
  if (!transactions || !transactions.length) return <Empty text="No transactions yet." />;
  return (
    <div className="table-wrap">
      <table className="tbl">
        <thead><tr><th>Date</th>{showUser && <th>User</th>}<th>Type</th><th>Method / Note</th><th>Amount</th><th>Status</th></tr></thead>
        <tbody>
          {transactions.map((t) => (
            <tr key={t.id}>
              <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(t.created_at)}</td>
              {showUser && <td><b>{t.username || '—'}</b></td>}
              <td><span className="tag">{String(t.type || '').toUpperCase()}</span></td>
              <td><div>{t.method || '—'}</div><div style={{ color: 'var(--muted)', fontSize: 12 }}>{t.note || t.reference || ''}</div></td>
              <td className={t.amount >= 0 ? 'amount-pos' : 'amount-neg'} style={{ whiteSpace: 'nowrap' }}>{t.amount >= 0 ? '+' : '−'}{money(Math.abs(t.amount))}</td>
              <td><StatusTag status={t.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function BannerSlot({ banners }) {
  const [idx, setIdx] = React.useState(0);
  const list = banners || [];
  React.useEffect(() => {
    if (list.length < 2) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % list.length), 5000);
    return () => clearInterval(t);
  }, [list.length]);
  if (!list.length) return null;
  const b = list[idx % list.length];
  return (
    <Link to={b.link || '/deposit'} className="hero" style={{ background: b.gradient || undefined }} data-testid="hero-banner">
      <div className="hero-slide">
        <span className="hero-badge">Bissas Betting</span>
        <h2>{b.title}</h2>
        {b.subtitle && <p>{b.subtitle}</p>}
        <span className="hero-cta">{b.cta_text || 'View More'} →</span>
      </div>
      <div className="hero-dots">
        {list.map((_, i) => <i key={i} className={i === idx ? 'on' : ''} onClick={(e) => { e.preventDefault(); setIdx(i); }} />)}
      </div>
    </Link>
  );
}

export function SettingsGate({ children }) {
  const { site } = useSite();
  if (String(site.settings.maintenance) === '1') {
    return (
      <div className="container page" style={{ textAlign: 'center' }}>
        <div className="card" style={{ maxWidth: 480, margin: '40px auto' }}>
          <Icon name="shield" size={40} style={{ color: 'var(--gold)', margin: '0 auto 10px' }} />
          <h2 style={{ marginBottom: 8 }}>Under Maintenance</h2>
          <p style={{ color: 'var(--muted)' }}>We are upgrading our systems. Please come back shortly.</p>
        </div>
      </div>
    );
  }
  return children;
}
