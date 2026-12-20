import React from 'react';
import { Link } from 'react-router-dom';
import { useSite } from '../store';
import { PromoCard } from './Home';

export default function Promotions() {
  const { site } = useSite();
  const promotions = site.promotions || [];
  return (
    <div className="page">
      <h1 className="page-title">Promotions &amp; Bonus Offers</h1>
      <p style={{ color: 'var(--muted)', marginTop: -6, marginBottom: 14 }}>
        Select an offer, make a deposit and claim your bonus automatically on approval.
      </p>
      {promotions.length === 0 ? (
        <div className="card empty">No active promotions right now. Please check back soon.</div>
      ) : (
        <div className="promo-grid">
          {promotions.map((p) => <PromoCard key={p.id} p={p} />)}
        </div>
      )}
      <div className="card" style={{ marginTop: 18 }}>
        <h3 style={{ marginTop: 0 }}>How to claim a bonus</h3>
        <ol style={{ margin: 0, paddingLeft: 18, color: 'var(--muted)', lineHeight: 1.9, fontSize: 14 }}>
          <li>Open <Link to="/deposit" className="see-all">Deposit</Link> and choose the promotion from the offer dropdown.</li>
          <li>Send your deposit and submit the transaction ID.</li>
          <li>Our team approves it — the bonus is credited to your wallet instantly.</li>
          <li>Bonuses carry a turnover requirement (shown in the offer) before withdrawal.</li>
        </ol>
      </div>
    </div>
  );
}
