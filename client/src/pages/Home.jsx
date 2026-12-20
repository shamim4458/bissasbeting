import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { get, fmtMoney } from '../api';
import { useSite, useMoney } from '../store';
import { BannerSlider, GameCard, Loading } from '../components';

export default function Home({ QuickAccess }) {
  const { site } = useSite();
  const money = useMoney();
  const [games, setGames] = useState(null);
  const [live, setLive] = useState(null);

  useEffect(() => {
    let alive = true;
    get('/games').then((d) => alive && setGames(d.games || [])).catch(() => alive && setGames([]));
    get('/live').then((d) => alive && setLive(d || {})).catch(() => alive && setLive({}));
    return () => { alive = false; };
  }, []);

  const s = site.settings || {};
  const stats = live?.stats || {};
  const players = stats.total_players ?? stats.players ?? 0;
  const bets = stats.total_bets ?? 0;
  const paid = stats.total_paid ?? stats.paid_out ?? stats.total_payout ?? 0;
  const online = stats.online_now ?? stats.online ?? stats.live_players ?? 0;
  const winners = live?.winners || [];
  const liveSports = live?.liveSports || live?.live_sports || [];

  return (
    <div className="page">
      <BannerSlider banners={site.banners} />

      <div className="marquee" aria-label="Live site stats">
        <span>👥 {players} Players</span>
        <span>🎯 {bets} Bets Placed</span>
        <span>💰 {money(paid)} Paid Out</span>
        <span>🟢 {online} Online Now</span>
      </div>

      {QuickAccess && <QuickAccess />}

      <section className="section">
        <div className="section-head">
          <h2>🎮 Featured Games</h2>
          <Link to="/games" className="see-all">View All →</Link>
        </div>
        {games === null ? <Loading /> : (
          <div className="game-grid">
            {(games || []).slice(0, 8).map((g) => <GameCard key={g.id} game={g} />)}
          </div>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <h2><span className="live-dot" /> Live Sports</h2>
          <Link to="/live" className="see-all">See All →</Link>
        </div>
        {live === null ? <Loading /> : liveSports.length === 0 ? (
          <div className="card empty">No live matches right now. <Link to="/sports" className="see-all">Pre-match odds →</Link></div>
        ) : (
          <div className="event-card-list">
            {liveSports.slice(0, 4).map((sp) => (
              <Link to="/sports" key={sp.id} className="event-card event-link">
                <div className="event-top">
                  <span>{sp.league || sp.name}</span>
                  <span className="tag red">● LIVE</span>
                </div>
                <div className="event-teams">
                  <span>{sp.team_home}</span>
                  <span className="score-box">{sp.score_home ?? 0} - {sp.score_away ?? 0}</span>
                  <span>{sp.team_away}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <h2>🏆 Big Winners</h2>
          <Link to="/live" className="see-all">More →</Link>
        </div>
        <div className="card">
          {winners.length === 0 ? <div className="empty">No winners yet — be the first!</div> : winners.slice(0, 6).map((w, i) => (
            <div className="winner-row" key={w.id || i}>
              <span className="winner-avatar">{(w.username || w.player || w.name || 'P')[0].toUpperCase()}</span>
              <span className="winner-name">{w.username || w.player || w.name || 'Player'}</span>
              <span className="winner-game">{w.game_title || w.label || w.game || 'Game'}</span>
              <span className="winner-payout">{money(w.payout ?? w.amount ?? 0)}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>🎁 Promotions</h2>
          <Link to="/promotion" className="see-all">All Promos →</Link>
        </div>
        <div className="promo-grid">
          {(site.promotions || []).slice(0, 3).map((p) => (
            <PromoCard key={p.id} p={p} />
          ))}
        </div>
        {(!site.promotions || site.promotions.length === 0) && <div className="card empty">No active promotions.</div>}
      </section>

      <section className="section">
        <div className="section-head">
          <h2>👑 VIP Club</h2>
          <Link to="/account?tab=vip" className="see-all">Join VIP →</Link>
        </div>
        <div className="vip-grid">
          {(site.vip_levels || []).slice(0, 4).map((v) => (
            <div key={v.id || v.level} className="vip-card">
              <b>{v.name || ('VIP ' + v.level)}</b>
              <span>Turnover {money(v.min_turnover ?? 0)}</span>
              <span>Bonus {money(v.signup_bonus ?? 0)}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function PromoCard({ p }) {
  const money = useMoney();
  return (
    <div className="promo-card">
      <div className="promo-top" style={{ background: `linear-gradient(135deg, ${p.color || '#f6c343'}, #0b1220 140%)` }}>
        <span className="tag gold">{p.badge || 'OFFER'}</span>
        <h3>{p.title}</h3>
      </div>
      <div className="promo-body">
        <p>{p.description || p.desc || ''}</p>
        <div className="promo-meta">
          {p.bonus_percent ? <span>Bonus {p.bonus_percent}%</span> : null}
          {p.min_deposit ? <span>Min deposit {money(p.min_deposit)}</span> : null}
          {p.code && <span className="promo-code">{p.code}</span>}
        </div>
        <Link to="/deposit" className="btn sm" style={{ marginTop: 10 }}>Deposit &amp; Claim</Link>
      </div>
    </div>
  );
}
