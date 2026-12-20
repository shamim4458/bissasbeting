import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { get, post } from '../api';
import { useMoney, useAuth } from '../store';
import { Loading, Empty } from '../components';

const TYPE_LABEL = { dice: 'Dice', coinflip: 'Coin Flip', lucky6: 'Lucky Number', spin: 'Spin Wheel' };

export default function GamePlay() {
  const { slug } = useParams();
  const money = useMoney();
  const auth = useAuth();
  const [game, setGame] = useState(null);
  const [missing, setMissing] = useState(false);
  const [stake, setStake] = useState('50');
  const [choice, setChoice] = useState('');
  const [target, setTarget] = useState(50);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [recent, setRecent] = useState([]);

  useEffect(() => {
    setGame(null); setMissing(false); setResult(null); setError(null); setChoice('');
    get('/games/' + slug).then((d) => {
      const g = d.game || d;
      setGame(g);
      if (g.play_type === 'dice') setChoice('under');
      if (g.play_type === 'coinflip') setChoice('heads');
      if (g.play_type === 'lucky6') setChoice('1');
    }).catch(() => setMissing(true));
  }, [slug]);

  if (missing) return <div className="page"><div className="card empty">Game not found. <Link to="/games" className="see-all">Back to Games</Link></div></div>;
  if (!game) return <Loading />;

  const type = game.play_type;
  const min = Number(game.min_bet ?? 10);
  const max = Number(game.max_bet ?? 100000);

  function previewOdds() {
    if (type === 'dice') {
      const winChance = choice === 'under' ? target - 1 : 100 - target;
      return { chance: winChance, mult: Math.floor((99 / winChance) * 0.98 * 100) / 100 };
    }
    if (type === 'coinflip') return { chance: 50, mult: 1.96 };
    if (type === 'lucky6') return { chance: 16.67, mult: 5.5 };
    return { chance: null, mult: null };
  }
  const pv = previewOdds();

  async function play() {
    setError(null); setResult(null);
    const s = Number(stake);
    if (!Number.isFinite(s) || s <= 0) { setError('Enter a valid stake.'); return; }
    setBusy(true);
    try {
      const body = { stake: s };
      if (type === 'dice') { body.choice = choice; body.target = target; }
      else if (type === 'coinflip') { body.choice = choice; }
      else if (type === 'lucky6') { body.choice = choice; }
      const res = await post(`/me/games/${game.slug}/play`, body);
      setResult(res);
      setRecent((r) => [{ ...res, at: Date.now(), stake: s }, ...r].slice(0, 8));
      if (auth.refresh) await auth.refresh();
    } catch (e) {
      setError(e.message);
      if (auth.refresh) await auth.refresh();
    } finally {
      setBusy(false);
    }
  }

  function detailText(d) {
    if (!d) return '';
    if (type === 'dice') return `Rolled ${d.roll} · target ${d.choice === 'under' ? '<' : '>'} ${d.target}`;
    if (type === 'coinflip') return `Flipped ${d.flip}`;
    if (type === 'lucky6') return `Lucky number rolled ${d.roll} · you picked ${d.pick}`;
    if (type === 'spin') return `Wheel segment ${Number(d.segment) + 1} · x${d.multiplier}`;
    return '';
  }

  return (
    <div className="page play-wrap">
      <div className="section-head" style={{ marginBottom: 10 }}>
        <div>
          <h1 className="page-title" style={{ marginBottom: 2 }}>{game.title}</h1>
          <span style={{ color: 'var(--muted)', fontSize: 12 }}>{game.provider || 'Bissas Originals'} · {TYPE_LABEL[type] || type} · RTP {game.rtp}%</span>
        </div>
        <Link to="/games" className="see-all">← All Games</Link>
      </div>

      {game.description && <p style={{ color: 'var(--muted)', fontSize: 13.5, marginTop: 0 }}>{game.description}</p>}

      <div className="card" style={{ marginBottom: 14 }}>
        <div className="play-stage">
          {result ? (
            <>
              <div className="play-result-num">{type === 'dice' ? result.detail?.roll : type === 'coinflip' ? (result.detail?.flip === 'heads' ? '🪙' : '🪙') : type === 'lucky6' ? result.detail?.roll : `x${result.detail?.multiplier ?? result.multiplier}`}</div>
              <div className={'play-msg ' + (result.win ? 'win' : 'lose')}>
                {result.win ? `🎉 You won ${money(result.payout)} (x${result.multiplier})` : `Better luck next time — you lost ${money(result.stake)}`}
              </div>
              <div style={{ color: 'var(--muted)', fontSize: 12.5, marginTop: 4 }}>{detailText(result.detail)}</div>
            </>
          ) : (
            <>
              <div className="play-result-num" style={{ opacity: 0.55 }}>{type === 'dice' ? '🎲' : type === 'coinflip' ? '🪙' : type === 'lucky6' ? '🎯' : '🎡'}</div>
              <div className="play-msg">Place your bet and try your luck!</div>
            </>
          )}
        </div>

        {type === 'dice' && (
          <>
            <div className="chips" style={{ justifyContent: 'center' }}>
              <button type="button" className={'chip' + (choice === 'under' ? ' on' : '')} onClick={() => setChoice('under')}>Roll Under</button>
              <button type="button" className={'chip' + (choice === 'over' ? ' on' : '')} onClick={() => setChoice('over')}>Roll Over</button>
            </div>
            <div className="field" style={{ marginTop: 10 }}>
              <label style={{ textAlign: 'center', display: 'block' }}>Target number: <b style={{ color: 'var(--gold)' }}>{target}</b></label>
              <input className="range" type="range" min="2" max="98" value={target} onChange={(e) => setTarget(Number(e.target.value))} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--muted)', maxWidth: 360, margin: '0 auto' }}>
              <span>2</span><span>50</span><span>98</span>
            </div>
          </>
        )}

        {type === 'coinflip' && (
          <div className="pick-grid">
            <button type="button" className={'pick' + (choice === 'heads' ? ' on' : '')} onClick={() => setChoice('heads')}><b>HEADS</b><small>x1.96</small></button>
            <button type="button" className={'pick' + (choice === 'tails' ? ' on' : '')} onClick={() => setChoice('tails')}><b>TAILS</b><small>x1.96</small></button>
          </div>
        )}

        {type === 'lucky6' && (
          <div className="pick-grid">
            {['1', '2', '3', '4', '5', '6'].map((n) => (
              <button type="button" key={n} className={'pick' + (choice === n ? ' on' : '')} onClick={() => setChoice(n)}><b>{n}</b><small>x5.5</small></button>
            ))}
          </div>
        )}

        {type === 'spin' && (
          <p style={{ textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>Spin the wheel for random multipliers up to <b style={{ color: 'var(--gold)' }}>x5</b>.</p>
        )}
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className="card">
        <div className="form-row" style={{ alignItems: 'flex-end' }}>
          <div className="field" style={{ flex: 1, maxWidth: 220 }}>
            <label>Bet Amount (Min {money(min)})</label>
            <input className="input" type="number" min="0" value={stake} onChange={(e) => setStake(e.target.value)} />
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn sm ghost" onClick={() => setStake(String(Math.max(min, Math.floor(Number(stake || 0) / 2))))}>½</button>
            <button type="button" className="btn sm ghost" onClick={() => setStake(String(Math.min(max, (Number(stake || 0) * 2) || min)))}>2×</button>
            <button type="button" className="btn sm ghost" onClick={() => setStake(String(min))}>Min</button>
            <button type="button" className="btn sm ghost" onClick={() => setStake(String(max))}>Max</button>
          </div>
        </div>

        {pv.mult && (
          <div style={{ color: 'var(--muted)', fontSize: 13, marginBottom: 10 }}>
            Win chance: <b style={{ color: 'var(--text)' }}>{Number(pv.chance).toFixed(2)}%</b> · Multiplier: <b style={{ color: 'var(--gold)' }}>x{pv.mult}</b> · Potential win: <b style={{ color: 'var(--green2)' }}>{money((Number(stake) || 0) * pv.mult)}</b>
          </div>
        )}

        {!auth.user ? (
          <Link to={`/login?next=/games/${game.slug}`} className="btn" style={{ display: 'inline-block' }}>Login to Play</Link>
        ) : (
          <button className="btn" disabled={busy || (Number(stake) < min) || (Number(stake) > max)} onClick={play}>
            {busy ? 'Rolling...' : `Play · ${money(Number(stake) || 0)}`}
          </button>
        )}
        <p style={{ color: 'var(--muted)', fontSize: 12, marginTop: 8 }}>
          Balance: {auth.user ? money(auth.user.balance) : '—'} · Results are generated with a secure server-side RNG (provably fair).
        </p>
      </div>

      {recent.length > 0 && (
        <div className="card" style={{ marginTop: 14 }}>
          <h3 style={{ marginTop: 0 }}>Your Recent Plays</h3>
          <div className="bet-history">
            {recent.map((r, i) => (
              <div className="bet-history-row" key={i}>
                <span>Stake {money(r.stake)} · x{r.multiplier}</span>
                <span className={r.win ? 'amount-pos' : 'amount-neg'}>{r.win ? `+${money(r.payout)}` : `-${money(r.stake)}`}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function GamePlayPlaceholder() { return <Empty text="" />; }
