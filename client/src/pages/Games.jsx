import React, { useEffect, useMemo, useState } from 'react';
import { get } from '../api';
import { GameCard, Loading, Empty } from '../components';

export default function Games() {
  const [games, setGames] = useState(null);
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');

  useEffect(() => {
    get('/games').then((d) => setGames(d.games || [])).catch(() => setGames([]));
  }, []);

  const categories = useMemo(() => {
    const set = new Set();
    (games || []).forEach((g) => { if (g.category) set.add(g.category); });
    return ['all', ...Array.from(set)];
  }, [games]);

  const list = useMemo(() => {
    return (games || []).filter((g) =>
      (cat === 'all' || g.category === cat) &&
      (!q || g.title.toLowerCase().includes(q.toLowerCase()) || (g.provider || '').toLowerCase().includes(q.toLowerCase()))
    );
  }, [games, cat, q]);

  return (
    <div className="page">
      <div className="section-head" style={{ marginTop: 4 }}>
        <h1 className="page-title">Games</h1>
        <input className="input" style={{ maxWidth: 260 }} placeholder="Search games..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search games" />
      </div>

      <div className="chips">
        {categories.map((c) => (
          <button key={c} className={'chip' + (cat === c ? ' on' : '')} onClick={() => setCat(c)}>
            {c === 'all' ? 'All' : c}
          </button>
        ))}
      </div>

      {games === null ? <Loading /> : list.length === 0 ? <Empty text="No games found." /> : (
        <div className="game-grid" style={{ marginTop: 14 }}>
          {list.map((g) => <GameCard key={g.id} game={g} />)}
        </div>
      )}
      {games !== null && list.length > 0 && (
        <p style={{ color: 'var(--muted)', fontSize: 12, marginTop: 14 }}>
          All games are Bissas Originals powered by our provably fair server RNG. Licensed third-party game providers can be connected via Admin → Settings.
        </p>
      )}
    </div>
  );
}
