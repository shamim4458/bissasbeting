import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { get, post, fmtDate } from '../api';
import { useMoney, useAuth } from '../store';
import { RequireAuth, Loading, Empty, StatusTag } from '../components';

function WithdrawInner() {
  const money = useMoney();
  const auth = useAuth();
  const [wallet, setWallet] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [history, setHistory] = useState([]);
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  function load() {
    get('/me/wallet').then((w) => setWallet(w || {})).catch(() => setWallet({}));
    get('/me/bank-accounts').then((d) => {
      const list = d.bank_accounts || d.accounts || (Array.isArray(d) ? d : []);
      setAccounts(list);
      if (list.length && !accountId) setAccountId(String(list[0].id));
    }).catch(() => setAccounts([]));
    get('/me/withdrawals').then((d) => setHistory(d.withdrawals || [])).catch(() => setHistory([]));
  }

  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  async function submit(e) {
    e.preventDefault();
    setMsg(null);
    const amt = Number(amount);
    if (!amt || amt <= 0) { setMsg({ type: 'error', text: 'Enter a valid amount.' }); return; }
    if (!accountId) { setMsg({ type: 'error', text: 'Add a bank account first.' }); return; }
    setBusy(true);
    try {
      await post('/me/withdrawals', { amount: amt, bank_account_id: Number(accountId) });
      setMsg({ type: 'ok', text: 'Withdrawal request submitted. Funds are locked until our team approves it.' });
      setAmount('');
      load();
      if (auth.refresh) await auth.refresh();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  if (wallet === null) return <Loading />;

  return (
    <div className="page">
      <h1 className="page-title">Withdrawal</h1>

      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <div><small style={{ color: 'var(--muted)' }}>Available Balance</small><div style={{ fontSize: 24, fontWeight: 800, color: 'var(--green2)' }}>{money(wallet.balance)}</div></div>
          <div><small style={{ color: 'var(--muted)' }}>Locked (pending)</small><div style={{ fontSize: 20, fontWeight: 700, color: 'var(--gold)' }}>{money(wallet.locked_balance || 0)}</div></div>
          <div><small style={{ color: 'var(--muted)' }}>Required Turnover</small><div style={{ fontSize: 20, fontWeight: 700 }}>{money(wallet.required_turnover || 0)}</div></div>
        </div>
      </div>

      {msg && <div className={'alert ' + (msg.type === 'ok' ? 'ok' : 'error')}>{msg.text}</div>}

      <div className="card" style={{ marginBottom: 14 }}>
        <h3 style={{ marginTop: 0 }}>Request a Withdrawal</h3>
        {accounts.length === 0 ? (
          <div className="alert error">You have no bank account yet. <Link to="/account?tab=bank" className="see-all">Add a bank account →</Link></div>
        ) : (
          <form onSubmit={submit}>
            <div className="form-row">
              <div className="field" style={{ flex: 1 }}>
                <label>Amount (Min {money(wallet.min_withdraw ?? 500)})</label>
                <input className="input" type="number" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Enter amount" />
              </div>
              <div className="field" style={{ flex: 1 }}>
                <label>Withdraw to</label>
                <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.method || a.bank_name || 'Bank'} · {a.account_number} · {a.account_name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="chips" style={{ marginBottom: 12 }}>
              {[500, 1000, 2000, 5000].map((v) => (
                <button type="button" key={v} className="chip" onClick={() => setAmount(String(v))}>{money(v)}</button>
              ))}
            </div>
            <button className="btn" disabled={busy || (wallet.min_withdraw && Number(amount) < wallet.min_withdraw) || Number(amount) > wallet.balance}>
              {busy ? 'Submitting...' : 'Request Withdrawal'}
            </button>
          </form>
        )}
        <p style={{ color: 'var(--muted)', fontSize: 12, marginTop: 10 }}>
          Processing time: {wallet.withdraw_time || '5–30 minutes'}. {wallet.min_withdraw ? `Minimum: ${money(wallet.min_withdraw)}. Maximum: ${money(wallet.max_withdraw || 0)}.` : ''}
        </p>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Withdrawal History</h3>
        {history.length === 0 ? <Empty text="No withdrawals yet." /> : (
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>Date</th><th>Amount</th><th>Account</th><th>Status</th><th>Note</th></tr></thead>
              <tbody>
                {history.map((w) => {
                  let snap = {};
                  try { snap = w.account_snapshot ? JSON.parse(w.account_snapshot) : {}; } catch (e) { snap = {}; }
                  return (
                    <tr key={w.id}>
                      <td>{fmtDate(w.created_at)}</td>
                      <td className="amount-neg">{money(w.amount)}</td>
                      <td>{snap.method || snap.bank_name || '—'} · {snap.account_number || ''}</td>
                      <td><StatusTag status={w.status} /></td>
                      <td>{w.note || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Withdraw() {
  return <RequireAuth><WithdrawInner /></RequireAuth>;
}
