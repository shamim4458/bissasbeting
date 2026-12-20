import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { get, timeLeft } from '../api';
import { useMoney } from '../store';
import { Loading, Empty, StatusTag } from '../components';

export default function Live() {
  const money = useMoney();
  const [data, setData] = useState(null);

  const load = useCallback(() => {
    get('/live').then((d) => setData(d || {})).catch(() => setData({}));
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  const stats = data?.stats || {};
  const liveSports = data?.liveSports || data?.live_sports || [];
  const upcoming = data?.upcoming || [];
  const winners = data?.winners || [];

  return (
    <div className="page">
      <h1 className="page-title"><span className="live-dot" /> Live</h1>

      <div className="stat-grid" style={{ marginBottom: 14 }}>
        <div className="stat-card"><div className="k">Players</div><div className="v">{stats.total_players ?? stats.players ?? 0}</div></div>
        <div className="stat-card"><div className="k">Bets Placed</div><div className="v">{stats.total_bets ?? 0}</div></div>
        <div className="stat-card"><div className="k">Paid Out</div><div className="v">{money(stats.total_paid ?? stats.paid_out ?? stats.total_payout ?? 0)}</div></div>
        <div className="stat-card"><div className="k">Online Now</div><div className="v">{stats.online_now ?? stats.online ?? 0}</div></div>
      </div>

      {data === null ? <Loading /> : (
        <>
          <section className="section">
            <div className="section-head"><h2>● Live Matches</h2><Link to="/sports" className="see-all">Bet Now →</Link></div>
            {liveSports.length === 0 ? <div className="card"><Empty text="No live matches right now. Check upcoming events below." /></div> : (
              <div className="event-card-list">
                {liveSports.map((sp) => (
                  <Link to="/sports" key={sp.id} className="event-card event-link">
                    <div className="event-top"><span>{sp.league || sp.name}</span><StatusTag status="live" /></div>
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
            <div className="section-head"><h2>Big Winners</h2></div>
            <div className="card">
              {winners.length === 0 ? <Empty text="No winners yet." /> : winners.slice(0, 10).map((w, i) => (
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
            <div className="section-head"><h2>Upcoming Events</h2><Link to="/sports" className="see-all">All Sports →</Link></div>
            {upcoming.length === 0 ? <div className="card"><Empty text="No upcoming events." /></div> : (
              <div className="event-card-list">
                {upcoming.map((sp) => (
                  <Link to="/sports" key={sp.id} className="event-card event-link">
                    <div className="event-top"><span>{sp.league || sp.name}</span><StatusTag status="upcoming" /></div>
                    <div className="event-teams">
                      <span>{sp.team_home}</span>
                      <span style={{ color: 'var(--muted)', fontSize: 12 }}>{timeLeft(sp.start_time) || 'Soon'}</span>
                      <span>{sp.team_away}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
