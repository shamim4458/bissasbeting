import React from 'react';
import { Routes, Route, Outlet, Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, useSite, useMoney } from './store';
import { Icon } from './icons';
import { Loading, SettingsGate } from './components';

import Home from './pages/Home';
import Games from './pages/Games';
import GamePlay from './pages/GamePlay';
import Sports from './pages/Sports';
import Live from './pages/Live';
import Promotions from './pages/Promotions';
import Invite from './pages/Invite';
import Deposit from './pages/Deposit';
import Withdraw from './pages/Withdraw';
import Account from './pages/Account';
import { Login, Register } from './pages/Auth';
import Admin from './pages/Admin';

export const TOP_NAV = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/games', label: 'Games', icon: 'game' },
  { to: '/sports', label: 'Sports', icon: 'sports' },
  { to: '/live', label: 'Live', icon: 'live' },
  { to: '/promotion', label: 'Promotion', icon: 'gift' },
  { to: '/invite', label: 'Invite', icon: 'invite' },
  { to: '/deposit', label: 'Deposit', icon: 'deposit' },
  { to: '/withdraw', label: 'Withdrawal', icon: 'withdraw' },
  { to: '/account', label: 'My Account', icon: 'user' },
];
const BOTTOM_NAV = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/games', label: 'Games', icon: 'game' },
  { to: '/sports', label: 'Sports', icon: 'sports' },
  { to: '/live', label: 'Live', icon: 'live' },
  { to: '/account', label: 'Account', icon: 'user' },
];
const QUICK = [
  { to: '/deposit', label: 'Deposit', icon: 'deposit', color: '#16b76a' },
  { to: '/withdraw', label: 'Withdrawal', icon: 'withdraw', color: '#3b82f6' },
  { to: '/promotion', label: 'Promotion', icon: 'gift', color: '#f6c343' },
  { to: '/invite', label: 'Invite', icon: 'invite', color: '#8b5cf6' },
  { to: '/account', label: 'My Account', icon: 'user', color: '#f97316' },
  { to: '/games', label: 'Games', icon: 'game', color: '#ec4899' },
  { to: '/sports', label: 'Sports', icon: 'sports', color: '#06b6d4' },
  { to: '/account?tab=vip', label: 'VIP Club', icon: 'star', color: '#eab308' },
];

function Brand({ s }) {
  return (
    <Link to="/" className="brand" aria-label="Home">
      <span className="brand-logo">B</span>
      <span>
        <div className="brand-name">BISSAS <span>BETTING</span></div>
        <div className="brand-sub">{s.tagline || 'Play Smart. Win Big.'}</div>
      </span>
    </Link>
  );
}

function Header() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { site } = useSite();
  const money = useMoney();
  const s = site.settings;
  return (
    <header className="topbar">
      <div className="container topbar-inner">
        <Brand s={s} />
        <nav className="topnav" aria-label="Main navigation">
          {TOP_NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="top-actions">
          <Link to="/account?tab=wallet" className="balance-chip" title="My wallet">
            <Icon name="wallet" size={16} />
            <span>
              <small>My Account</small>
              {user ? money(user.balance) : 'Login'}
            </span>
          </Link>
          {user?.role === 'admin' && (
            <Link to="/admin" className="icon-btn" title="Admin Panel"><Icon name="shield" size={19} /></Link>
          )}
          {user && (
            <button
              type="button"
              className="btn sm ghost desktop-only"
              onClick={async () => { await logout(); navigate('/', { replace: true }); }}
            >Logout</button>
          )}
          {!user && (
            <>
              <Link to="/login" className="btn sm ghost desktop-only">Login</Link>
              <Link to="/register" className="btn sm desktop-only">Register</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

function BottomNav() {
  const loc = useLocation();
  return (
    <>
      <Link to="/deposit" className="fab-deposit">＋ Deposit</Link>
      <nav className="bottom-nav" aria-label="Mobile navigation">
        {BOTTOM_NAV.map((n) => {
          const active = n.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(n.to);
          return (
            <NavLink key={n.to} to={n.to} className={active ? 'active' : ''}>
              <span className="bn-icon"><Icon name={n.icon} size={21} /></span>
              <span>{n.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </>
  );
}

function Footer() {
  const { site } = useSite();
  const s = site.settings;
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <div className="brand" style={{ marginBottom: 10 }}>
              <span className="brand-logo">B</span>
              <span><div className="brand-name">BISSAS <span>BETTING</span></div></span>
            </div>
            <p>Live sports betting, instant games, daily promotions and fast withdrawals. Trusted by thousands of players.</p>
            <p style={{ marginTop: 8 }}>
              <Icon name="headset" size={13} /> {s.support_phone || '—'} · {s.support_email || '—'}
            </p>
          </div>
          <div>
            <h4>Play</h4>
            <Link to="/games">Games</Link>
            <Link to="/sports">Sports</Link>
            <Link to="/live">Live</Link>
            <Link to="/promotion">Promotions</Link>
          </div>
          <div>
            <h4>Wallet</h4>
            <Link to="/deposit">Deposit</Link>
            <Link to="/withdraw">Withdrawal</Link>
            <Link to="/invite">Invite &amp; Earn</Link>
            <Link to="/account">My Account</Link>
          </div>
          <div>
            <h4>Account</h4>
            <Link to="/login">Login</Link>
            <Link to="/register">Register</Link>
            <Link to="/account?tab=bank">Bank Accounts</Link>
            <Link to="/account?tab=vip">VIP Club</Link>
          </div>
        </div>
        <div className="responsible">
          <b>18+</b> · Play responsibly. {s.site_notice || 'Deposits are verified by our team within a few minutes.'}
        </div>
        <div style={{ marginTop: 12, textAlign: 'center' }}>
          © {new Date().getFullYear()} {s.site_name || 'BISSAS BETTING'}. All rights reserved.
        </div>
      </div>
    </footer>
  );
}

function QuickAccess() {
  return (
    <section className="section" aria-label="Quick access">
      <div className="quick-grid">
        {QUICK.map((q) => (
          <Link key={q.label} to={q.to} className="quick-item">
            <span className="quick-icon" style={{ background: `linear-gradient(135deg, ${q.color}, ${q.color}99)` }}>
              <Icon name={q.icon} size={21} />
            </span>
            <span>{q.label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function Shell() {
  return (
    <div className="app-shell">
      <Header />
      <main className="container">
        <SettingsGate>
          <Outlet />
        </SettingsGate>
      </main>
      <Footer />
      <BottomNav />
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/admin/*" element={<Admin />} />
      <Route element={<Shell />}>
        <Route path="/" element={<Home QuickAccess={QuickAccess} />} />
        <Route path="/games" element={<Games />} />
        <Route path="/games/:slug" element={<GamePlay />} />
        <Route path="/sports" element={<Sports />} />
        <Route path="/live" element={<Live />} />
        <Route path="/promotion" element={<Promotions />} />
        <Route path="/promotions" element={<Promotions />} />
        <Route path="/invite" element={<Invite />} />
        <Route path="/deposit" element={<Deposit />} />
        <Route path="/withdraw" element={<Withdraw />} />
        <Route path="/account" element={<Account />} />
        <Route path="*" element={<div className="page"><div className="card empty">Page not found. <Link to="/" className="see-all">Go home</Link></div></div>} />
      </Route>
    </Routes>
  );
}
