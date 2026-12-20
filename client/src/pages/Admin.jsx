import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { get, post, put, del, fmtDate } from '../api';
import { useAuth, useMoney, useToast, useSite } from '../store';
import { Loading, Empty, StatusTag, TxTable, StatCard } from '../components';

const NAV = [
  { key: 'overview', label: 'Overview', icon: '📊' },
  { key: 'users', label: 'Users', icon: '👥' },
  { key: 'deposits', label: 'Deposits', icon: '💰' },
  { key: 'withdrawals', label: 'Withdrawals', icon: '🏧' },
  { key: 'games', label: 'Games', icon: '🎮' },
  { key: 'sports', label: 'Sports', icon: '⚽' },
  { key: 'banners', label: 'Banners', icon: '🖼️' },
  { key: 'promotions', label: 'Promotions', icon: '🎁' },
  { key: 'vip', label: 'VIP Levels', icon: '👑' },
  { key: 'settings', label: 'Settings', icon: '⚙️' },
  { key: 'transactions', label: 'Transactions', icon: '🧾' },
];

function Modal({ title, onClose, children }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>{title}</h3>
          <button type="button" className="icon-btn" onClick={onClose}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Fld({ label, children, style }) {
  return <div className="field" style={style}><label>{label}</label>{children}</div>;
}

function Panel({ title, actions, children }) {
  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <h3 style={{ margin: 0 }}>{title}</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{actions}</div>
      </div>
      {children}
    </div>
  );
}

/* ------------------------------- Overview ------------------------------- */
function Overview({ goto }) {
  const money = useMoney();
  const [s, setS] = useState(null);
  useEffect(() => { get('/admin/stats').then(setS).catch(() => setS({})); }, []);
  if (!s) return <Loading />;
  return (
    <div>
      <div className="stat-grid">
        <StatCard label="Total Users" value={s.users} hint={`${s.blocked_users} blocked`} />
        <StatCard label="Wallet Balance" value={money(s.total_balance)} />
        <StatCard label="Approved Deposits" value={money(s.total_deposits)} />
        <StatCard label="Approved Withdrawals" value={money(s.total_withdrawals)} />
        <StatCard label="Total Turnover" value={money(s.total_turnover)} />
        <StatCard label="Games" value={s.games} hint={`${s.total_bets} total bets`} />
        <div className="card stat-card" style={{ cursor: 'pointer' }} onClick={() => goto('deposits', 'pending')}>
          <div className="stat-label">Pending Deposits</div>
          <div className="stat-val" style={{ color: s.pending_deposits ? 'var(--gold)' : undefined }}>{s.pending_deposits}</div>
        </div>
        <div className="card stat-card" style={{ cursor: 'pointer' }} onClick={() => goto('withdrawals', 'pending')}>
          <div className="stat-label">Pending Withdrawals</div>
          <div className="stat-val" style={{ color: s.pending_withdrawals ? 'var(--gold)' : undefined }}>{s.pending_withdrawals}</div>
        </div>
      </div>
      <div className="stat-grid" style={{ marginTop: 14 }}>
        <Panel title="Recent Users" actions={<button className="btn sm ghost" onClick={() => goto('users')}>All Users</button>}>
          {(s.recent_users || []).map((u) => (
            <div className="winner-row" key={u.id}>
              <div className="winner-avatar">{u.username.slice(0, 1).toUpperCase()}</div>
              <div className="winner-info"><div className="winner-name">{u.username}</div><div className="winner-game">{u.phone || '—'} · {fmtDate(u.created_at)}</div></div>
              <div className="winner-payout">{money(u.balance)}</div>
            </div>
          ))}
        </Panel>
        <Panel title="Recent Transactions" actions={<button className="btn sm ghost" onClick={() => goto('transactions')}>All</button>} style={{ gridColumn: 'span 2' }}>
          <TxTable rows={s.recent_transactions || []} showUser />
        </Panel>
      </div>
    </div>
  );
}

/* -------------------------------- Users -------------------------------- */
function Users({ goto }) {
  const money = useMoney();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [users, setUsers] = useState(null);
  const [edit, setEdit] = useState(null);
  const [adj, setAdj] = useState(null);
  const [err, setErr] = useState(null);

  const load = useCallback((search = '') => {
    get('/admin/users' + (search ? '?search=' + encodeURIComponent(search) : '')).then((d) => setUsers(d.users || [])).catch((e) => { setErr(e.message); setUsers([]); });
  }, []);
  useEffect(() => { load(); }, [load]);

  async function saveEdit(e) {
    e.preventDefault(); setErr(null);
    try {
      await put(`/admin/users/${edit.id}`, {
        email: edit.email, phone: edit.phone, status: edit.status, role: edit.role,
        vip_level: edit.vip_level, password: edit.password || undefined,
      });
      toast('User updated'); setEdit(null); load(q);
    } catch (er) { setErr(er.message); }
  }

  async function saveAdjust(e) {
    e.preventDefault(); setErr(null);
    try {
      await post(`/admin/users/${adj.id}/adjust`, { amount: Number(adj.amount), note: adj.note });
      toast('Balance adjusted'); setAdj(null); load(q);
    } catch (er) { setErr(er.message); }
  }

  async function quickStatus(u, status) {
    try { await put(`/admin/users/${u.id}`, { status }); toast(`User ${status}`); load(q); }
    catch (er) { toast(er.message); }
  }

  return (
    <Panel
      title="User Management"
      actions={
        <>
          <input className="input" style={{ width: 200 }} placeholder="Search username/phone/id" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load(q)} />
          <button className="btn sm" onClick={() => load(q)}>Search</button>
        </>
      }
    >
      {err && <div className="alert error">{err}</div>}
      {users === null ? <Loading /> : users.length === 0 ? <Empty text="No users found." /> : (
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>ID</th><th>User</th><th>Balance</th><th>Turnover</th><th>Dep / Wd</th><th>VIP</th><th>Status</th><th>Role</th><th>Actions</th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>#{u.id}</td>
                  <td><b>{u.username}</b><div style={{ fontSize: 11, color: 'var(--muted)' }}>{u.phone || '—'} {u.email ? '· ' + u.email : ''}</div></td>
                  <td className="amount-pos">{money(u.balance)}</td>
                  <td>{money(u.turnover)}</td>
                  <td style={{ fontSize: 12 }}>{money(u.total_deposits)} / {money(u.total_withdrawals)}</td>
                  <td>L{u.vip_level}</td>
                  <td><StatusTag status={u.status} /></td>
                  <td>{u.role}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      <button className="btn sm ghost" onClick={() => { setEdit({ ...u, password: '' }); setErr(null); }}>Edit</button>
                      <button className="btn sm ghost" onClick={() => { setAdj({ id: u.id, username: u.username, amount: '', note: '' }); setErr(null); }}>Adjust</button>
                      {u.status === 'active'
                        ? <button className="btn sm ghost" onClick={() => quickStatus(u, 'blocked')}>Block</button>
                        : <button className="btn sm ghost" onClick={() => quickStatus(u, 'active')}>Unblock</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {edit && (
        <Modal title={'Edit User · ' + edit.username} onClose={() => setEdit(null)}>
          {err && <div className="alert error">{err}</div>}
          <form onSubmit={saveEdit}>
            <div className="form-row">
              <Fld label="Phone" style={{ flex: 1 }}><input className="input" value={edit.phone || ''} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Fld>
              <Fld label="Email" style={{ flex: 1 }}><input className="input" value={edit.email || ''} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Fld>
            </div>
            <div className="form-row">
              <Fld label="Status" style={{ flex: 1 }}>
                <select className="input" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}><option value="active">active</option><option value="blocked">blocked</option></select>
              </Fld>
              <Fld label="Role" style={{ flex: 1 }}>
                <select className="input" value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value })}><option value="user">user</option><option value="admin">admin</option></select>
              </Fld>
              <Fld label="VIP Level" style={{ flex: 1 }}>
                <input className="input" type="number" min="1" max="10" value={edit.vip_level} onChange={(e) => setEdit({ ...edit, vip_level: e.target.value })} />
              </Fld>
            </div>
            <Fld label="Reset Password (leave blank to keep)"><input className="input" type="text" value={edit.password} onChange={(e) => setEdit({ ...edit, password: e.target.value })} placeholder="New password (min 6 chars)" /></Fld>
            <button className="btn">Save Changes</button>
          </form>
        </Modal>
      )}

      {adj && (
        <Modal title={'Balance Adjustment · ' + adj.username} onClose={() => setAdj(null)}>
          {err && <div className="alert error">{err}</div>}
          <form onSubmit={saveAdjust}>
            <Fld label="Amount (positive to add, negative to deduct)"><input className="input" type="number" step="any" value={adj.amount} onChange={(e) => setAdj({ ...adj, amount: e.target.value })} required /></Fld>
            <Fld label="Note"><input className="input" value={adj.note} onChange={(e) => setAdj({ ...adj, note: e.target.value })} placeholder="Reason for adjustment" /></Fld>
            <button className="btn">Apply Adjustment</button>
          </form>
        </Modal>
      )}
    </Panel>
  );
}

/* ------------------------------ Deposits ------------------------------ */
function Deposits({ initialFilter }) {
  const money = useMoney();
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [filter, setFilter] = useState(initialFilter || 'all');
  const [notes, setNotes] = useState({});

  const load = useCallback(() => {
    get('/admin/deposits').then((d) => setRows(d.deposits || [])).catch(() => setRows([]));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function act(d, action) {
    try {
      await post(`/admin/deposits/${d.id}/${action}`, { note: notes[d.id] || undefined });
      toast(action === 'approve' ? `Deposit #${d.id} approved` : `Deposit #${d.id} rejected`);
      load();
    } catch (er) { toast(er.message); }
  }

  const filtered = (rows || []).filter((d) => filter === 'all' || d.status === filter);
  return (
    <Panel
      title="Deposit Requests"
      actions={
        <div className="chips">
          {['all', 'pending', 'approved', 'rejected'].map((f) => (
            <button key={f} className={'chip' + (filter === f ? ' on' : '')} onClick={() => setFilter(f)}>{f}</button>
          ))}
        </div>
      }
    >
      {rows === null ? <Loading /> : filtered.length === 0 ? <Empty text="No deposit requests." /> : (
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>#</th><th>User</th><th>Method</th><th>Amount</th><th>Bonus</th><th>Sender / TrxID</th><th>Date</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {filtered.map((d) => (
                <tr key={d.id}>
                  <td>#{d.id}</td>
                  <td><b>{d.username}</b><div style={{ fontSize: 11, color: 'var(--muted)' }}>{d.phone || '—'}</div></td>
                  <td style={{ textTransform: 'capitalize' }}>{d.method}</td>
                  <td className="amount-pos">{money(d.amount)}</td>
                  <td>{money(d.bonus || 0)}</td>
                  <td style={{ fontSize: 12 }}>{d.sender_number}<div style={{ color: 'var(--muted)' }}>{d.txn_id}</div></td>
                  <td style={{ fontSize: 12 }}>{fmtDate(d.created_at)}</td>
                  <td><StatusTag status={d.status} /></td>
                  <td>
                    {d.status === 'pending' ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 150 }}>
                        <input className="input" style={{ padding: '6px 8px', fontSize: 12 }} placeholder="Note (optional)" value={notes[d.id] || ''} onChange={(e) => setNotes({ ...notes, [d.id]: e.target.value })} />
                        <div style={{ display: 'flex', gap: 5 }}>
                          <button className="btn sm" onClick={() => act(d, 'approve')}>Approve</button>
                          <button className="btn sm ghost" onClick={() => act(d, 'reject')}>Reject</button>
                        </div>
                      </div>
                    ) : <span style={{ color: 'var(--muted)', fontSize: 12 }}>{d.note || '—'}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

/* ----------------------------- Withdrawals ----------------------------- */
function Withdrawals({ initialFilter }) {
  const money = useMoney();
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [filter, setFilter] = useState(initialFilter || 'all');
  const [notes, setNotes] = useState({});

  const load = useCallback(() => {
    get('/admin/withdrawals').then((d) => setRows(d.withdrawals || [])).catch(() => setRows([]));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function act(w, action) {
    try {
      await post(`/admin/withdrawals/${w.id}/${action}`, { note: notes[w.id] || undefined });
      toast(action === 'approve' ? `Withdrawal #${w.id} approved` : `Withdrawal #${w.id} rejected & refunded`);
      load();
    } catch (er) { toast(er.message); }
  }

  const filtered = (rows || []).filter((w) => filter === 'all' || w.status === filter);
  return (
    <Panel
      title="Withdrawal Requests"
      actions={
        <div className="chips">
          {['all', 'pending', 'approved', 'rejected'].map((f) => (
            <button key={f} className={'chip' + (filter === f ? ' on' : '')} onClick={() => setFilter(f)}>{f}</button>
          ))}
        </div>
      }
    >
      {rows === null ? <Loading /> : filtered.length === 0 ? <Empty text="No withdrawal requests." /> : (
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>#</th><th>User</th><th>Amount</th><th>Account</th><th>Date</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {filtered.map((w) => {
                const acc = w.account_snapshot || {};
                return (
                  <tr key={w.id}>
                    <td>#{w.id}</td>
                    <td><b>{w.username}</b><div style={{ fontSize: 11, color: 'var(--muted)' }}>{w.phone || '—'}</div></td>
                    <td className="amount-neg">{money(w.amount)}</td>
                    <td style={{ fontSize: 12 }}>
                      <b style={{ textTransform: 'capitalize' }}>{acc.account_type}</b> · {acc.account_number}
                      <div style={{ color: 'var(--muted)' }}>{acc.account_name}{acc.bank_name ? ` · ${acc.bank_name}` : ''}{acc.branch ? ` (${acc.branch})` : ''}</div>
                    </td>
                    <td style={{ fontSize: 12 }}>{fmtDate(w.created_at)}</td>
                    <td><StatusTag status={w.status} /></td>
                    <td>
                      {w.status === 'pending' ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 150 }}>
                          <input className="input" style={{ padding: '6px 8px', fontSize: 12 }} placeholder="Note (optional)" value={notes[w.id] || ''} onChange={(e) => setNotes({ ...notes, [w.id]: e.target.value })} />
                          <div style={{ display: 'flex', gap: 5 }}>
                            <button className="btn sm" onClick={() => act(w, 'approve')}>Approve</button>
                            <button className="btn sm ghost" onClick={() => act(w, 'reject')}>Reject</button>
                          </div>
                        </div>
                      ) : <span style={{ color: 'var(--muted)', fontSize: 12 }}>{w.note || '—'}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

/* -------------------------------- Games -------------------------------- */
const EMPTY_GAME = {
  title: '', category: 'originals', provider: 'Bissas Originals', play_type: 'dice', badge: '', color: '#16b76a',
  rtp: 96, min_bet: 10, max_bet: 100000, is_featured: false, status: 'active', sort_order: 50, description: '',
};

function Games() {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [edit, setEdit] = useState(null);
  const [err, setErr] = useState(null);

  const load = useCallback(() => { get('/admin/games').then((d) => setRows(d.games || [])).catch(() => setRows([])); }, []);
  useEffect(() => { load(); }, [load]);

  async function save(e) {
    e.preventDefault(); setErr(null);
    try {
      if (edit.id) await put(`/admin/games/${edit.id}`, edit);
      else await post('/admin/games', edit);
      toast(edit.id ? 'Game updated' : 'Game created');
      setEdit(null); load(); window.dispatchEvent(new Event('bb:refresh'));
    } catch (er) { setErr(er.message); }
  }

  async function remove(g) {
    if (!window.confirm(`Delete game "${g.title}"?`)) return;
    try { await del(`/admin/games/${g.id}`); toast('Game deleted'); load(); window.dispatchEvent(new Event('bb:refresh')); }
    catch (er) { toast(er.message); }
  }

  async function toggle(g) {
    try {
      const next = g.status === 'active' ? 'inactive' : 'active';
      await put(`/admin/games/${g.id}`, { status: next });
      toast(`Game ${next}`); load(); window.dispatchEvent(new Event('bb:refresh'));
    } catch (er) { toast(er.message); }
  }

  return (
    <Panel title="Game Management" actions={<button className="btn sm" onClick={() => { setEdit({ ...EMPTY_GAME }); setErr(null); }}>+ Add Game</button>}>
      {rows === null ? <Loading /> : rows.length === 0 ? <Empty text="No games." /> : (
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>ID</th><th>Title</th><th>Type</th><th>Category</th><th>RTP</th><th>Bet Range</th><th>Featured</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {rows.map((g) => (
                <tr key={g.id}>
                  <td>#{g.id}</td>
                  <td><b>{g.title}</b><div style={{ fontSize: 11, color: 'var(--muted)' }}>/{g.slug} · {g.provider}</div></td>
                  <td>{g.play_type}</td><td>{g.category}</td><td>{g.rtp}%</td>
                  <td style={{ fontSize: 12 }}>{g.min_bet} – {g.max_bet}</td>
                  <td>{g.is_featured ? '⭐' : '—'}</td>
                  <td><StatusTag status={g.status} /></td>
                  <td>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button className="btn sm ghost" onClick={() => { setEdit({ ...g }); setErr(null); }}>Edit</button>
                      <button className="btn sm ghost" onClick={() => toggle(g)}>{g.status === 'active' ? 'Disable' : 'Enable'}</button>
                      <button className="btn sm ghost" onClick={() => remove(g)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {edit && (
        <Modal title={edit.id ? 'Edit Game' : 'Add Game'} onClose={() => setEdit(null)}>
          {err && <div className="alert error">{err}</div>}
          <form onSubmit={save}>
            <div className="form-row">
              <Fld label="Title" style={{ flex: 2 }}><input className="input" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} required /></Fld>
              <Fld label="Slug" style={{ flex: 1 }}><input className="input" value={edit.slug || ''} onChange={(e) => setEdit({ ...edit, slug: e.target.value })} placeholder="auto" /></Fld>
            </div>
            <div className="form-row">
              <Fld label="Play Type" style={{ flex: 1 }}>
                <select className="input" value={edit.play_type} onChange={(e) => setEdit({ ...edit, play_type: e.target.value })}>
                  <option value="dice">Dice</option><option value="coinflip">Coin Flip</option><option value="lucky6">Lucky 6</option><option value="spin">Spin Wheel</option>
                </select>
              </Fld>
              <Fld label="Category" style={{ flex: 1 }}>
                <select className="input" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>
                  <option value="originals">Originals</option><option value="slots">Slots</option><option value="live">Live Casino</option><option value="table">Table</option><option value="crash">Crash</option>
                </select>
              </Fld>
              <Fld label="Provider" style={{ flex: 1 }}><input className="input" value={edit.provider || ''} onChange={(e) => setEdit({ ...edit, provider: e.target.value })} /></Fld>
            </div>
            <div className="form-row">
              <Fld label="RTP %" style={{ flex: 1 }}><input className="input" type="number" step="0.1" value={edit.rtp} onChange={(e) => setEdit({ ...edit, rtp: e.target.value })} /></Fld>
              <Fld label="Min Bet" style={{ flex: 1 }}><input className="input" type="number" value={edit.min_bet} onChange={(e) => setEdit({ ...edit, min_bet: e.target.value })} /></Fld>
              <Fld label="Max Bet" style={{ flex: 1 }}><input className="input" type="number" value={edit.max_bet} onChange={(e) => setEdit({ ...edit, max_bet: e.target.value })} /></Fld>
            </div>
            <div className="form-row">
              <Fld label="Badge" style={{ flex: 1 }}><input className="input" value={edit.badge || ''} onChange={(e) => setEdit({ ...edit, badge: e.target.value })} placeholder="HOT / NEW" /></Fld>
              <Fld label="Accent Color" style={{ flex: 1 }}><input className="input" type="color" value={edit.color || '#16b76a'} onChange={(e) => setEdit({ ...edit, color: e.target.value })} /></Fld>
              <Fld label="Sort Order" style={{ flex: 1 }}><input className="input" type="number" value={edit.sort_order} onChange={(e) => setEdit({ ...edit, sort_order: e.target.value })} /></Fld>
            </div>
            <Fld label="Description"><textarea className="input" rows="2" value={edit.description || ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Fld>
            <div className="form-row" style={{ alignItems: 'center' }}>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', flex: 1 }}>
                <input type="checkbox" checked={!!edit.is_featured} onChange={(e) => setEdit({ ...edit, is_featured: e.target.checked })} /> Featured on home
              </label>
              <Fld label="Status" style={{ flex: 1 }}>
                <select className="input" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}><option value="active">active</option><option value="inactive">inactive</option></select>
              </Fld>
            </div>
            <button className="btn">{edit.id ? 'Save Changes' : 'Create Game'}</button>
          </form>
        </Modal>
      )}
    </Panel>
  );
}

/* -------------------------------- Banners -------------------------------- */
const EMPTY_BANNER = {
  title: '', subtitle: '', cta_text: 'View More', link: '/deposit',
  gradient: 'linear-gradient(120deg,#0f9d58,#0a5c3a)', image_url: '', position: 'home_hero', status: 'active', sort_order: 0,
};

function Banners() {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [edit, setEdit] = useState(null);
  const [err, setErr] = useState(null);

  const load = useCallback(() => { get('/admin/banners').then((d) => setRows(d.banners || [])).catch(() => setRows([])); }, []);
  useEffect(() => { load(); }, [load]);

  async function save(e) {
    e.preventDefault(); setErr(null);
    try {
      if (edit.id) await put(`/admin/banners/${edit.id}`, edit);
      else await post('/admin/banners', edit);
      toast(edit.id ? 'Banner updated' : 'Banner created');
      setEdit(null); load(); window.dispatchEvent(new Event('bb:refresh'));
    } catch (er) { setErr(er.message); }
  }

  async function remove(b) {
    if (!window.confirm('Delete this banner?')) return;
    try { await del(`/admin/banners/${b.id}`); toast('Banner deleted'); load(); window.dispatchEvent(new Event('bb:refresh')); }
    catch (er) { toast(er.message); }
  }

  return (
    <Panel title="Banner Management" actions={<button className="btn sm" onClick={() => { setEdit({ ...EMPTY_BANNER }); setErr(null); }}>+ Add Banner</button>}>
      {rows === null ? <Loading /> : rows.length === 0 ? <Empty text="No banners." /> : (
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>ID</th><th>Preview</th><th>Title / Subtitle</th><th>Link</th><th>Position</th><th>Order</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id}>
                  <td>#{b.id}</td>
                  <td><div style={{ width: 110, height: 46, borderRadius: 8, background: b.gradient || '#0f9d58', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, textAlign: 'center', padding: 4, overflow: 'hidden' }}>{b.title}</div></td>
                  <td><b>{b.title}</b><div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{b.subtitle}</div></td>
                  <td style={{ fontSize: 12 }}>{b.link}</td><td>{b.position}</td><td>{b.sort_order}</td>
                  <td><StatusTag status={b.status} /></td>
                  <td>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button className="btn sm ghost" onClick={() => { setEdit({ ...b }); setErr(null); }}>Edit</button>
                      <button className="btn sm ghost" onClick={() => remove(b)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && (
        <Modal title={edit.id ? 'Edit Banner' : 'Add Banner'} onClose={() => setEdit(null)}>
          {err && <div className="alert error">{err}</div>}
          <form onSubmit={save}>
            <div className="form-row">
              <Fld label="Title" style={{ flex: 1 }}><input className="input" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} required /></Fld>
              <Fld label="Subtitle" style={{ flex: 1 }}><input className="input" value={edit.subtitle || ''} onChange={(e) => setEdit({ ...edit, subtitle: e.target.value })} /></Fld>
            </div>
            <div className="form-row">
              <Fld label="CTA Text" style={{ flex: 1 }}><input className="input" value={edit.cta_text || ''} onChange={(e) => setEdit({ ...edit, cta_text: e.target.value })} /></Fld>
              <Fld label="Link" style={{ flex: 1 }}><input className="input" value={edit.link || ''} onChange={(e) => setEdit({ ...edit, link: e.target.value })} placeholder="/deposit or https://..." /></Fld>
            </div>
            <Fld label="Gradient CSS"><input className="input" value={edit.gradient || ''} onChange={(e) => setEdit({ ...edit, gradient: e.target.value })} placeholder="linear-gradient(120deg,#0f9d58,#0a5c3a)" /></Fld>
            <Fld label="Image URL (optional — overrides gradient)"><input className="input" value={edit.image_url || ''} onChange={(e) => setEdit({ ...edit, image_url: e.target.value })} /></Fld>
            <div className="form-row">
              <Fld label="Position" style={{ flex: 1 }}>
                <select className="input" value={edit.position || 'home_hero'} onChange={(e) => setEdit({ ...edit, position: e.target.value })}>
                  <option value="home_hero">Home Hero</option><option value="promo">Promo Strip</option>
                </select>
              </Fld>
              <Fld label="Sort Order" style={{ flex: 1 }}><input className="input" type="number" value={edit.sort_order} onChange={(e) => setEdit({ ...edit, sort_order: e.target.value })} /></Fld>
              <Fld label="Status" style={{ flex: 1 }}>
                <select className="input" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}><option value="active">active</option><option value="inactive">inactive</option></select>
              </Fld>
            </div>
            <button className="btn">{edit.id ? 'Save Changes' : 'Create Banner'}</button>
          </form>
        </Modal>
      )}
    </Panel>
  );
}

/* ------------------------------- Promotions ------------------------------- */
const EMPTY_PROMO = {
  title: '', description: '', bonus_percent: 10, max_bonus: 1000, min_deposit: 500, code: '',
  gradient: 'linear-gradient(120deg,#7b2ff7,#f107a3)', status: 'active', ends_at: '',
};

function Promotions() {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [edit, setEdit] = useState(null);
  const [err, setErr] = useState(null);

  const load = useCallback(() => { get('/admin/promotions').then((d) => setRows(d.promotions || [])).catch(() => setRows([])); }, []);
  useEffect(() => { load(); }, [load]);

  async function save(e) {
    e.preventDefault(); setErr(null);
    try {
      if (edit.id) await put(`/admin/promotions/${edit.id}`, edit);
      else await post('/admin/promotions', edit);
      toast(edit.id ? 'Promotion updated' : 'Promotion created');
      setEdit(null); load(); window.dispatchEvent(new Event('bb:refresh'));
    } catch (er) { setErr(er.message); }
  }

  async function remove(p) {
    if (!window.confirm('Delete this promotion?')) return;
    try { await del(`/admin/promotions/${p.id}`); toast('Promotion deleted'); load(); window.dispatchEvent(new Event('bb:refresh')); }
    catch (er) { toast(er.message); }
  }

  return (
    <Panel title="Promotion Management" actions={<button className="btn sm" onClick={() => { setEdit({ ...EMPTY_PROMO }); setErr(null); }}>+ Add Promotion</button>}>
      {rows === null ? <Loading /> : rows.length === 0 ? <Empty text="No promotions." /> : (
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>ID</th><th>Title</th><th>Bonus</th><th>Max / Min Dep</th><th>Code</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td>#{p.id}</td>
                  <td><b>{p.title}</b><div style={{ fontSize: 11.5, color: 'var(--muted)', maxWidth: 260 }}>{p.description}</div></td>
                  <td>{p.bonus_percent}%</td>
                  <td style={{ fontSize: 12 }}>{p.max_bonus} / {p.min_deposit}</td>
                  <td><span className="promo-code">{p.code || '—'}</span></td>
                  <td><StatusTag status={p.status} /></td>
                  <td>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button className="btn sm ghost" onClick={() => { setEdit({ ...p }); setErr(null); }}>Edit</button>
                      <button className="btn sm ghost" onClick={() => remove(p)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && (
        <Modal title={edit.id ? 'Edit Promotion' : 'Add Promotion'} onClose={() => setEdit(null)}>
          {err && <div className="alert error">{err}</div>}
          <form onSubmit={save}>
            <Fld label="Title"><input className="input" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} required /></Fld>
            <Fld label="Description"><textarea className="input" rows="2" value={edit.description || ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Fld>
            <div className="form-row">
              <Fld label="Bonus %" style={{ flex: 1 }}><input className="input" type="number" value={edit.bonus_percent} onChange={(e) => setEdit({ ...edit, bonus_percent: e.target.value })} /></Fld>
              <Fld label="Max Bonus" style={{ flex: 1 }}><input className="input" type="number" value={edit.max_bonus} onChange={(e) => setEdit({ ...edit, max_bonus: e.target.value })} /></Fld>
              <Fld label="Min Deposit" style={{ flex: 1 }}><input className="input" type="number" value={edit.min_deposit} onChange={(e) => setEdit({ ...edit, min_deposit: e.target.value })} /></Fld>
            </div>
            <div className="form-row">
              <Fld label="Promo Code" style={{ flex: 1 }}><input className="input" value={edit.code || ''} onChange={(e) => setEdit({ ...edit, code: e.target.value })} /></Fld>
              <Fld label="Gradient CSS" style={{ flex: 2 }}><input className="input" value={edit.gradient || ''} onChange={(e) => setEdit({ ...edit, gradient: e.target.value })} /></Fld>
            </div>
            <div className="form-row">
              <Fld label="Status" style={{ flex: 1 }}>
                <select className="input" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}><option value="active">active</option><option value="inactive">inactive</option></select>
              </Fld>
              <Fld label="Ends At (optional)" style={{ flex: 1 }}><input className="input" type="datetime-local" value={(edit.ends_at || '').slice(0, 16)} onChange={(e) => setEdit({ ...edit, ends_at: e.target.value ? new Date(e.target.value).toISOString() : '' })} /></Fld>
            </div>
            <button className="btn">{edit.id ? 'Save Changes' : 'Create Promotion'}</button>
          </form>
        </Modal>
      )}
    </Panel>
  );
}

/* -------------------------------- Sports -------------------------------- */
const EMPTY_EVENT = { sport: 'Football', league: '', home_team: '', away_team: '', start_time: '', status: 'upcoming', odds_home: 1.9, odds_draw: 3.3, odds_away: 2.4 };

function SportsAdmin() {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [edit, setEdit] = useState(null);
  const [err, setErr] = useState(null);
  const [mkt, setMkt] = useState(null); // { sport_id, name, odds_home, odds_draw, odds_away }
  const [score, setScore] = useState(null); // { id, score_home, score_away, minute, status }

  const load = useCallback(() => { get('/admin/sports').then((d) => setRows(d.sports || [])).catch(() => setRows([])); }, []);
  useEffect(() => { load(); }, [load]);

  async function saveEvent(e) {
    e.preventDefault(); setErr(null);
    try {
      const payload = { ...edit };
      if (payload.start_time && !String(payload.start_time).endsWith('Z')) payload.start_time = new Date(payload.start_time).toISOString();
      if (edit.id) await put(`/admin/sports/${edit.id}`, edit);
      else await post('/admin/sports', payload);
      toast(edit.id ? 'Event updated' : 'Event created');
      setEdit(null); load(); window.dispatchEvent(new Event('bb:refresh'));
    } catch (er) { setErr(er.message); }
  }

  async function removeEvent(s) {
    if (!window.confirm('Delete this event and its markets?')) return;
    try { await del(`/admin/sports/${s.id}`); toast('Event deleted'); load(); window.dispatchEvent(new Event('bb:refresh')); }
    catch (er) { toast(er.message); }
  }

  async function saveScore(e) {
    e.preventDefault(); setErr(null);
    try {
      await put(`/admin/sports/${score.id}`, { score_home: score.score_home, score_away: score.score_away, minute: score.minute, status: score.status });
      toast('Score updated'); setScore(null); load(); window.dispatchEvent(new Event('bb:refresh'));
    } catch (er) { setErr(er.message); }
  }

  async function addMarket(e) {
    e.preventDefault(); setErr(null);
    try {
      await post(`/admin/sports/${mkt.sport_id}/markets`, mkt);
      toast('Market added'); setMkt(null); load(); window.dispatchEvent(new Event('bb:refresh'));
    } catch (er) { setErr(er.message); }
  }

  async function updateOdds(m, odds_home, odds_draw, odds_away, status) {
    try {
      await put(`/admin/markets/${m.id}`, { odds_home: Number(odds_home), odds_draw: Number(odds_draw), odds_away: Number(odds_away), status: status || m.status });
      toast('Odds updated'); load(); window.dispatchEvent(new Event('bb:refresh'));
    } catch (er) { toast(er.message); }
  }

  async function settle(m, result) {
    const labels = { home: 'Home Win', draw: 'Draw', away: 'Away Win', void: 'Void (refund all stakes)' };
    if (!window.confirm(`Settle "${m.name}" as ${labels[result]}? Winners will be paid automatically.`)) return;
    try {
      const d = await post(`/admin/markets/${m.id}/settle`, { result });
      toast(`Settled: ${d.settled_bets} bets (${d.winners} won, ${d.losers} lost)`);
      load(); window.dispatchEvent(new Event('bb:refresh'));
    } catch (er) { toast(er.message); }
  }

  async function delMarket(m) {
    if (!window.confirm('Delete this market?')) return;
    try { await del(`/admin/markets/${m.id}`); toast('Market deleted'); load(); window.dispatchEvent(new Event('bb:refresh')); }
    catch (er) { toast(er.message); }
  }

  function MarketRow({ m }) {
    const [h, setH] = useState(m.odds_home); const [dr, setDr] = useState(m.odds_draw); const [a, setA] = useState(m.odds_away);
    const settled = !!m.result;
    return (
      <div className="card" style={{ padding: 10, marginTop: 8, background: 'var(--card2)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <b>{m.name}</b>
          <StatusTag status={settled ? 'settled' : m.status} />
        </div>
        {settled ? (
          <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 4 }}>
            Result: <b style={{ color: 'var(--gold)' }}>{m.result === 'home' ? 'Home Win' : m.result === 'draw' ? 'Draw' : m.result === 'away' ? 'Away Win' : 'Void'}</b>{m.result !== 'void' ? ` · odds were ${m.odds_home} / ${m.odds_draw} / ${m.odds_away}` : ''}
          </div>
        ) : (
          <>
            <div className="inline-form" style={{ marginTop: 8 }}>
              <label>Home <input className="input" style={{ width: 70 }} type="number" step="0.01" value={h} onChange={(e) => setH(e.target.value)} /></label>
              <label>Draw <input className="input" style={{ width: 70 }} type="number" step="0.01" value={dr} onChange={(e) => setDr(e.target.value)} /></label>
              <label>Away <input className="input" style={{ width: 70 }} type="number" step="0.01" value={a} onChange={(e) => setA(e.target.value)} /></label>
              <button type="button" className="btn sm" onClick={() => updateOdds(m, h, dr, a, m.status === 'suspended' ? 'open' : m.status)}>Update Odds</button>
              <button type="button" className="btn sm ghost" onClick={() => updateOdds(m, h, dr, a, m.status === 'open' ? 'suspended' : 'open')}>{m.status === 'open' ? 'Suspend' : 'Reopen'}</button>
            </div>
            <div style={{ marginTop: 8, fontSize: 12, color: 'var(--muted)' }}>Settle result:</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 5 }}>
              <button className="btn sm" onClick={() => settle(m, 'home')}>Home Win</button>
              <button className="btn sm ghost" onClick={() => settle(m, 'draw')}>Draw</button>
              <button className="btn sm ghost" onClick={() => settle(m, 'away')}>Away Win</button>
              <button className="btn sm ghost" onClick={() => settle(m, 'void')}>Void</button>
              <button className="btn sm ghost" onClick={() => delMarket(m)}>Delete</button>
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <Panel title="Sports Events & Markets" actions={<button className="btn sm" onClick={() => { setEdit({ ...EMPTY_EVENT }); setErr(null); }}>+ Add Event</button>}>
      {rows === null ? <Loading /> : rows.length === 0 ? <Empty text="No sports events yet." /> : (
        <div>
          {rows.map((s) => (
            <div className="card" key={s.id} style={{ marginBottom: 12, background: 'var(--card2)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <b>{s.home_team} vs {s.away_team}</b>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>{s.sport} · {s.league || '—'} · {fmtDate(s.start_time)} · Score {s.score_home}-{s.score_away}{s.minute ? ` · ${s.minute}'` : ''}</div>
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <StatusTag status={s.status} />
                  <button className="btn sm ghost" onClick={() => { setScore({ id: s.id, score_home: s.score_home, score_away: s.score_away, minute: s.minute || '', status: s.status }); setErr(null); }}>Score / Status</button>
                  <button className="btn sm ghost" onClick={() => { setMkt({ sport_id: s.id, name: 'Over/Under', odds_home: 1.9, odds_draw: 0, odds_away: 1.9 }); setErr(null); }}>+ Market</button>
                  <button className="btn sm ghost" onClick={() => { setEdit({ ...s, start_time: (s.start_time || '').slice(0, 16) }); setErr(null); }}>Edit</button>
                  <button className="btn sm ghost" onClick={() => removeEvent(s)}>Delete</button>
                </div>
              </div>
              {(s.markets || []).map((m) => <MarketRow key={m.id} m={m} />)}
            </div>
          ))}
        </div>
      )}

      {edit && (
        <Modal title={edit.id ? 'Edit Event' : 'Add Event'} onClose={() => setEdit(null)}>
          {err && <div className="alert error">{err}</div>}
          <form onSubmit={saveEvent}>
            <div className="form-row">
              <Fld label="Sport" style={{ flex: 1 }}>
                <select className="input" value={edit.sport} onChange={(e) => setEdit({ ...edit, sport: e.target.value })}>
                  <option>Football</option><option>Cricket</option><option>Basketball</option><option>Tennis</option><option>Volleyball</option><option>eFootball</option>
                </select>
              </Fld>
              <Fld label="League" style={{ flex: 1 }}><input className="input" value={edit.league || ''} onChange={(e) => setEdit({ ...edit, league: e.target.value })} placeholder="Premier League" /></Fld>
              <Fld label="Start Time" style={{ flex: 1 }}><input className="input" type="datetime-local" value={edit.start_time || ''} onChange={(e) => setEdit({ ...edit, start_time: e.target.value })} /></Fld>
            </div>
            <div className="form-row">
              <Fld label="Home Team" style={{ flex: 1 }}><input className="input" value={edit.home_team} onChange={(e) => setEdit({ ...edit, home_team: e.target.value })} required /></Fld>
              <Fld label="Away Team" style={{ flex: 1 }}><input className="input" value={edit.away_team} onChange={(e) => setEdit({ ...edit, away_team: e.target.value })} required /></Fld>
            </div>
            {!edit.id && (
              <div className="form-row">
                <Fld label="Odds Home" style={{ flex: 1 }}><input className="input" type="number" step="0.01" value={edit.odds_home} onChange={(e) => setEdit({ ...edit, odds_home: e.target.value })} /></Fld>
                <Fld label="Odds Draw" style={{ flex: 1 }}><input className="input" type="number" step="0.01" value={edit.odds_draw} onChange={(e) => setEdit({ ...edit, odds_draw: e.target.value })} /></Fld>
                <Fld label="Odds Away" style={{ flex: 1 }}><input className="input" type="number" step="0.01" value={edit.odds_away} onChange={(e) => setEdit({ ...edit, odds_away: e.target.value })} /></Fld>
              </div>
            )}
            <Fld label="Status" style={{ maxWidth: 200 }}>
              <select className="input" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                <option value="upcoming">upcoming</option><option value="live">live</option><option value="finished">finished</option>
              </select>
            </Fld>
            <button className="btn">{edit.id ? 'Save Changes' : 'Create Event'}</button>
          </form>
        </Modal>
      )}

      {score && (
        <Modal title="Update Score / Status" onClose={() => setScore(null)}>
          {err && <div className="alert error">{err}</div>}
          <form onSubmit={saveScore}>
            <div className="form-row">
              <Fld label="Home Score" style={{ flex: 1 }}><input className="input" type="number" value={score.score_home} onChange={(e) => setScore({ ...score, score_home: e.target.value })} /></Fld>
              <Fld label="Away Score" style={{ flex: 1 }}><input className="input" type="number" value={score.score_away} onChange={(e) => setScore({ ...score, score_away: e.target.value })} /></Fld>
              <Fld label="Minute" style={{ flex: 1 }}><input className="input" value={score.minute} onChange={(e) => setScore({ ...score, minute: e.target.value })} placeholder="e.g. 67" /></Fld>
            </div>
            <Fld label="Status" style={{ maxWidth: 200 }}>
              <select className="input" value={score.status} onChange={(e) => setScore({ ...score, status: e.target.value })}>
                <option value="upcoming">upcoming</option><option value="live">live</option><option value="finished">finished</option>
              </select>
            </Fld>
            <button className="btn">Save</button>
          </form>
        </Modal>
      )}

      {mkt && (
        <Modal title="Add Market" onClose={() => setMkt(null)}>
          {err && <div className="alert error">{err}</div>}
          <form onSubmit={addMarket}>
            <Fld label="Market Name"><input className="input" value={mkt.name} onChange={(e) => setMkt({ ...mkt, name: e.target.value })} required /></Fld>
            <div className="form-row">
              <Fld label="Home / Over odds" style={{ flex: 1 }}><input className="input" type="number" step="0.01" value={mkt.odds_home} onChange={(e) => setMkt({ ...mkt, odds_home: e.target.value })} /></Fld>
              <Fld label="Draw (0 = none)" style={{ flex: 1 }}><input className="input" type="number" step="0.01" value={mkt.odds_draw} onChange={(e) => setMkt({ ...mkt, odds_draw: e.target.value })} /></Fld>
              <Fld label="Away / Under odds" style={{ flex: 1 }}><input className="input" type="number" step="0.01" value={mkt.odds_away} onChange={(e) => setMkt({ ...mkt, odds_away: e.target.value })} /></Fld>
            </div>
            <button className="btn">Add Market</button>
          </form>
        </Modal>
      )}
    </Panel>
  );
}

/* --------------------------------- VIP --------------------------------- */
function VipAdmin() {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => { get('/admin/vip-levels').then((d) => setRows(d.vip_levels || [])).catch(() => setRows([])); }, []);

  function change(i, k, v) {
    const next = rows.slice();
    next[i] = { ...next[i], [k]: v };
    setRows(next);
  }

  async function save() {
    setErr(null);
    try {
      const d = await put('/admin/vip-levels', { vip_levels: rows });
      setRows(d.vip_levels || rows);
      toast('VIP levels saved');
      window.dispatchEvent(new Event('bb:refresh'));
    } catch (er) { setErr(er.message); }
  }

  if (!rows) return <Loading />;
  return (
    <Panel title="VIP Levels" actions={<button className="btn sm" onClick={save}>Save All</button>}>
      {err && <div className="alert error">{err}</div>}
      <div className="table-wrap">
        <table className="tbl">
          <thead><tr><th>Level</th><th>Name</th><th>Min Turnover</th><th>Cashback %</th><th>Weekly Bonus</th><th>Perks</th></tr></thead>
          <tbody>
            {rows.map((l, i) => (
              <tr key={l.level}>
                <td>L{l.level}</td>
                <td><input className="input" style={{ minWidth: 110 }} value={l.name} onChange={(e) => change(i, 'name', e.target.value)} /></td>
                <td><input className="input" style={{ width: 110 }} type="number" value={l.min_turnover} onChange={(e) => change(i, 'min_turnover', e.target.value)} /></td>
                <td><input className="input" style={{ width: 80 }} type="number" step="0.1" value={l.cashback_percent} onChange={(e) => change(i, 'cashback_percent', e.target.value)} /></td>
                <td><input className="input" style={{ width: 100 }} type="number" value={l.weekly_bonus} onChange={(e) => change(i, 'weekly_bonus', e.target.value)} /></td>
                <td><input className="input" style={{ minWidth: 200 }} value={l.perks || ''} onChange={(e) => change(i, 'perks', e.target.value)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/* ------------------------------ Settings ------------------------------ */
const SETTING_FIELDS = [
  { k: 'site_name', l: 'Site Name' },
  { k: 'tagline', l: 'Tagline' },
  { k: 'currency', l: 'Currency Symbol' },
  { k: 'support_phone', l: 'Support Phone' },
  { k: 'support_email', l: 'Support Email' },
  { k: 'marquee', l: 'Home Marquee Text' },
  { k: 'min_deposit', l: 'Min Deposit', type: 'number' },
  { k: 'max_deposit', l: 'Max Deposit', type: 'number' },
  { k: 'min_withdraw', l: 'Min Withdraw', type: 'number' },
  { k: 'max_withdraw', l: 'Max Withdraw', type: 'number' },
  { k: 'signup_bonus', l: 'Signup Bonus', type: 'number' },
  { k: 'welcome_bonus_percent', l: 'Deposit Bonus %', type: 'number' },
  { k: 'welcome_bonus_max', l: 'Max Deposit Bonus', type: 'number' },
  { k: 'referral_percent', l: 'Referral Commission %', type: 'number' },
  { k: 'deposit_bkash', l: 'bKash Deposit Number' },
  { k: 'deposit_nagad', l: 'Nagad Deposit Number' },
  { k: 'deposit_rocket', l: 'Rocket Deposit Number' },
  { k: 'bank_deposit_info', l: 'Bank Deposit Info' },
  { k: 'maintenance', l: 'Maintenance Mode (1 = on)' },
  { k: 'site_notice', l: 'Site Notice' },
];

function SettingsAdmin() {
  const toast = useToast();
  const [vals, setVals] = useState(null);
  const [err, setErr] = useState(null);
  const { refresh } = useSite();

  useEffect(() => {
    get('/admin/settings').then((d) => setVals(d.settings || {})).catch(() => setVals({}));
  }, []);

  async function save(e) {
    e.preventDefault(); setErr(null);
    try {
      const d = await put('/admin/settings', vals);
      setVals(d.settings || vals);
      toast('Settings saved — user panel updated');
      if (refresh) refresh();
    } catch (er) { setErr(er.message); }
  }

  if (!vals) return <Loading />;
  return (
    <Panel title="Website Settings">
      {err && <div className="alert error">{err}</div>}
      <form onSubmit={save}>
        <div className="form-row" style={{ flexWrap: 'wrap' }}>
          {SETTING_FIELDS.map((f) => (
            <Fld key={f.k} label={f.l} style={{ flex: '1 1 260px' }}>
              <input className="input" type={f.type || 'text'} value={vals[f.k] ?? ''} onChange={(e) => setVals({ ...vals, [f.k]: e.target.value })} />
            </Fld>
          ))}
        </div>
        <button className="btn">Save Settings</button>
      </form>
      <details style={{ marginTop: 14 }}>
        <summary style={{ cursor: 'pointer', color: 'var(--muted)', fontSize: 13 }}>All stored settings</summary>
        <div className="table-wrap" style={{ marginTop: 8 }}>
          <table className="tbl">
            <thead><tr><th>Key</th><th>Value</th></tr></thead>
            <tbody>
              {Object.keys(vals).sort().map((k) => (
                <tr key={k}><td>{k}</td><td style={{ wordBreak: 'break-all' }}>{String(vals[k] ?? '')}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Panel>
  );
}

/* ----------------------------- Transactions ----------------------------- */
function TransactionsAdmin() {
  const [rows, setRows] = useState(null);
  useEffect(() => { get('/admin/transactions').then((d) => setRows(d.transactions || [])).catch(() => setRows([])); }, []);
  return (
    <Panel title="All Transactions">
      {rows === null ? <Loading /> : rows.length === 0 ? <Empty text="No transactions." /> : <TxTable rows={rows} showUser />}
    </Panel>
  );
}

/* --------------------------------- Page --------------------------------- */
function AdminInner() {
  const auth = useAuth();
  const [tab, setTab] = useState('overview');
  const [filter, setFilter] = useState('all');
  const [statsTick, setStatsTick] = useState(0);

  function goto(key, f) {
    setTab(key);
    setFilter(f || 'all');
    setStatsTick((t) => t + 1);
  }

  function render() {
    switch (tab) {
      case 'overview': return <Overview key={statsTick} goto={goto} />;
      case 'users': return <Users key={statsTick} goto={goto} />;
      case 'deposits': return <Deposits key={statsTick + filter} initialFilter={filter} />;
      case 'withdrawals': return <Withdrawals key={statsTick + filter} initialFilter={filter} />;
      case 'games': return <Games />;
      case 'sports': return <SportsAdmin />;
      case 'banners': return <Banners />;
      case 'promotions': return <Promotions />;
      case 'vip': return <VipAdmin />;
      case 'settings': return <SettingsAdmin />;
      case 'transactions': return <TransactionsAdmin />;
      default: return null;
    }
  }

  return (
    <div className="admin-layout">
      <aside className="admin-side">
        <div className="admin-side-title">Admin Panel</div>
        {NAV.map((n) => (
          <button key={n.key} className={'admin-nav' + (tab === n.key ? ' on' : '')} onClick={() => goto(n.key)}>
            <span style={{ width: 20, display: 'inline-block' }}>{n.icon}</span>{n.label}
          </button>
        ))}
        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Link to="/" className="admin-nav">← Back to Site</Link>
          <button className="admin-nav" onClick={async () => { await auth.logout(); window.location.href = '/'; }}>Logout</button>
        </div>
      </aside>
      <main className="admin-main">
        {render()}
      </main>
    </div>
  );
}

export default function Admin() {
  const auth = useAuth();
  if (auth.loading) return <div className="page"><Loading /></div>;
  if (!auth.user) {
    return (
      <div className="page">
        <div className="card empty">
          Admin login required. <Link to="/login?next=/admin" className="btn sm" style={{ marginLeft: 8 }}>Login as Admin</Link>
        </div>
      </div>
    );
  }
  if (auth.user.role !== 'admin') {
    return (
      <div className="page">
        <div className="card empty">You do not have permission to access the Admin Panel. <Link to="/" className="see-all">Back to Home</Link></div>
      </div>
    );
  }
  return <AdminInner />;
}
