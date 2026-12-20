import React, { useEffect, useState } from 'react';
import { get, fmtDate } from '../api';
import { useMoney, useToast, copyText } from '../store';
import { RequireAuth, Loading, Empty } from '../components';

function InviteInner() {
  const money = useMoney();
  const toast = useToast();
  const [d, setD] = useState(null);

  useEffect(() => {
    get('/me/invite').then((x) => setD(x || {})).catch(() => setD({}));
  }, []);

  if (d === null) return <Loading />;

  const code = d.referral_code || d.code || '';
  const pct = d.referral_percent ?? d.percent ?? 0;
  const referrals = d.referrals || [];
  const earned = d.total_earned ?? d.earned ?? 0;
  const link = `${window.location.origin}/register?ref=${code}`;

  return (
    <div className="page">
      <h1 className="page-title">Invite &amp; Earn</h1>

      <div className="card" style={{ marginBottom: 14 }}>
        <h3 style={{ marginTop: 0 }}>Earn {pct}% commission on every friend's deposit</h3>
        <p style={{ color: 'var(--muted)', fontSize: 14 }}>
          Share your referral link. When your friend registers and deposits, you instantly earn {pct}% of their deposit in your wallet.
        </p>
        <div className="ref-box">
          <div>
            <small>Your referral link</small>
            <div className="ref-link">{link}</div>
          </div>
          <button className="btn sm" onClick={() => copyText(link, toast)}>Copy Link</button>
        </div>
        <div className="ref-box" style={{ marginTop: 10 }}>
          <div>
            <small>Your referral code</small>
            <div className="ref-code">{code || '—'}</div>
          </div>
          <button className="btn sm ghost" onClick={() => copyText(code, toast)}>Copy Code</button>
        </div>
      </div>

      <div className="stat-grid" style={{ marginBottom: 14 }}>
        <div className="stat-card"><div className="k">Total Referrals</div><div className="v">{referrals.length}</div></div>
        <div className="stat-card"><div className="k">Commission Earned</div><div className="v">{money(earned)}</div></div>
        <div className="stat-card"><div className="k">Commission Rate</div><div className="v">{pct}%</div></div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Your Referrals</h3>
        {referrals.length === 0 ? <Empty text="No referrals yet. Share your link to start earning!" /> : (
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>User</th><th>Joined</th><th>Total Deposits</th></tr></thead>
              <tbody>
                {referrals.map((r) => (
                  <tr key={r.id}>
                    <td>{r.username}</td>
                    <td>{fmtDate(r.created_at)}</td>
                    <td className="amount-pos">{money(r.total_deposits || 0)}</td>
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

export default function Invite() {
  return <RequireAuth><InviteInner /></RequireAuth>;
}
