import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { get, post, fmtDate } from '../api';
import { useMoney, useAuth, useToast, copyText } from '../store';
import { RequireAuth, Loading, Empty, StatusTag } from '../components';

const METHODS = [
  { key: 'bkash', label: 'bKash', setting: 'deposit_bkash', color: '#e2136e' },
  { key: 'nagad', label: 'Nagad', setting: 'deposit_nagad', color: '#f6921e' },
  { key: 'rocket', label: 'Rocket', setting: 'deposit_rocket', color: '#8c3494' },
  { key: 'bank', label: 'Bank Transfer', setting: null, color: '#2563eb' },
];

function DepositInner() {
  const money = useMoney();
  const auth = useAuth();
  const toast = useToast();
  const settings = auth.siteSettings || comingSoonSettings();
  return <DepositBody money={money} auth={auth} toast={toast} />;
}

/* settings are provided through Site context; keep the page self-contained */
function comingSoonSettings() { return {}; }

function DepositBody() {
  const money = useMoney();
  const toast = useToast();
  const auth = useAuth();
  const { site } = require('../store') ? window.__bb || {} : {};
  return null;
}

function DepositPage() {
  const money = useMoney();
  const toast = useToast();
  const auth = useAuth();
  const { site } = useSiteSafe();
  const s = site.settings || {};
  const [method, setMethod] = useState('bkash');
  const [amount, setAmount] = useState('');
  const [sender, setSender] = useState('');
  const [txn, setTxn] = useState('');
  const [promo, setPromo] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState(null);

  function loadHistory() {
    get('/me/deposits').then((d) => setHistory(d.deposits || [])).catch(() => setHistory([]));
  }
  useEffect(() => { loadHistory(); }, []);

  const active = METHODS.find((m) => m.key === method) || METHODS[0];
  const number = active.setting ? s[active.setting] : s.bank_deposit_info;
  const min = Number(s.min_deposit || 100);
  const max = Number(s.max_deposit || 500000);
  const promos = site.promotions || [];

  async function submit(e) {
    e.preventDefault();
    setMsg(null);
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt < min) { setMsg({ type: 'error', text: `Minimum deposit is ${money(min)}.` }); return; }
    if (amt > max) { setMsg({ type: 'error', text: `Maximum deposit is ${money(max)}.` }); return; }
    if (!sender.trim()) { setMsg({ type: 'error', text: 'Enter the sender number / account.' }); return; }
    if (!txn.trim()) { setMsg({ type: 'error', text: 'Enter the transaction ID.' }); return; }
    setBusy(true);
    try {
      await post('/me/deposits', {
        amount: amt,
        method: active.label,
        sender_number: sender.trim(),
        txn_id: txn.trim(),
        promotion_id: promo ? Number(promo) : null,
      });
      setMsg({ type: 'ok', text: 'Deposit request submitted! Our team will verify and credit your wallet shortly.' });
      setAmount(''); setSender(''); setTxn(''); setPromo('');
      loadHistory();
      window.dispatchEvent(new Event('bb:refresh'));
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <h1 className="page-title">Deposit</h1>

      <div className="card" style={{ marginBottom: 14 }}>
        <h3 style={{ marginTop: 0 }}>1. Choose payment method</h3>
        <div className="chips">
          {METHODS.map((m) => (
            <button key={m.key} className={'chip' + (method === m.key ? ' on' : '')} onClick={() => setMethod(m.key)}>
              {m.label}
            </button>
          ))}
        </div>
        <div className="ref-box" style={{ marginTop: 12 }}>
          <div>
            <small>{active.key === 'bank' ? 'Bank account details' : `Send money to this ${active.label} number`}</small>
            <div className="ref-link" style={{ color: active.color }}>{number || 'Contact support'}</div>
          </div>
          {number && <button className="btn sm" onClick={() => copyText(number, toast)}>Copy</button>}
        </div>
        <p style={{ color: 'var(--muted)', fontSize: 12, marginTop: 10 }}>
          Limits: {money(min)} – {money(max)}. {s.site_notice || ''}
        </p>
      </div>

      {msg && <div className={'alert ' + (msg.type === 'ok' ? 'ok' : 'error')}>{msg.text}</div>}

      <div className="card" style={{ marginBottom: 14 }}>
        <h3 style={{ marginTop: 0 }}>2. Submit your deposit</h3>
        <form onSubmit={submit}>
          <div className="form-row">
            <div className="field" style={{ flex: 1 }}>
              <label>Amount</label>
              <input className="input" type="number" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={`Min ${min}`} />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label>{active.key === 'bank' ? 'Your account / reference' : 'Sender number'}</label>
              <input className="input" value={sender} onChange={(e) => setSender(e.target.value)} placeholder="01XXXXXXXXX" />
            </div>
          </div>
          <div className="form-row">
            <div className="field" style={{ flex: 1 }}>
              <label>Transaction ID</label>
              <input className="input" value={txn} onChange={(e) => setTxn(e.target.value)} placeholder="TrxID" />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label>Promotion (optional)</label>
              <select className="input" value={promo} onChange={(e) => setPromo(e.target.value)}>
                <option value="">No bonus offer</option>
                {promos.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}{p.bonus_percent ? ` (+${p.bonus_percent}%)` : ''}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="chips" style={{ marginBottom: 12 }}>
            {[500, 1000, 2000, 5000].map((v) => (
              <button type="button" key={v} className="chip" onClick={() => setAmount(String(v))}>{money(v)}</button>
            ))}
          </div>
          <button className="btn" disabled={busy}>{busy ? 'Submitting...' : 'Submit Deposit'}</button>
        </form>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Deposit History</h3>
        {history === null ? <Loading /> : history.length === 0 ? <Empty text="No deposits yet." /> : (
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>Date</th><th>Method</th><th>Amount</th><th>Bonus</th><th>Status</th><th>Note</th></tr></thead>
              <tbody>
                {history.map((d) => (
                  <tr key={d.id}>
                    <td>{fmtDate(d.created_at)}</td>
                    <td>{d.method || '—'}</td>
                    <td className="amount-pos">{money(d.amount)}</td>
                    <td>{money(d.bonus || 0)}</td>
                    <td><StatusTag status={d.status} /></td>
                    <td>{d.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Deposit() {
  return <RequireAuth><DepositPage /></RequireAuth>;
}
