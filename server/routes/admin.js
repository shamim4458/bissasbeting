'use strict';
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { adminRequired } = require('../auth');
const router = express.Router();

router.use(adminRequired);
const round2 = db.round2;
const nowIso = () => new Date().toISOString();

/* ------------------------------- Stats ------------------------------- */
router.get('/stats', (req, res) => {
  const one = (sql, p = []) => db.get(sql, p);
  res.json({
    users: one("SELECT COUNT(*) AS c FROM users WHERE role = 'user'").c,
    blocked_users: one("SELECT COUNT(*) AS c FROM users WHERE status = 'blocked'").c,
    games: one('SELECT COUNT(*) AS c FROM games').c,
    pending_deposits: one("SELECT COUNT(*) AS c FROM deposits WHERE status = 'pending'").c,
    pending_withdrawals: one("SELECT COUNT(*) AS c FROM withdrawals WHERE status = 'pending'").c,
    total_balance: round2(one("SELECT COALESCE(SUM(balance),0) AS s FROM users WHERE role = 'user'").s),
    total_deposits: round2(one("SELECT COALESCE(SUM(amount),0) AS s FROM deposits WHERE status = 'approved'").s),
    total_withdrawals: round2(one("SELECT COALESCE(SUM(amount),0) AS s FROM withdrawals WHERE status = 'approved'").s),
    total_turnover: round2(one('SELECT COALESCE(SUM(turnover),0) AS s FROM users').s),
    total_bets: one('SELECT COUNT(*) AS c FROM game_bets').c + one('SELECT COUNT(*) AS c FROM sports_bets').c,
    recent_users: db.all('SELECT id, username, phone, balance, status, created_at FROM users WHERE role = \'user\' ORDER BY id DESC LIMIT 5'),
    recent_transactions: db.all('SELECT t.*, u.username FROM transactions t LEFT JOIN users u ON u.id = t.user_id ORDER BY t.id DESC LIMIT 10'),
  });
});

/* ------------------------------- Users ------------------------------- */
router.get('/users', (req, res) => {
  const search = String(req.query.search || '').trim();
  let sql = `SELECT u.*, (SELECT COALESCE(SUM(amount),0) FROM deposits d WHERE d.user_id = u.id AND d.status = 'approved') AS total_deposits,
    (SELECT COALESCE(SUM(amount),0) FROM withdrawals w WHERE w.user_id = u.id AND w.status = 'approved') AS total_withdrawals
    FROM users u WHERE 1=1`;
  const params = [];
  if (search) { sql += ' AND (u.username LIKE ? OR u.phone LIKE ? OR u.email LIKE ? OR u.id = ?)'; params.push('%' + search + '%', '%' + search + '%', '%' + search + '%', search); }
  sql += ' ORDER BY u.id DESC LIMIT 200';
  const users = db.all(sql, params).map((u) => ({ ...db.publicUser(u), total_deposits: round2(u.total_deposits), total_withdrawals: round2(u.total_withdrawals) }));
  res.json({ users });
});

router.put('/users/:id', (req, res) => {
  const u = db.get('SELECT * FROM users WHERE id = ?', [req.params.id]);
  if (!u) return res.status(404).json({ error: 'User not found.' });
  const { email, phone, status, role, vip_level, password } = req.body || {};
  if (status && !['active', 'blocked'].includes(status)) return res.status(400).json({ error: 'Invalid status.' });
  if (role && !['user', 'admin'].includes(role)) return res.status(400).json({ error: 'Invalid role.' });
  if (role === 'user' && u.role === 'admin' && db.get("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND status = 'active'").c <= 1) {
    return res.status(400).json({ error: 'Cannot demote the last admin.' });
  }
  db.run('UPDATE users SET email = ?, phone = ?, status = ?, role = ?, vip_level = ? WHERE id = ?', [
    email !== undefined ? email : u.email, phone !== undefined ? phone : u.phone,
    status || u.status, role || u.role, vip_level !== undefined ? parseInt(vip_level, 10) || u.vip_level : u.vip_level, u.id,
  ]);
  if (password && String(password).length >= 6) {
    db.run('UPDATE users SET password_hash = ? WHERE id = ?', [bcrypt.hashSync(String(password), 10), u.id]);
  }
  res.json({ user: db.publicUser(db.get('SELECT * FROM users WHERE id = ?', [u.id])) });
});

router.post('/users/:id/adjust', (req, res) => {
  const u = db.get('SELECT * FROM users WHERE id = ?', [req.params.id]);
  if (!u) return res.status(404).json({ error: 'User not found.' });
  const amount = round2(Number((req.body || {}).amount));
  if (!Number.isFinite(amount) || amount === 0) return res.status(400).json({ error: 'Enter a non-zero amount.' });
  if (u.balance + amount < 0) return res.status(400).json({ error: 'Adjustment would make balance negative.' });
  db.run('UPDATE users SET balance = balance + ? WHERE id = ?', [amount, u.id]);
  db.addTransaction(u.id, 'adjustment', amount, { note: (req.body || {}).note || 'Admin balance adjustment', reference: 'ADMIN' });
  res.json({ user: db.publicUser(db.get('SELECT * FROM users WHERE id = ?', [u.id])) });
});

router.get('/transactions', (req, res) => {
  const rows = db.all('SELECT t.*, u.username FROM transactions t LEFT JOIN users u ON u.id = t.user_id ORDER BY t.id DESC LIMIT 200');
  res.json({ transactions: rows });
});

/* ------------------------------- Games ------------------------------- */
function slugify(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'game-' + Date.now();
}

router.get('/games', (req, res) => res.json({ games: db.all('SELECT * FROM games ORDER BY sort_order ASC, id ASC') }));

router.post('/games', (req, res) => {
  const b = req.body || {};
  if (!b.title) return res.status(400).json({ error: 'Game title is required.' });
  let slug = slugify(b.slug || b.title);
  if (db.get('SELECT id FROM games WHERE slug = ?', [slug])) slug += '-' + Math.floor(Math.random() * 1000);
  const id = db.run(
    'INSERT INTO games (slug, title, category, provider, play_type, badge, color, rtp, min_bet, max_bet, is_featured, status, sort_order, description, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    [slug, b.title, b.category || 'originals', b.provider || 'Bissas Originals', ['dice', 'coinflip', 'lucky6', 'spin'].includes(b.play_type) ? b.play_type : 'dice', b.badge || null, b.color || '#16b76a', Number(b.rtp) || 96, Number(b.min_bet) || 10, Number(b.max_bet) || 100000, b.is_featured ? 1 : 0, b.status === 'inactive' ? 'inactive' : 'active', parseInt(b.sort_order, 10) || 99, b.description || null, nowIso()]
  );
  res.status(201).json({ game: db.get('SELECT * FROM games WHERE id = ?', [id]) });
});

router.put('/games/:id', (req, res) => {
  const g = db.get('SELECT * FROM games WHERE id = ?', [req.params.id]);
  if (!g) return res.status(404).json({ error: 'Game not found.' });
  const b = req.body || {};
  db.run('UPDATE games SET title = ?, category = ?, provider = ?, play_type = ?, badge = ?, color = ?, rtp = ?, min_bet = ?, max_bet = ?, is_featured = ?, status = ?, sort_order = ?, description = ? WHERE id = ?', [
    b.title ?? g.title, b.category ?? g.category, b.provider ?? g.provider,
    ['dice', 'coinflip', 'lucky6', 'spin'].includes(b.play_type) ? b.play_type : g.play_type,
    b.badge !== undefined ? (b.badge || null) : g.badge, b.color ?? g.color, Number(b.rtp) || g.rtp,
    Number(b.min_bet) || g.min_bet, Number(b.max_bet) || g.max_bet,
    b.is_featured !== undefined ? (b.is_featured ? 1 : 0) : g.is_featured,
    ['active', 'inactive'].includes(b.status) ? b.status : g.status,
    b.sort_order !== undefined ? parseInt(b.sort_order, 10) || g.sort_order : g.sort_order,
    b.description !== undefined ? b.description : g.description, g.id,
  ]);
  res.json({ game: db.get('SELECT * FROM games WHERE id = ?', [g.id]) });
});

router.delete('/games/:id', (req, res) => {
  db.run('DELETE FROM games WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
});

/* ------------------------------ Banners ------------------------------ */
router.get('/banners', (req, res) => res.json({ banners: db.all('SELECT * FROM banners ORDER BY sort_order ASC, id ASC') }));

router.post('/banners', (req, res) => {
  const b = req.body || {};
  if (!b.title) return res.status(400).json({ error: 'Banner title is required.' });
  const id = db.run('INSERT INTO banners (title, subtitle, cta_text, link, gradient, image_url, position, status, sort_order, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)', [
    b.title, b.subtitle || null, b.cta_text || 'View More', b.link || '/deposit', b.gradient || 'linear-gradient(120deg,#0f9d58,#0a5c3a)', b.image_url || null, b.position || 'home_hero', b.status === 'inactive' ? 'inactive' : 'active', parseInt(b.sort_order, 10) || 0, nowIso(),
  ]);
  res.status(201).json({ banner: db.get('SELECT * FROM banners WHERE id = ?', [id]) });
});

router.put('/banners/:id', (req, res) => {
  const row = db.get('SELECT * FROM banners WHERE id = ?', [req.params.id]);
  if (!row) return res.status(404).json({ error: 'Banner not found.' });
  const b = req.body || {};
  db.run('UPDATE banners SET title = ?, subtitle = ?, cta_text = ?, link = ?, gradient = ?, image_url = ?, position = ?, status = ?, sort_order = ? WHERE id = ?', [
    b.title ?? row.title, b.subtitle !== undefined ? b.subtitle : row.subtitle, b.cta_text ?? row.cta_text, b.link ?? row.link,
    b.gradient ?? row.gradient, b.image_url !== undefined ? b.image_url : row.image_url, b.position ?? row.position,
    ['active', 'inactive'].includes(b.status) ? b.status : row.status,
    b.sort_order !== undefined ? parseInt(b.sort_order, 10) || 0 : row.sort_order, row.id,
  ]);
  res.json({ banner: db.get('SELECT * FROM banners WHERE id = ?', [row.id]) });
});

router.delete('/banners/:id', (req, res) => {
  db.run('DELETE FROM banners WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
});

/* ----------------------------- Promotions ----------------------------- */
router.get('/promotions', (req, res) => res.json({ promotions: db.all('SELECT * FROM promotions ORDER BY id DESC') }));

router.post('/promotions', (req, res) => {
  const b = req.body || {};
  if (!b.title) return res.status(400).json({ error: 'Promotion title is required.' });
  const id = db.run('INSERT INTO promotions (title, description, bonus_percent, max_bonus, min_deposit, code, gradient, status, ends_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)', [
    b.title, b.description || null, Number(b.bonus_percent) || 0, Number(b.max_bonus) || 0, Number(b.min_deposit) || 0, b.code || null, b.gradient || 'linear-gradient(120deg,#7b2ff7,#f107a3)', b.status === 'inactive' ? 'inactive' : 'active', b.ends_at || null, nowIso(),
  ]);
  res.status(201).json({ promotion: db.get('SELECT * FROM promotions WHERE id = ?', [id]) });
});

router.put('/promotions/:id', (req, res) => {
  const row = db.get('SELECT * FROM promotions WHERE id = ?', [req.params.id]);
  if (!row) return res.status(404).json({ error: 'Promotion not found.' });
  const b = req.body || {};
  db.run('UPDATE promotions SET title = ?, description = ?, bonus_percent = ?, max_bonus = ?, min_deposit = ?, code = ?, gradient = ?, status = ?, ends_at = ? WHERE id = ?', [
    b.title ?? row.title, b.description !== undefined ? b.description : row.description,
    b.bonus_percent !== undefined ? Number(b.bonus_percent) || 0 : row.bonus_percent,
    b.max_bonus !== undefined ? Number(b.max_bonus) || 0 : row.max_bonus,
    b.min_deposit !== undefined ? Number(b.min_deposit) || 0 : row.min_deposit,
    b.code !== undefined ? b.code : row.code, b.gradient ?? row.gradient,
    ['active', 'inactive'].includes(b.status) ? b.status : row.status,
    b.ends_at !== undefined ? b.ends_at : row.ends_at, row.id,
  ]);
  res.json({ promotion: db.get('SELECT * FROM promotions WHERE id = ?', [row.id]) });
});

router.delete('/promotions/:id', (req, res) => {
  db.run('DELETE FROM promotions WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
});

/* ------------------------------ Deposits ------------------------------ */
router.get('/deposits', (req, res) => {
  const rows = db.all('SELECT d.*, u.username, u.phone FROM deposits d LEFT JOIN users u ON u.id = d.user_id ORDER BY d.id DESC LIMIT 200');
  res.json({ deposits: rows });
});

router.post('/deposits/:id/approve', (req, res) => {
  const dep = db.get('SELECT * FROM deposits WHERE id = ?', [req.params.id]);
  if (!dep) return res.status(404).json({ error: 'Deposit not found.' });
  if (dep.status !== 'pending') return res.status(400).json({ error: 'Deposit already processed.' });
  const user = db.get('SELECT * FROM users WHERE id = ?', [dep.user_id]);
  const bonus = round2(dep.bonus || 0);
  db.run('UPDATE users SET balance = balance + ? WHERE id = ?', [round2(dep.amount + bonus), user.id]);
  db.run("UPDATE deposits SET status = 'approved', processed_by = ?, processed_at = ?, note = ? WHERE id = ?", [req.user.id, nowIso(), (req.body || {}).note || null, dep.id]);
  db.run("UPDATE transactions SET status = 'completed', balance_after = (SELECT balance FROM users WHERE id = ?) WHERE user_id = ? AND type = 'deposit' AND status = 'pending' AND reference = ?", [user.id, user.id, dep.txn_id]);
  if (bonus > 0) db.addTransaction(user.id, 'bonus', bonus, { note: 'Deposit bonus', reference: 'DEP' + dep.id });
  // Referral commission to referrer
  if (user.referred_by) {
    const settings = db.getSettings();
    const pct = db.numSetting(settings, 'referral_percent', 5);
    if (pct > 0 && dep.amount > 0) {
      const comm = round2(dep.amount * pct / 100);
      db.run('UPDATE users SET balance = balance + ? WHERE id = ?', [comm, user.referred_by]);
      db.addTransaction(user.referred_by, 'referral', comm, { note: `Referral commission from ${user.username}`, reference: 'REF' + dep.id });
    }
  }
  res.json({ ok: true, deposit: db.get('SELECT * FROM deposits WHERE id = ?', [dep.id]) });
});

router.post('/deposits/:id/reject', (req, res) => {
  const dep = db.get('SELECT * FROM deposits WHERE id = ?', [req.params.id]);
  if (!dep) return res.status(404).json({ error: 'Deposit not found.' });
  if (dep.status !== 'pending') return res.status(400).json({ error: 'Deposit already processed.' });
  db.run("UPDATE deposits SET status = 'rejected', processed_by = ?, processed_at = ?, note = ? WHERE id = ?", [req.user.id, nowIso(), (req.body || {}).note || 'Rejected by admin', dep.id]);
  db.run("UPDATE transactions SET status = 'rejected' WHERE user_id = ? AND type = 'deposit' AND status = 'pending' AND reference = ?", [dep.user_id, dep.txn_id]);
  res.json({ ok: true, deposit: db.get('SELECT * FROM deposits WHERE id = ?', [dep.id]) });
});

/* ----------------------------- Withdrawals ----------------------------- */
router.get('/withdrawals', (req, res) => {
  const rows = db.all('SELECT w.*, u.username, u.phone FROM withdrawals w LEFT JOIN users u ON u.id = w.user_id ORDER BY w.id DESC LIMIT 200');
  res.json({ withdrawals: rows.map((w) => ({ ...w, account_snapshot: safeParse(w.account_snapshot) })) });
});

function safeParse(s) { try { return JSON.parse(s || '{}'); } catch (e) { return {}; } }

router.post('/withdrawals/:id/approve', (req, res) => {
  const w = db.get('SELECT * FROM withdrawals WHERE id = ?', [req.params.id]);
  if (!w) return res.status(404).json({ error: 'Withdrawal not found.' });
  if (w.status !== 'pending') return res.status(400).json({ error: 'Withdrawal already processed.' });
  db.run('UPDATE users SET locked_balance = MAX(locked_balance - ?, 0) WHERE id = ?', [w.amount, w.user_id]);
  db.run("UPDATE withdrawals SET status = 'approved', processed_by = ?, processed_at = ?, note = ? WHERE id = ?", [req.user.id, nowIso(), (req.body || {}).note || null, w.id]);
  db.run("UPDATE transactions SET status = 'completed', balance_after = (SELECT balance FROM users WHERE id = ?) WHERE user_id = ? AND type = 'withdrawal' AND status = 'pending' AND reference = ?", [w.user_id, w.user_id, 'W' + w.id]);
  res.json({ ok: true, withdrawal: db.get('SELECT * FROM withdrawals WHERE id = ?', [w.id]) });
});

router.post('/withdrawals/:id/reject', (req, res) => {
  const w = db.get('SELECT * FROM withdrawals WHERE id = ?', [req.params.id]);
  if (!w) return res.status(404).json({ error: 'Withdrawal not found.' });
  if (w.status !== 'pending') return res.status(400).json({ error: 'Withdrawal already processed.' });
  db.run('UPDATE users SET locked_balance = MAX(locked_balance - ?, 0), balance = balance + ? WHERE id = ?', [w.amount, w.amount, w.user_id]);
  db.run("UPDATE withdrawals SET status = 'rejected', processed_by = ?, processed_at = ?, note = ? WHERE id = ?", [req.user.id, nowIso(), (req.body || {}).note || 'Rejected by admin', w.id]);
  db.run("UPDATE transactions SET status = 'rejected', balance_after = (SELECT balance FROM users WHERE id = ?) WHERE user_id = ? AND type = 'withdrawal' AND status = 'pending' AND reference = ?", [w.user_id, w.user_id, 'W' + w.id]);
  db.addTransaction(w.user_id, 'refund', w.amount, { note: 'Withdrawal rejected - amount refunded', reference: 'W' + w.id });
  res.json({ ok: true });
});

/* ------------------------------- Sports ------------------------------- */
router.get('/sports', (req, res) => {
  const sports = db.all("SELECT * FROM sports ORDER BY CASE status WHEN 'live' THEN 0 WHEN 'upcoming' THEN 1 ELSE 2 END, id DESC");
  res.json({ sports: sports.map((s) => ({ ...s, markets: db.all('SELECT * FROM markets WHERE sport_id = ? ORDER BY id ASC', [s.id]) })) });
});

router.post('/sports', (req, res) => {
  const b = req.body || {};
  if (!b.home_team || !b.away_team) return res.status(400).json({ error: 'Home and away teams are required.' });
  const sid = db.run('INSERT INTO sports (sport, league, home_team, away_team, start_time, status, score_home, score_away, minute, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)', [
    b.sport || 'Football', b.league || null, b.home_team, b.away_team, b.start_time || nowIso(), ['upcoming', 'live', 'finished'].includes(b.status) ? b.status : 'upcoming', 0, 0, b.minute || null, nowIso(),
  ]);
  db.run('INSERT INTO markets (sport_id, name, odds_home, odds_draw, odds_away, status, created_at) VALUES (?,?,?,?,?,?,?)', [
    sid, 'Match Winner', Number(b.odds_home) || 1.9, b.odds_draw !== undefined ? Number(b.odds_draw) || 0 : 3.3, Number(b.odds_away) || 2.4, 'open', nowIso(),
  ]);
  res.status(201).json({ sport: { ...db.get('SELECT * FROM sports WHERE id = ?', [sid]), markets: db.all('SELECT * FROM markets WHERE sport_id = ?', [sid]) } });
});

router.put('/sports/:id', (req, res) => {
  const s = db.get('SELECT * FROM sports WHERE id = ?', [req.params.id]);
  if (!s) return res.status(404).json({ error: 'Event not found.' });
  const b = req.body || {};
  db.run('UPDATE sports SET sport = ?, league = ?, home_team = ?, away_team = ?, start_time = ?, status = ?, score_home = ?, score_away = ?, minute = ? WHERE id = ?', [
    b.sport ?? s.sport, b.league !== undefined ? b.league : s.league, b.home_team ?? s.home_team, b.away_team ?? s.away_team,
    b.start_time ?? s.start_time, ['upcoming', 'live', 'finished'].includes(b.status) ? b.status : s.status,
    b.score_home !== undefined ? parseInt(b.score_home, 10) || 0 : s.score_home,
    b.score_away !== undefined ? parseInt(b.score_away, 10) || 0 : s.score_away,
    b.minute !== undefined ? b.minute : s.minute, s.id,
  ]);
  res.json({ sport: db.get('SELECT * FROM sports WHERE id = ?', [s.id]) });
});

router.delete('/sports/:id', (req, res) => {
  const pending = db.get("SELECT COUNT(*) AS c FROM sports_bets WHERE sport_id = ? AND status = 'pending'", [req.params.id]).c;
  if (pending > 0) return res.status(400).json({ error: 'Settle pending bets before deleting this event.' });
  db.run('DELETE FROM markets WHERE sport_id = ?', [req.params.id]);
  db.run('DELETE FROM sports WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
});

router.post('/sports/:id/markets', (req, res) => {
  const s = db.get('SELECT * FROM sports WHERE id = ?', [req.params.id]);
  if (!s) return res.status(404).json({ error: 'Event not found.' });
  const b = req.body || {};
  const id = db.run('INSERT INTO markets (sport_id, name, odds_home, odds_draw, odds_away, status, created_at) VALUES (?,?,?,?,?,?,?)', [
    s.id, b.name || 'Market', Number(b.odds_home) || 1.9, b.odds_draw !== undefined ? Number(b.odds_draw) || 0 : 3.3, Number(b.odds_away) || 2.4, 'open', nowIso(),
  ]);
  res.status(201).json({ market: db.get('SELECT * FROM markets WHERE id = ?', [id]) });
});

router.put('/markets/:id', (req, res) => {
  const m = db.get('SELECT * FROM markets WHERE id = ?', [req.params.id]);
  if (!m) return res.status(404).json({ error: 'Market not found.' });
  const b = req.body || {};
  db.run('UPDATE markets SET name = ?, odds_home = ?, odds_draw = ?, odds_away = ?, status = ? WHERE id = ?', [
    b.name ?? m.name,
    b.odds_home !== undefined ? Number(b.odds_home) : m.odds_home,
    b.odds_draw !== undefined ? Number(b.odds_draw) : m.odds_draw,
    b.odds_away !== undefined ? Number(b.odds_away) : m.odds_away,
    ['open', 'suspended'].includes(b.status) ? b.status : (m.result ? 'settled' : m.status), m.id,
  ]);
  res.json({ market: db.get('SELECT * FROM markets WHERE id = ?', [m.id]) });
});

router.post('/markets/:id/settle', (req, res) => {
  const m = db.get('SELECT * FROM markets WHERE id = ?', [req.params.id]);
  if (!m) return res.status(404).json({ error: 'Market not found.' });
  if (m.result) return res.status(400).json({ error: 'Market already settled.' });
  const result = (req.body || {}).result;
  if (!['home', 'draw', 'away', 'void'].includes(result)) return res.status(400).json({ error: 'Result must be home, draw, away or void.' });
  const bets = db.all("SELECT * FROM sports_bets WHERE market_id = ? AND status = 'pending'", [m.id]);
  let winners = 0, losers = 0;
  for (const bet of bets) {
    if (result === 'void') {
      db.run('UPDATE users SET balance = balance + ? WHERE id = ?', [bet.stake, bet.user_id]);
      db.addTransaction(bet.user_id, 'refund', bet.stake, { note: 'Market voided - stake refunded', reference: 'SB' + bet.id });
      db.run("UPDATE sports_bets SET status = 'void', payout = ?, settled_at = ? WHERE id = ?", [bet.stake, nowIso(), bet.id]);
      continue;
    }
    if (bet.selection === result) {
      const payout = round2(bet.stake * bet.odds);
      db.run('UPDATE users SET balance = balance + ? WHERE id = ?', [payout, bet.user_id]);
      db.addTransaction(bet.user_id, 'win', payout, { note: `Sports win: ${bet.bet_label}`, reference: 'SB' + bet.id });
      db.run("UPDATE sports_bets SET status = 'won', payout = ?, settled_at = ? WHERE id = ?", [payout, nowIso(), bet.id]);
      winners++;
    } else {
      db.run("UPDATE sports_bets SET status = 'lost', payout = 0, settled_at = ? WHERE id = ?", [nowIso(), bet.id]);
      losers++;
    }
  }
  db.run("UPDATE markets SET status = 'settled', result = ? WHERE id = ?", [result, m.id]);
  db.run("UPDATE sports SET status = 'finished' WHERE id = ? AND NOT EXISTS (SELECT 1 FROM markets WHERE sport_id = ? AND result IS NULL)", [m.sport_id, m.sport_id]);
  res.json({ ok: true, settled_bets: bets.length, winners, losers, market: db.get('SELECT * FROM markets WHERE id = ?', [m.id]) });
});

router.delete('/markets/:id', (req, res) => {
  const pending = db.get("SELECT COUNT(*) AS c FROM sports_bets WHERE market_id = ? AND status = 'pending'", [req.params.id]).c;
  if (pending > 0) return res.status(400).json({ error: 'Settle pending bets before deleting this market.' });
  db.run('DELETE FROM markets WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
});

/* ------------------------------ Settings ------------------------------ */
const PUBLIC_SETTING_KEYS = [
  'site_name', 'tagline', 'currency', 'support_phone', 'support_email', 'marquee', 'min_deposit', 'max_deposit',
  'min_withdraw', 'max_withdraw', 'signup_bonus', 'welcome_bonus_percent', 'welcome_bonus_max', 'referral_percent',
  'deposit_bkash', 'deposit_nagad', 'deposit_rocket', 'bank_deposit_info', 'maintenance', 'site_notice',
];

router.get('/settings', (req, res) => res.json({ settings: db.getSettings() }));

router.put('/settings', (req, res) => {
  const body = req.body || {};
  for (const key of PUBLIC_SETTING_KEYS) {
    if (body[key] !== undefined) db.setSetting(key, body[key]);
  }
  res.json({ settings: db.getSettings() });
});

/* ----------------------------- VIP levels ----------------------------- */
router.get('/vip-levels', (req, res) => res.json({ vip_levels: db.all('SELECT * FROM vip_levels ORDER BY level ASC') }));

router.put('/vip-levels', (req, res) => {
  const levels = Array.isArray((req.body || {}).vip_levels) ? req.body.vip_levels : [];
  for (const l of levels) {
    const lvl = parseInt(l.level, 10);
    if (!lvl) continue;
    const existing = db.get('SELECT * FROM vip_levels WHERE level = ?', [lvl]);
    if (existing) {
      db.run('UPDATE vip_levels SET name = ?, min_turnover = ?, cashback_percent = ?, weekly_bonus = ?, perks = ? WHERE level = ?', [
        l.name || existing.name, Number(l.min_turnover) || 0, Number(l.cashback_percent) || 0, Number(l.weekly_bonus) || 0, l.perks ?? existing.perks, lvl,
      ]);
    } else {
      db.run('INSERT INTO vip_levels (level, name, min_turnover, cashback_percent, weekly_bonus, perks) VALUES (?,?,?,?,?,?)', [
        lvl, l.name || 'Level ' + lvl, Number(l.min_turnover) || 0, Number(l.cashback_percent) || 0, Number(l.weekly_bonus) || 0, l.perks || '',
      ]);
    }
  }
  res.json({ vip_levels: db.all('SELECT * FROM vip_levels ORDER BY level ASC') });
});

module.exports = router;
