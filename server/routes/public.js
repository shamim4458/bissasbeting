'use strict';
const express = require('express');
const db = require('../db');
const router = express.Router();

function maskName(name) {
  if (!name) return 'Player';
  return name.slice(0, 2) + '***' + (name.length > 3 ? name.slice(-1) : '');
}

function sportsWithMarkets(rows) {
  return rows.map((s) => ({
    ...s,
    markets: db.all('SELECT * FROM markets WHERE sport_id = ? ORDER BY id ASC', [s.id]),
  }));
}

function winners(limit = 30) {
  const gw = db.all(
    `SELECT b.id, b.game_title AS label, b.payout, b.multiplier, b.created_at, u.username
     FROM game_bets b JOIN users u ON u.id = b.user_id
     WHERE b.result = 'win' AND b.payout > 0 ORDER BY b.id DESC LIMIT ?`, [limit]
  ).map((r) => ({ id: 'g' + r.id, player: maskName(r.username), label: r.label, payout: db.round2(r.payout), multiplier: r.multiplier, at: r.created_at, kind: 'game' }));
  const sw = db.all(
    `SELECT b.id, b.bet_label AS label, b.payout, b.odds, b.created_at, u.username
     FROM sports_bets b JOIN users u ON u.id = b.user_id
     WHERE b.status = 'won' AND b.payout > 0 ORDER BY b.id DESC LIMIT ?`, [limit]
  ).map((r) => ({ id: 's' + r.id, player: maskName(r.username), label: r.label, payout: db.round2(r.payout), multiplier: r.odds, at: r.created_at, kind: 'sports' }));
  return [...gw, ...sw].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, limit);
}

router.get('/site', (req, res) => {
  res.json({
    settings: db.getSettings(),
    vip_levels: db.all('SELECT * FROM vip_levels ORDER BY level ASC'),
    banners: db.all("SELECT * FROM banners WHERE status = 'active' ORDER BY sort_order ASC, id ASC"),
    promotions: db.all("SELECT * FROM promotions WHERE status = 'active' ORDER BY id DESC"),
  });
});

router.get('/settings', (req, res) => res.json({ settings: db.getSettings() }));

router.get('/games', (req, res) => {
  const { category, search, featured } = req.query;
  let sql = "SELECT * FROM games WHERE status = 'active'";
  const params = [];
  if (category && category !== 'all') { sql += ' AND category = ?'; params.push(category); }
  if (featured === '1') sql += ' AND is_featured = 1';
  if (search) { sql += ' AND (title LIKE ? OR provider LIKE ?)'; params.push('%' + search + '%', '%' + search + '%'); }
  sql += ' ORDER BY sort_order ASC, id ASC';
  res.json({ games: db.all(sql, params) });
});

router.get('/games/:slug', (req, res) => {
  const game = db.get("SELECT * FROM games WHERE slug = ? AND status = 'active'", [req.params.slug]);
  if (!game) return res.status(404).json({ error: 'Game not found' });
  res.json({ game });
});

router.get('/sports', (req, res) => {
  const { status, sport } = req.query;
  let sql = 'SELECT * FROM sports WHERE 1=1';
  const params = [];
  if (status && status !== 'all') { sql += ' AND status = ?'; params.push(status); }
  if (sport && sport !== 'all') { sql += ' AND sport = ?'; params.push(sport); }
  sql += " ORDER BY CASE status WHEN 'live' THEN 0 WHEN 'upcoming' THEN 1 ELSE 2 END, start_time ASC";
  res.json({ sports: sportsWithMarkets(db.all(sql, params)) });
});

router.get('/live', (req, res) => {
  const liveSports = sportsWithMarkets(db.all("SELECT * FROM sports WHERE status = 'live' ORDER BY start_time ASC"));
  const upcoming = sportsWithMarkets(db.all("SELECT * FROM sports WHERE status = 'upcoming' ORDER BY start_time ASC LIMIT 6"));
  res.json({
    liveSports,
    upcoming,
    winners: winners(30),
    stats: {
      live_events: liveSports.length,
      active_players: db.get("SELECT COUNT(*) AS c FROM users WHERE role = 'user'")?.c || 0,
      games_online: db.get("SELECT COUNT(*) AS c FROM games WHERE status = 'active'")?.c || 0,
    },
  });
});

router.get('/winners', (req, res) => res.json({ winners: winners(30) }));

router.get('/promotions', (req, res) => {
  res.json({ promotions: db.all("SELECT * FROM promotions WHERE status = 'active' ORDER BY id DESC") });
});

router.get('/banners', (req, res) => {
  res.json({ banners: db.all("SELECT * FROM banners WHERE status = 'active' ORDER BY sort_order ASC, id ASC") });
});

router.get('/vip-levels', (req, res) => {
  res.json({ vip_levels: db.all('SELECT * FROM vip_levels ORDER BY level ASC') });
});

module.exports = router;
module.exports.sportsWithMarkets = sportsWithMarkets;
