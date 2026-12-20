import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, post } from '../api';
import { useAuth, useToast, useSite } from '../store';

function AuthShell({ title, sub, children }) {
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-logo">
          <span className="brand-logo">B</span>
          <div>
            <div className="brand-name">BISSAS</div>
            <div className="brand-sub">BETTING · CASINO · SPORTS</div>
          </div>
        </div>
        <h1 style={{ margin: '4px 0 2px', fontSize: 20 }}>{title}</h1>
        <p style={{ color: 'var(--muted)', fontSize: 13, margin: '0 0 16px' }}>{sub}</p>
        {children}
      </div>
    </div>
  );
}

export function Login() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const next = params.get('next') || '/';
  const ref = params.get('ref');

  useEffect(() => {
    if (ref) localStorage.setItem('bb_ref', ref);
    if (auth.user) navigate(next, { replace: true });
  }, [auth.user, navigate, next, ref]);

  async function submit(e) {
    e.preventDefault();
    setErr(null); setBusy(true);
    try {
      const d = await post('/auth/login', { identifier: identifier.trim(), password });
      auth.setUser(d.user);
      if (auth.refresh) await auth.refresh();
      navigate(auth.user?.role === 'admin' && next === '/' ? '/admin' : next, { replace: true });
    } catch (er) {
      setErr(er.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Welcome Back" sub="Login to your Bissas account to play, deposit and withdraw.">
      {err && <div className="alert error">{err}</div>}
      <form onSubmit={submit}>
        <div className="field">
          <label>Username or Phone</label>
          <input className="input" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="Your username or 01XXXXXXXXX" required autoComplete="username" />
        </div>
        <div className="field">
          <label>Password</label>
          <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" required autoComplete="current-password" />
        </div>
        <button className="btn" style={{ width: '100%' }} disabled={busy}>{busy ? 'Logging in...' : 'Login'}</button>
      </form>
      <p style={{ marginTop: 14, fontSize: 13, color: 'var(--muted)', textAlign: 'center' }}>
        Don&apos;t have an account? <Link to={'/register' + (params.get('next') ? '?next=' + encodeURIComponent(next) : '') + (ref ? '&ref=' + encodeURIComponent(ref) : '')} style={{ color: 'var(--gold)' }}>Register Now</Link>
      </p>
    </AuthShell>
  );
}

export function Register() {
  const auth = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [referral, setReferral] = useState(params.get('ref') || localStorage.getItem('bb_ref') || '');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const next = params.get('next') || '/';

  useEffect(() => {
    if (auth.user) navigate(next, { replace: true });
  }, [auth.user, navigate, next]);

  async function submit(e) {
    e.preventDefault();
    setErr(null);
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) { setErr('Username must be 3-20 characters (letters, numbers, underscore).'); return; }
    if (password.length < 6) { setErr('Password must be at least 6 characters.'); return; }
    if (password !== confirm) { setErr('Passwords do not match.'); return; }
    setBusy(true);
    try {
      const d = await post('/auth/register', {
        username: username.trim(), phone: phone.trim() || undefined, email: email.trim() || undefined,
        password, referral: referral.trim() || undefined,
      });
      auth.setUser(d.user);
      if (auth.refresh) await auth.refresh();
      toast('Account created successfully!');
      navigate(next, { replace: true });
    } catch (er) {
      setErr(er.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Create Your Account" sub="Join Bissas Betting — sign up bonus, referral commission and VIP rewards.">
      {err && <div className="alert error">{err}</div>}
      <form onSubmit={submit}>
        <div className="field">
          <label>Username</label>
          <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="3-20 characters" required autoComplete="username" />
        </div>
        <div className="form-row">
          <div className="field" style={{ flex: 1 }}>
            <label>Phone (optional)</label>
            <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" />
          </div>
          <div className="field" style={{ flex: 1 }}>
            <label>Email (optional)</label>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </div>
        </div>
        <div className="form-row">
          <div className="field" style={{ flex: 1 }}>
            <label>Password</label>
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Min 6 characters" required autoComplete="new-password" />
          </div>
          <div className="field" style={{ flex: 1 }}>
            <label>Confirm Password</label>
            <input className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Repeat password" required autoComplete="new-password" />
          </div>
        </div>
        <div className="field">
          <label>Referral Code (optional)</label>
          <input className="input" value={referral} onChange={(e) => setReferral(e.target.value)} placeholder="Friend's referral code" />
        </div>
        <button className="btn" style={{ width: '100%' }} disabled={busy}>{busy ? 'Creating account...' : 'Register'}</button>
      </form>
      <p style={{ marginTop: 14, fontSize: 13, color: 'var(--muted)', textAlign: 'center' }}>
        Already have an account? <Link to="/login" style={{ color: 'var(--gold)' }}>Login</Link>
      </p>
    </AuthShell>
  );
}

export default Login;
