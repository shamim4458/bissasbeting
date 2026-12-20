import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { get, post, put, del, fmtDate } from '../api';
import { useAuth, useMoney, useToast } from '../store';
import { RequireAuth, Loading, Empty, StatusTag, TxTable, StatCard } from '../components';

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'profile', label: 'Profile' },
  { key: 'wallet', label: 'Transactions' },
  { key: 'bank', label: 'Bank Accounts' },
  { key: 'vip', label: 'VIP' },
  { key: 'bets', label: 'My Bets' },
];

function AccountInner() {
  const auth = useAuth();
  const navigate = useNavigate();
  const handleLogout = async () => {
    await auth.logout();
    navigate('/', { replace: true });
  };
  const [tab, setTab] = useState('overview');
  const [wallet, setWallet] = useState(null);
  const [txs, setTxs] = useState(null);
  const [accounts, setAccounts] = useState(null);
  const [vip, setVip] = useState(null);
  const [gbets, setGbets] = useState(null);
  const [sbets, setSbets] = useState(null);

  useEffect(() => {
    get('/me/wallet').then(setWallet).catch(() => setWallet({}));
    get('/me/transactions').then((d) => setTxs(d.transactions || [])).catch(() => setTxs([]));
    get('/me/bank-accounts').then((d) => setAccounts(d.accounts || [])).catch(() => setAccounts([]));
    get('/me/vip').then(setVip).catch(() => setVip(null));
    get('/me/game-bets').then((d) => setGbets(d.bets || [])).catch(() => setGbets([]));
    get('/me/sports-bets').then((d) => setSbets(d.bets || [])).catch(() => setSbets([]));
  }, []);

  const reloadAccounts = useCallback(() => {
    get('/me/bank-accounts').then((d) => setAccounts(d.accounts || [])).catch(() => {});
  }, []);

  const reloadVip = useCallback(() => {
    get('/me/vip').then(setVip).catch(() => {});
    if (auth.refresh) auth.refresh();
  }, [auth]);

  return (
    <div className="page">
      <h1 className="page-title">My Account</h1>
      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.key} className={'tab' + (tab === t.key ? ' on' : '')} onClick={() => setTab(t.key)}>{t.label}</button>
        ))}
      </div>

      {tab === 'overview' && (
        <div>
          <div className="stat-grid" style={{ marginBottom: 14 }}>
            <div className="card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className="winner-avatar" style={{ width: 46, height: 46, fontSize: 20 }}>
                  {(auth.user?.username || 'U').slice(0, 1).toUpperCase()}
                </div>
                <div>
                  <b style={{ fontSize: 16 }}>{auth.user?.username}</b>
                  <div style={{ color: 'var(--muted)', fontSize: 12 }}>ID #{auth.user?.id} · {auth.user?.role?.toUpperCase()}</div>
                </div>
              </div>
              <div style={{ marginTop: 10, fontSize: 12, color: 'var(--muted)' }}>
                Joined: {fmtDate(auth.user?.created_at)} &nbsp;|&nbsp; Referral code: <b style={{ color: 'var(--gold)' }}>{auth.user?.referral_code || '—'}</b>
              </div>
            </div>
            <StatCard label="Balance" value={useMoney()(wallet?.balance ?? auth.user?.balance ?? 0)} hint={wallet ? `Locked: ${useMoney()(wallet.locked_balance || 0)}` : ''} />
            <StatCard label="Total Turnover" value={useMoney()(wallet?.turnover ?? auth.user?.turnover ?? 0)} hint="Lifetime bets" />
            <StatCard label="VIP Level" value={`L${vip?.vip_level ?? auth.user?.vip_level ?? 1} · ${vip?.current?.name || 'Player'}`} hint={vip?.current?.perks || ''} />
          </div>
          <div className="stat-grid">
            <div className="card">
              <b style={{ display: 'block', marginBottom: 8 }}>Quick Actions</b>
              <div className="chips">
                <button className="btn sm" onClick={() => navigate('/deposit')}>Deposit</button>
                <button className="btn sm ghost" onClick={() => navigate('/withdraw')}>Withdrawal</button>
                <button className="btn sm ghost" onClick={() => navigate('/games')}>Play Games</button>
                <button className="btn sm ghost" onClick={() => navigate('/sports')}>Sports Bet</button>
                <button className="btn sm ghost" onClick={() => navigate('/invite')}>Invite &amp; Earn</button>
                <button className="btn sm ghost" onClick={handleLogout}>Logout</button>
              </div>
            </div>
            <div className="card" style={{ gridColumn: 'span 2' }}>
              <b style={{ display: 'block', marginBottom: 8 }}>Recent Transactions</b>
              {txs === null ? <Loading /> : <TxTable rows={(txs || []).slice(0, 5)} />}
            </div>
          </div>
        </div>
      )}

      {tab === 'profile' && <ProfileTab />}
      {tab === 'wallet' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Transaction History</h3>
          {txs === null ? <Loading /> : txs.length === 0 ? <Empty text="No transactions yet." /> : <TxTable rows={txs} />}
        </div>
      )}
      {tab === 'bank' && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Bank &amp; Mobile Banking Accounts</h3>
          {accounts === null ? <Loading /> : <BankAccounts accounts={accounts} reload={reloadAccounts} />}
        </div>
      )}
      {tab === 'vip' && <VipTab vip={vip} reload={reloadVip} />}
      {tab === 'bets' && (
        <div>
          <div className="card" style={{ marginBottom: 14 }}>
            <h3 style={{ marginTop: 0 }}>Casino Game Bets</h3>
            {gbets === null ? <Loading /> : gbets.length === 0 ? <Empty text="No game bets yet." /> : (
              <div className="table-wrap">
                <table className="tbl">
                  <thead><tr><th>Date</th><th>Game</th><th>Stake</th><th>Multiplier</th><th>Payout</th><th>Result</th></tr></thead>
                  <tbody>
                    {gbets.map((b) => (
                      <tr key={b.id}>
                        <td>{fmtDate(b.created_at)}</td>
                        <td>{b.game_title}</td>
                        <td>{useMoney()(b.stake)}</td>
                        <td>x{b.multiplier}</td>
                        <td className={b.result === 'win' ? 'amount-pos' : 'amount-neg'}>{useMoney()(b.payout)}</td>
                        <td><StatusTag status={b.result} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Sports Bets</h3>
            {sbets === null ? <Loading /> : sbets.length === 0 ? <Empty text="No sports bets yet." /> : (
              <div className="table-wrap">
                <table className="tbl">
                  <thead><tr><th>Date</th><th>Match / Pick</th><th>Odds</th><th>Stake</th><th>Payout</th><th>Status</th></tr></thead>
                  <tbody>
                    {sbets.map((b) => (
                      <tr key={b.id}>
                        <td>{fmtDate(b.created_at)}</td>
                        <td>{b.bet_label}</td>
                        <td>x{b.odds}</td>
                        <td>{useMoney()(b.stake)}</td>
                        <td>{useMoney()(b.payout || 0)}</td>
                        <td><StatusTag status={b.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ProfileTab() {
  const auth = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState(auth.user?.email || '');
  const [phone, setPhone] = useState(auth.user?.phone || '');
  const [cur, setCur] = useState('');
  const [np, setNp] = useState('');
  const [np2, setNp2] = useState('');
  const [msg, setMsg] = useState(null);
  const [msg2, setMsg2] = useState(null);
  const [busy, setBusy] = useState(false);

  async function saveProfile(e) {
    e.preventDefault();
    setMsg(null); setBusy(true);
    try {
      const d = await put('/auth/profile', { email, phone });
      if (auth.setUser && d.user) auth.setUser(d.user);
      else if (auth.refresh) auth.refresh();
      setMsg({ type: 'ok', text: 'Profile updated successfully.' });
    } catch (err) { setMsg({ type: 'error', text: err.message }); }
    finally { setBusy(false); }
  }

  async function savePassword(e) {
    e.preventDefault();
    setMsg2(null);
    if (np.length < 6) { setMsg2({ type: 'error', text: 'New password must be at least 6 characters.' }); return; }
    if (np !== np2) { setMsg2({ type: 'error', text: 'Passwords do not match.' }); return; }
    try {
      await put('/auth/password', { current_password: cur, new_password: np });
      setCur(''); setNp(''); setNp2('');
      setMsg2({ type: 'ok', text: 'Password changed successfully.' });
      toast('Password updated');
    } catch (err) { setMsg2({ type: 'error', text: err.message }); }
  }

  return (
    <div className="stat-grid">
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Edit Profile</h3>
        {msg && <div className={'alert ' + (msg.type === 'ok' ? 'ok' : 'error')}>{msg.text}</div>}
        <form onSubmit={saveProfile}>
          <div className="field"><label>Username</label><input className="input" value={auth.user?.username || ''} disabled /></div>
          <div className="field"><label>Phone</label><input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" /></div>
          <div className="field"><label>Email</label><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></div>
          <button className="btn" disabled={busy}>{busy ? 'Saving...' : 'Save Changes'}</button>
        </form>
      </div>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Change Password</h3>
        {msg2 && <div className={'alert ' + (msg2.type === 'ok' ? 'ok' : 'error')}>{msg2.text}</div>}
        <form onSubmit={savePassword}>
          <div className="field"><label>Current Password</label><input className="input" type="password" value={cur} onChange={(e) => setCur(e.target.value)} /></div>
          <div className="field"><label>New Password</label><input className="input" type="password" value={np} onChange={(e) => setNp(e.target.value)} /></div>
          <div className="field"><label>Confirm New Password</label><input className="input" type="password" value={np2} onChange={(e) => setNp2(e.target.value)} /></div>
          <button className="btn" disabled={!cur || !np}>Update Password</button>
        </form>
      </div>
    </div>
  );
}

function BankAccounts({ accounts, reload }) {
  const money = useMoney();
  const toast = useToast();
  const [type, setType] = useState('bkash');
  const [name, setName] = useState('');
  const [num, setNum] = useState('');
  const [bank, setBank] = useState('');
  const [branch, setBranch] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  async function add(e) {
    e.preventDefault();
    setErr(null); setBusy(true);
    try {
      await post('/me/bank-accounts', { account_type: type, account_name: name, account_number: num, bank_name: bank, branch });
      setName(''); setNum(''); setBank(''); setBranch('');
      reload();
      toast('Account added');
    } catch (er) { setErr(er.message); }
    finally { setBusy(false); }
  }

  async function setDefault(id) {
    try { await put(`/me/bank-accounts/${id}/default`, {}); reload(); toast('Default account updated'); }
    catch (er) { toast(er.message); }
  }

  async function remove(id) {
    try { await del(`/me/bank-accounts/${id}`); reload(); toast('Account removed'); }
    catch (er) { toast(er.message); }
  }

  return (
    <div>
      {accounts.length === 0 ? <Empty text="No accounts added yet. Add a bKash/Nagad/Rocket or bank account for withdrawals." /> : (
        <div className="menu-list" style={{ marginBottom: 14 }}>
          {accounts.map((a) => (
            <div className="menu-row" key={a.id}>
              <div>
                <b style={{ textTransform: 'capitalize' }}>{a.account_type}</b>{a.is_default ? <span className="tag ok" style={{ marginLeft: 8 }}>Default</span> : null}
                <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                  {a.account_name} · {a.account_number}{a.bank_name ? ` · ${a.bank_name}` : ''}{a.branch ? ` (${a.branch})` : ''}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                {!a.is_default && <button className="btn sm ghost" onClick={() => setDefault(a.id)}>Make Default</button>}
                <button className="btn sm ghost" onClick={() => remove(a.id)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}
      <h4 style={{ marginBottom: 8 }}>Add New Account</h4>
      {err && <div className="alert error">{err.text || err}</div>}
      <form onSubmit={add}>
        <div className="form-row">
          <div className="field" style={{ flex: 1 }}>
            <label>Account Type</label>
            <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="bkash">bKash</option>
              <option value="nagad">Nagad</option>
              <option value="rocket">Rocket</option>
              <option value="bank">Bank</option>
            </select>
          </div>
          <div className="field" style={{ flex: 1 }}>
            <label>Account Holder Name</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="field" style={{ flex: 1 }}>
            <label>Account / Mobile Number</label>
            <input className="input" value={num} onChange={(e) => setNum(e.target.value)} placeholder="01XXXXXXXXX" required />
          </div>
        </div>
        {type === 'bank' && (
          <div className="form-row">
            <div className="field" style={{ flex: 1 }}><label>Bank Name</label><input className="input" value={bank} onChange={(e) => setBank(e.target.value)} required /></div>
            <div className="field" style={{ flex: 1 }}><label>Branch</label><input className="input" value={branch} onChange={(e) => setBranch(e.target.value)} /></div>
          </div>
        )}
        <button className="btn" disabled={busy}>{busy ? 'Adding...' : 'Add Account'}</button>
      </form>
    </div>
  );
}

function VipTab({ vip, reload }) {
  const money = useMoney();
  const toast = useToast();
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!vip) return <Loading />;
  const { current, next, levels, turnover } = vip;
  const from = Number(current?.min_turnover || 0);
  const to = next ? Number(next.min_turnover) : null;
  const pct = to ? Math.max(0, Math.min(100, ((turnover - from) / Math.max(1, to - from)) * 100)) : 100;

  async function claim() {
    setErr(null); setBusy(true);
    try {
      const d = await post('/me/vip/claim', {});
      toast(d.message || 'Claimed');
      reload();
    } catch (er) { setErr(er.message); }
    finally { setBusy(false); }
  }

  return (
    <div>
      <div className="card vip-card" style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <small style={{ color: 'var(--muted)' }}>Your VIP Level</small>
            <div style={{ fontSize: 26, color: 'var(--gold)' }}>L{vip.vip_level} · {current?.name}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <small style={{ color: 'var(--muted)' }}>Weekly Bonus</small>
            <div style={{ fontSize: 20 }}>{money(current?.weekly_bonus || 0)}</div>
          </div>
        </div>
        <div style={{ marginTop: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--muted)' }}>
            <span>Turnover: {money(turnover)}</span>
            <span>{next ? `Next: ${next.name} at ${money(to)}` : 'Max level reached 🎉'}</span>
          </div>
          <div className="progress"><div style={{ width: pct + '%' }} /></div>
        </div>
        <div style={{ marginTop: 12, color: 'var(--muted)', fontSize: 13 }}>
          Cashback: <b style={{ color: 'var(--green2)' }}>{current?.cashback_percent || 0}%</b> &nbsp;|&nbsp; Perks: {current?.perks || '—'}
        </div>
        {err && <div className="alert error">{err.text || err}</div>}
        <button className="btn" style={{ marginTop: 12 }} disabled={!vip.can_claim || busy} onClick={claim}>
          {busy ? 'Claiming...' : vip.can_claim ? `Claim Weekly Bonus (${money(current?.weekly_bonus || 0)})` : 'Bonus claimed — available again in 24h'}
        </button>
      </div>
      <div className="vip-grid">
        {levels.map((l) => (
          <div className={'vip-level card' + (l.level === vip.vip_level ? ' on' : '')} key={l.level}>
            <b>L{l.level} · {l.name}</b>
            <div style={{ color: 'var(--muted)', fontSize: 12.5 }}>Min turnover: {money(l.min_turnover)}</div>
            <div style={{ fontSize: 12.5 }}>Cashback: <b style={{ color: 'var(--green2)' }}>{l.cashback_percent}%</b></div>
            <div style={{ fontSize: 12.5 }}>Weekly bonus: <b style={{ color: 'var(--gold)' }}>{money(l.weekly_bonus)}</b></div>
            <div style={{ color: 'var(--muted)', fontSize: 12 }}>{l.perks}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Account() {
  return <RequireAuth><AccountInner /></RequireAuth>;
}
