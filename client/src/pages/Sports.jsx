import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { get, post, timeLeft } from '../api';
import { useAuth, useMoney } from '../store';
import { Loading, Empty, StatusTag } from '../components';

export default function Sports() {
  const { user } = useAuth();
  const money = useMoney();
  const [sports, setSports] = useState(null);
  const [filter, setFilter] = useState('all');
  const [slip, setSlip] = useState(null);
  const [stake, setStake] = useState('100');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    get('/sports').then((d) => setSports(d.sports || [])).catch(() => setSports([]));
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [load]);

  const filtered = (sports || []).filter((s) => {
    if (filter === 'all') return true;
    if (filter === 'live') return s.status === 'live';
    if (filter === 'upcoming') return s.status === 'upcoming';
    return true;
  });

  function pick(event, market, selection) {
    if (market.status !== 'open' || event.status === 'finished') return;
    const odds = selection === 'home' ? market.odds_home : selection === 'draw' ? market.odds_draw : market.odds_away;
    const label = selection === 'home' ? event.team_home : selection === 'draw' ? 'Draw' : event.team_away;
    setMsg(null);
    setSlip({ eventId: event.id, market_id: market.id, selection, odds, label, match: `${event.team_home} vs ${event.team_away}` });
  }

  async function placeBet() {
    if (!slip) return;
    const stakeNum = Number(stake);
    if (!Number.isFinite(stakeNum) || stakeNum <= 0) { setMsg({ type: 'error', text: 'Enter a valid stake.' }); return; }
    setBusy(true);
    setMsg(null);
    try {
      const res = await post('/me/sports/bets', { market_id: slip.market_id, selection: slip.selection, stake: stakeNum });
      setMsg({ type: 'ok', text: `Bet placed on ${slip.label} @ ${slip.odds}. Potential payout: ${money(res.potential_payout ?? stakeNum * slip.odds)}` });
      setSlip(null);
      if (user && user.role) { /* balance refreshes via context reload below */ }
      load();
      window.dispatchEvent(new Event('bb:refresh'));
    } catch (e) {
      setMsg({ type: 'error', text: e.message });
      window.dispatchEvent(new Event('bb:refresh'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <h1 className="page-title">Sports Betting</h1>
      <div className="chips">
        <button className={'chip' + (filter === 'all' ? ' on' : '')} onClick={() => setFilter('all')}>All</button>
        <button className={'chip' + (filter === 'live' ? ' on' : '')} onClick={() => setFilter('live')}>Live</button>
        <button className={'chip' + (filter === 'upcoming' ? ' on' : '')} onClick={() => setFilter('upcoming')}>Upcoming</button>
        <Link to="/live" className="chip">Live Feed →</Link>
      </div>

      {msg && <div className={'alert ' + (msg.type === 'ok' ? 'ok' : 'error')} style={{ marginTop: 12 }}>{msg.text}</div>}

      {slip && (
        <div className="card betslip" style={{ marginTop: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div>
              <b>{slip.label}</b>
              <div style={{ color: 'var(--muted)', fontSize: 12 }}>{slip.match} · Odds <b style={{ color: 'var(--gold)' }}>{slip.odds}</b></div>
            </div>
            <button className="btn sm ghost" onClick={() => setSlip(null)}>✕</button>
          </div>
          <div className="form-row" style={{ marginTop: 10 }}>
            <div className="field" style={{ flex: 1 }}>
              <label>Stake</label>
              <input className="input" type="number" min="1" value={stake} onChange={(e) => setStake(e.target.value)} />
            </div>
            <div style={{ alignSelf: 'flex-end' }}>
              {user ? (
                <button className="btn" disabled={busy} onClick={placeBet}>{busy ? 'Placing...' : `Place Bet · Win ${money((Number(stake) || 0) * slip.odds)}`}</button>
              ) : (
                <Link to="/login?next=/sports" className="btn">Login to Bet</Link>
              )}
            </div>
          </div>
        </div>
      )}

      {sports === null ? <Loading /> : filtered.length === 0 ? <Empty text="No events available." /> : (
        <div className="event-card-list" style={{ marginTop: 14 }}>
          {filtered.map((sp) => (
            <div className="event-card" key={sp.id}>
              <div className="event-top">
                <span>{sp.league || sp.name}</span>
                {sp.status === 'live' ? <StatusTag status="live" /> : <StatusTag status={sp.status || 'upcoming'} />}
              </div>
              <div className="event-teams">
                <span>{sp.team_home}</span>
                {sp.status === 'live'
                  ? <span className="score-box">{sp.score_home ?? 0} - {sp.score_away ?? 0}</span>
                  : <span style={{ color: 'var(--muted)', fontSize: 12 }}>{timeLeft(sp.start_time) || 'Upcoming'}</span>}
                <span>{sp.team_away}</span>
              </div>
              {(sp.markets || []).map((m) => {
                const open = m.status === 'open' && sp.status !== 'finished';
                return (
                  <div className="odds-row" key={m.id}>
                    <button className={'odds-btn' + (slip && slip.market_id === m.id && slip.selection === 'home' ? ' on' : '')} disabled={!open} onClick={() => pick(sp, m, 'home')}>
                      <small>{sp.team_home}</small><b>{m.odds_home}</b>
                    </button>
                    {m.odds_draw > 0 && (
                      <button className={'odds-btn' + (slip && slip.market_id === m.id && slip.selection === 'draw' ? ' on' : '')} disabled={!open} onClick={() => pick(sp, m, 'draw')}>
                        <small>Draw</small><b>{m.odds_draw}</b>
                      </button>
                    )}
                    <button className={'odds-btn' + (slip && slip.market_id === m.id && slip.selection === 'away' ? ' on' : '')} disabled={!open} onClick={() => pick(sp, m, 'away')}>
                      <small>{sp.team_away}</small><b>{m.odds_away}</b>
                    </button>
                  </div>
                );
              })}
              {sp.status === 'finished' && <div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 6 }}>Match finished</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
