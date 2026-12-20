import React from 'react';
import { Routes, Route, Link, NavLink, useLocation } from 'react-router-dom';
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

const TOP_NAV = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/games', label: 'Games', icon: 'game' },
  { to: '/sports', label: 'Sports', icon: 'sports' },
  { to: '/live', label: 'Live', icon: 'live' },
  { to: '/promotion', label: 'Promotion', icon: 'gift' },
  { to: '/invite', label: 'Invite', icon: 'invite' },
  { to: '/deposit', label: 'Deposit', icon: 'deposit' },
  { to: '/withdraw', label: 'Withdrawal', icon: 'withdraw' },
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
  { to: '/account?tab=history', label: 'History', icon: 'clock', color: '#06b6d4' },
  { to: '/account?tab=bank', label: 'Bank', icon: 'bank', color: '#ec4899' },
  { to: '/account?tab=vip', label: 'VIP Club', icon: 'star', color: '#eab308' },
];

function Header() {
  const { user } = useAuth();
  const { site } = useSite();
  const money = useMoney();
  const loc = useLocation();
  const s = site.settings;
  return (
    <header className="header">
      <div className="header-inner">
        <Link to="/" className="brand">
          <span className="brand-mark"><Icon name="bolt" size={18} /></span>
          <span className="brand-text">{s.site_name || 'Bissas Betting'}</span>
        </Link>
        <nav className="top-nav">
          {TOP_NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => 'top-link' + (isActive ? ' active' : '')}>{n.label}</NavLink>
          ))}
        </nav>
        <div className="header-right">
          <Link to="/account" className="balance-chip" title="My Account">
            <Icon name="wallet" size={16} />
            <span>{user ? money(user.balance) : 'Login'}</span>
          </Link>
          {s.admin_button === '1' && (
            <Link to="/admin" className="icon-btn" title="Admin Panel"><Icon name="shield" size={19} /></Link>
          )}
          {!user && loc.pathname !== '/login' && (
            <Link to="/login" className="btn btn-gold btn-sm desktop-only">Login</Link>
          )}
        </div>
      </div>
    </header>
  );
}

function BottomNav() {
  const loc = useLocation();
  return (
    <nav className="bottom-nav">
      {BOTTOM_NAV.map((n) => {
        const active = n.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(n.to);
        return (
          <NavLink key={n.to} to={n.to} className={'bn-item' + (active ? ' active' : '')}>
            <Icon name={n.icon} size={21} />
            <span>{n.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}

function Footer() {
  const { site } = useSite();
  const s = site.settings;
  return (
    <footer className="footer">
      <div className="footer-inner">
        <div>
          <div className="brand" style={{ marginBottom: 10 }}>
            <span className="brand-mark"><Icon name="bolt" size={18} /></span>
            <span className="brand-text">{s.site_name || 'Bissas Betting'}</span>
          </div>
          <p className="footer-note">
            {s.footer_text || 'Play responsibly. 18+ only. All deposits and withdrawals are verified by our risk team.'}
          </p>
          <p className="footer-note" style={{ marginTop: 8 }}>
            Support: <b>{s.support_phone || '—'}</b> · <b>{s.support_email || '—'}</b>
          </p>
        </div>
        <div className="footer-cols">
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
            <Link to="/invite">Invite & Earn</Link>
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
      </div>
      <div className="footer-bottom">© {new Date().getFullYear()} {s.site_name || 'Bissas Betting'}. All rights reserved.</div>
    </footer>
  );
}

function QuickAccess() {
  return (
    <section className="quick-grid" aria-label="Quick access">
      {QUICK.map((q) => (
        <Link key={q.label} to={q.to} className="quick-item">
          <span className="quick-ico" style={{ background: `linear-gradient(135deg, ${q.color}, ${q.color}99)` }}><Icon name={q.icon} size={22} /></span>
          <span>{q.label}</span>
        </Link>
      ))}
    </section>
  );
}

function Shell({ children }) {
  return (
    <div className="app-shell">
      <Header />
      <SettingsGate>{children}</SettingsGate>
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
      <Route path="*" element={
        <Shell>
          <Routes>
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
            <Route path="*" element={<Loading text="Page not found" />} />
          </Routes>
        </Shell>
      } />
    </Routes>
  );
}
