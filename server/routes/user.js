'use strict';
const express = require('express');
const crypto = require('crypto');
const db = require('../db');
const { authRequired } = require('../auth');
const router = express.Router();

router.use(authRequired);

const round2 = db.round2;
const nowIso = () => new Date().toISOString();

/* ------------------------------- Wallet ------------------------------- */
router.get('/wallet', (req, res) => {
  const u = db.get('SELECT * FROM users WHERE id = ?', [req.user.id]);
  const settings = db.getSettings();
  res.json({
    balance: round2(u.balance),
    locked_balance: round2(u.locked_balance),
    turnover: round2(u.turnover),
    vip_level: u.vip_level,
    currency: settings.currency,
    settings: {
      min_deposit: db.numSetting(settings, 'min_deposit', 100),
      max_deposit: db.numSetting(settings, 'max_deposit', 500000),
      min_withdraw: db.numSetting(settings, 'min_withdraw', 500),
      max_withdraw: db.numSetting(settings, 'max_withdraw', 200000),
      deposit_bkash: settings.deposit_bkash,
      deposit_nagad: settings.deposit_nagad,
      deposit_rocket: settings.deposit_rocket,
      bank_deposit_info: settings.bank_deposit_info,
      welcome_bonus_percent: db.numSetting(settings, 'welcome_bonus_percent', 0),
      welcome_bonus_max: db.numSetting(settings, 'welcome_bonus_max', 0),
    },
  });
});

router.get('/transactions', (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || '100', 10) || 100, 200);
  const rows = db.all('SELECT * FROM transactions WHERE user_id = ? ORDER BY id DESC LIMIT ?', [req.user.id, limit]);
  res.json({ transactions: rows });
});

/* ---------------------------- Bank accounts ---------------------------- */
router.get('/bank-accounts', (req, res) => {
  res.json({ accounts: db.all('SELECT * FROM bank_accounts WHERE user_id = ? ORDER BY is_default DESC, id DESC', [req.user.id]) });
});

router.post('/bank-accounts', (req, res) => {
  const { account_type, account_name, account_number, bank_name, branch } = req.body || {};
  const type = ['bank', 'bkash', 'nagad', 'rocket'].includes(account_type) ? account_type : 'bank';
  if (!account_name || !account_number) return res.status(400).json({ error: 'Account holder name and account number are required.' });
  if (type === 'bank' && !bank_name) return res.status(400).json({ error: 'Bank name is required for bank accounts.' });
  if (!/^[0-9]{6,25}$/.test(String(account_number).replace(/[\s-]/g, ''))) return res.status(400).json({ error: 'Please enter a valid account number.' });
  const existing = db.get('SELECT COUNT(*) AS c FROM bank_accounts WHERE user_id = ?', [req.user.id]).c;
  const isDefault = existing === 0 ? 1 : 0;
  const id = db.run(
    'INSERT INTO bank_accounts (user_id, account_type, account_name, account_number, bank_name, branch, is_default, created_at) VALUES (?,?,?,?,?,?,?,?)',
    [req.user.id, type, account_name, account_number, bank_name || null, branch || null, isDefault, nowIso()]
  );
  res.status(201).json({ account: db.get('SELECT * FROM bank_accounts WHERE id = ?', [id]) });
});

router.put('/bank-accounts/:id/default', (req, res) => {
  const acc = db.get('SELECT * FROM bank_accounts WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!acc) return res.status(404).json({ error: 'Account not found.' });
  db.run('UPDATE bank_accounts SET is_default = 0 WHERE user_id = ?', [req.user.id]);
  db.run('UPDATE bank_accounts SET is_default = 1 WHERE id = ?', [acc.id]);
  res.json({ ok: true });
});

router.delete('/bank-accounts/:id', (req, res) => {
  const acc = db.get('SELECT * FROM bank_accounts WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!acc) return res.status(404).json({ error: 'Account not found.' });
  const pending = db.get("SELECT COUNT(*) AS c FROM withdrawals WHERE bank_account_id = ? AND status = 'pending'", [acc.id]).c;
  if (pending > 0) return res.status(400).json({ error: 'Cannot delete an account with pending withdrawals.' });
  db.run('DELETE FROM bank_accounts WHERE id = ?', [acc.id]);
  res.json({ ok: true });
});

/* ------------------------------ Deposits ------------------------------ */
function computeDepositBonus(userId, amount, promotionId) {
  const settings = db.getSettings();
  const promo = promotionId ? db.get("SELECT * FROM promotions WHERE id = ? AND status = 'active'", [promotionId]) : null;
  if (promo) {
    if (amount < promo.min_deposit) return { bonus: 0, promo, error: `Minimum deposit for this promotion is ${promo.min_deposit}.` };
    let bonus = round2(amount * promo.bonus_percent / 100);
    if (promo.max_bonus > 0) bonus = Math.min(bonus, promo.max_bonus);
    return { bonus, promo: promo.id };
  }
  const approvedCount = db.get("SELECT COUNT(*) AS c FROM deposits WHERE user_id = ? AND status = 'approved'", [userId]).c;
  if (approvedCount === 0) {
    const pct = db.numSetting(settings, 'welcome_bonus_percent', 0);
    const max = db.numSetting(settings, 'welcome_bonus_max', 0);
    if (pct > 0) {
      let bonus = round2(amount * pct / 100);
      if (max > 0) bonus = Math.min(bonus, max);
      return { bonus, promo: null };
    }
  }
  return { bonus: 0, promo: null };
}

router.post('/deposits', (req, res) => {
  const { amount, method, sender_number, txn_id, promotion_id } = req.body || {};
  const amt = round2(Number(amount));
  const settings = db.getSettings();
  const min = db.numSetting(settings, 'min_deposit', 100);
  const max = db.numSetting(settings, 'max_deposit', 500000);
  if (!Number.isFinite(amt) || amt < min) return res.status(400).json({ error: `Minimum deposit amount is ${min}.` });
  if (amt > max) return res.status(400).json({ error: `Maximum deposit amount is ${max}.` });
  if (!['bkash', 'nagad', 'rocket', 'bank'].includes(method)) return res.status(400).json({ error: 'Please choose a valid deposit method.' });
  if (!sender_number || !txn_id) return res.status(400).json({ error: 'Sender number and transaction ID are required.' });

  const dup = db.get("SELECT id FROM deposits WHERE txn_id = ? AND status != 'rejected'", [String(txn_id).trim()]);
  if (dup) return res.status(409).json({ error: 'This transaction ID has already been submitted.' });

  const { bonus, promo, error } = computeDepositBonus(req.user.id, amt, promotion_id ? Number(promotion_id) : null);
  if (error) return res.status(400).json({ error });

  const id = db.run(
    'INSERT INTO deposits (user_id, amount, bonus, method, sender_number, txn_id, promotion_id, status, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    [req.user.id, amt, bonus, method, String(sender_number).trim(), String(txn_id).trim(), promo, 'pending', nowIso()]
  );
  db.addTransaction(req.user.id, 'deposit', amt, { status: 'pending', method, reference: String(txn_id).trim(), note: bonus > 0 ? `Deposit request (bonus ${bonus})` : 'Deposit request' });
  res.status(201).json({ deposit: db.get('SELECT * FROM deposits WHERE id = ?', [id]), message: 'Deposit request submitted. Waiting for admin approval.' });
});

router.get('/deposits', (req, res) => {
  res.json({ deposits: db.all('SELECT * FROM deposits WHERE user_id = ? ORDER BY id DESC LIMIT 50', [req.user.id]) });
});

/* ----------------------------- Withdrawals ----------------------------- */
router.post('/withdrawals', (req, res) => {
  const { amount, bank_account_id, note } = req.body || {};
  const amt = round2(Number(amount));
  const settings = db.getSettings();
  const min = db.numSetting(settings, 'min_withdraw', 500);
  const max = db.numSetting(settings, 'max_withdraw', 200000);
  if (!Number.isFinite(amt) || amt < min) return res.status(400).json({ error: `Minimum withdrawal amount is ${min}.` });
  if (amt > max) return res.status(400).json({ error: `Maximum withdrawal amount is ${max}.` });
  const acc = db.get('SELECT * FROM bank_accounts WHERE id = ? AND user_id = ?', [bank_account_id, req.user.id]);
  if (!acc) return res.status(400).json({ error: 'Please select a valid withdrawal account.' });
  const u = db.get('SELECT * FROM users WHERE id = ?', [req.user.id]);
  if (u.balance < amt) return res.status(400).json({ error: 'Insufficient balance.' });

  db.run('UPDATE users SET balance = balance - ?, locked_balance = locked_balance + ? WHERE id = ?', [amt, amt, req.user.id]);
  const snapshot = JSON.stringify({ account_type: acc.account_type, account_name: acc.account_name, account_number: acc.account_number, bank_name: acc.bank_name, branch: acc.branch });
  const id = db.run(
    'INSERT INTO withdrawals (user_id, amount, bank_account_id, account_snapshot, status, note, created_at) VALUES (?,?,?,?,?,?,?)',
    [req.user.id, amt, acc.id, snapshot, 'pending', note || null, nowIso()]
  );
  db.addTransaction(req.user.id, 'withdrawal', -amt, { status: 'pending', method: acc.account_type, reference: 'W' + id, note: 'Withdrawal request' });
  res.status(201).json({ withdrawal: db.get('SELECT * FROM withdrawals WHERE id = ?', [id]), message: 'Withdrawal request submitted. Waiting for admin approval.' });
});

router.get('/withdrawals', (req, res) => {
  res.json({ withdrawals: db.all('SELECT * FROM withdrawals WHERE user_id = ? ORDER BY id DESC LIMIT 50', [req.user.id]) });
});

/* ------------------------------- Invite ------------------------------- */
router.get('/invite', (req, res) => {
  const settings = db.getSettings();
  const referrals = db.all(
    `SELECT u.id, u.username, u.created_at,
       (SELECT COALESCE(SUM(amount),0) FROM deposits d WHERE d.user_id = u.id AND d.status = 'approved') AS total_deposits
     FROM users u WHERE u.referred_by = ? ORDER BY u.id DESC`, [req.user.id]
  );
  const earned = db.get("SELECT COALESCE(SUM(amount),0) AS s FROM transactions WHERE user_id = ? AND type = 'referral'", [req.user.id]).s;
  res.json({
    referral_code: req.user.referral_code,
    referral_percent: db.numSetting(settings, 'referral_percent', 5),
    referrals,
    total_earned: round2(earned),
  });
});

/* -------------------------------- VIP -------------------------------- */
router.get('/vip', (req, res) => {
  const u = db.get('SELECT * FROM users WHERE id = ?', [req.user.id]);
  const levels = db.all('SELECT * FROM vip_levels ORDER BY level ASC');
  const current = levels.find((l) => l.level === u.vip_level) || levels[0];
  const next = levels.find((l) => l.level === u.vip_level + 1) || null;
  const lastClaim = u.last_bonus_at ? Number(u.last_bonus_at) : 0;
  res.json({
    vip_level: u.vip_level, turnover: round2(u.turnover), current, next, levels,
    can_claim: !lastClaim || Date.now() - lastClaim >= 24 * 3600 * 1000,
    next_claim_at: lastClaim ? lastClaim + 24 * 3600 * 1000 : null,
  });
});

router.post('/vip/claim', (req, res) => {
  const u = db.get('SELECT * FROM users WHERE id = ?', [req.user.id]);
  const level = db.get('SELECT * FROM vip_levels WHERE level = ?', [u.vip_level]);
  if (!level || level.weekly_bonus <= 0) return res.status(400).json({ error: 'No VIP bonus available at your current level.' });
  const last = u.last_bonus_at ? Number(u.last_bonus_at) : 0;
  if (last && Date.now() - last < 24 * 3600 * 1000) return res.status(400).json({ error: 'VIP bonus can be claimed once every 24 hours.' });
  const amt = round2(level.weekly_bonus);
  db.run('UPDATE users SET balance = balance + ?, last_bonus_at = ? WHERE id = ?', [amt, Date.now(), req.user.id]);
  db.addTransaction(req.user.id, 'bonus', amt, { note: `${level.name} VIP bonus`, reference: 'VIP' });
  res.json({ ok: true, amount: amt, message: `You claimed ${amt} VIP bonus!` });
});

/* ------------------------------ Games play ------------------------------ */
const SPIN_TABLE = [0, 0, 0, 0, 0, 1.2, 1.5, 2, 3, 5];

router.post('/games/:slug/play', (req, res) => {
  const game = db.get("SELECT * FROM games WHERE slug = ? AND status = 'active'", [req.params.slug]);
  if (!game) return res.status(404).json({ error: 'Game not found or inactive.' });
  const stake = round2(Number((req.body || {}).stake));
  if (!Number.isFinite(stake) || stake < game.min_bet) return res.status(400).json({ error: `Minimum bet for this game is ${game.min_bet}.` });
  if (stake > game.max_bet) return res.status(400).json({ error: `Maximum bet for this game is ${game.max_bet}.` });
  const u = db.get('SELECT * FROM users WHERE id = ?', [req.user.id]);
  if (u.balance < stake) return res.status(400).json({ error: 'Insufficient balance.' });

  let multiplier = 0;
  let win = false;
  const detail = {};
  const choice = String((req.body || {}).choice || '');

  if (game.play_type === 'dice') {
    const target = parseInt((req.body || {}).target, 10);
    if (choice !== 'under' && choice !== 'over') return res.status(400).json({ error: 'Choose under or over.' });
    if (!Number.isFinite(target) || target < 2 || target > 98) return res.status(400).json({ error: 'Target must be between 2 and 98.' });
    const roll = crypto.randomInt(1, 101);
    const winChance = choice === 'under' ? target - 1 : 100 - target;
    win = choice === 'under' ? roll < target : roll > target;
    multiplier = Math.floor((99 / winChance * 0.98) * 100) / 100;
    Object.assign(detail, { roll, target, choice });
  } else if (game.play_type === 'coinflip') {
    if (choice !== 'heads' && choice !== 'tails') return res.status(400).json({ error: 'Choose heads or tails.' });
    const flip = crypto.randomInt(0, 2) === 0 ? 'heads' : 'tails';
    win = flip === choice;
    multiplier = 1.96;
    Object.assign(detail, { flip, choice });
  } else if (game.play_type === 'lucky6') {
    const pick = parseInt(choice || (req.body || {}).number, 10);
    if (!Number.isFinite(pick) || pick < 1 || pick > 6) return res.status(400).json({ error: 'Pick a lucky number from 1 to 6.' });
    const roll = crypto.randomInt(1, 7);
    win = roll === pick;
    multiplier = 5.5;
    Object.assign(detail, { roll, pick });
  } else {
    const idx = crypto.randomInt(0, SPIN_TABLE.length);
    multiplier = SPIN_TABLE[idx];
    win = multiplier >= 1;
    Object.assign(detail, { segment: idx, multiplier });
  }

  const payout = win ? round2(stake * multiplier) : 0;
  // Wallet update: stake deducted, payout credited, turnover increased
  db.run('UPDATE users SET balance = balance - ? + ?, turnover = turnover + ? WHERE id = ?', [stake, payout, stake, req.user.id]);
  db.addTransaction(req.user.id, 'bet', -stake, { method: game.title, reference: 'BET-' + game.slug, note: `Bet placed on ${game.title}` });
  if (payout > 0) {
    db.addTransaction(req.user.id, 'win', payout, { method: game.title, reference: 'WIN-' + game.slug, note: `Win on ${game.title} (x${multiplier})` });
  }
  const betId = db.run(
    'INSERT INTO game_bets (user_id, game_id, game_title, stake, payout, multiplier, result, detail, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    [req.user.id, game.id, game.title, stake, payout, multiplier, payout > 0 ? 'win' : 'lose', JSON.stringify(detail), nowIso()]
  );
  db.recalcVip(req.user.id);
  const updated = db.get('SELECT * FROM users WHERE id = ?', [req.user.id]);
  res.json({
    bet_id: betId,
    game: { slug: game.slug, title: game.title, play_type: game.play_type },
    result: payout > 0 ? 'win' : 'lose',
    win,
    multiplier,
    stake,
    payout,
    profit: round2(payout - stake),
    detail,
    balance: round2(updated.balance),
    vip_level: updated.vip_level,
  });
});

router.get('/game-bets', (req, res) => {
  const rows = db.all('SELECT * FROM game_bets WHERE user_id = ? ORDER BY id DESC LIMIT 50', [req.user.id]);
  res.json({ bets: rows.map((b) => ({ ...b, detail: safeJson(b.detail) })) });
});

function safeJson(s) {
  try { return JSON.parse(s || '{}'); } catch (e) { return {}; }
}

/* ----------------------------- Sports bets ----------------------------- */
const SELECTION_LABEL = { home: 'Home Win', draw: 'Draw', away: 'Away Win' };

router.post('/sports/bets', (req, res) => {
  const { market_id, selection, stake: rawStake } = req.body || {};
  const stake = round2(Number(rawStake));
  if (!Number.isFinite(stake) || stake < 10) return res.status(400).json({ error: 'Minimum bet amount is 10.' });
  const market = db.get('SELECT * FROM markets WHERE id = ?', [market_id]);
  if (!market) return res.status(404).json({ error: 'Market not found.' });
  if (market.status !== 'open') return res.status(400).json({ error: 'This market is not open for betting.' });
  const sport = db.get('SELECT * FROM sports WHERE id = ?', [market.sport_id]);
  if (!sport) return res.status(404).json({ error: 'Event not found.' });
  if (sport.status === 'finished') return res.status(400).json({ error: 'This event has finished.' });
  const oddsMap = { home: market.odds_home, draw: market.odds_draw, away: market.odds_away };
  const odds = Number(oddsMap[selection]);
  if (!['home', 'draw', 'away'].includes(selection) || !odds || odds <= 1) return res.status(400).json({ error: 'Please select a valid outcome.' });
  const u = db.get('SELECT * FROM users WHERE id = ?', [req.user.id]);
  if (u.balance < stake) return res.status(400).json({ error: 'Insufficient balance.' });

  const pickTeam = selection === 'home' ? sport.home_team : selection === 'away' ? sport.away_team : 'Draw';
  const betLabel = `${sport.home_team} vs ${sport.away_team} — ${pickTeam}`;
  db.run('UPDATE users SET balance = balance - ?, turnover = turnover + ? WHERE id = ?', [stake, stake, req.user.id]);
  db.addTransaction(req.user.id, 'bet', -stake, { method: 'Sports', reference: 'SBET', note: betLabel });
  const id = db.run(
    'INSERT INTO sports_bets (user_id, market_id, sport_id, bet_label, selection, odds, stake, status, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    [req.user.id, market.id, sport.id, betLabel, selection, odds, stake, 'pending', nowIso()]
  );
  db.recalcVip(req.user.id);
  const updated = db.get('SELECT balance FROM users WHERE id = ?', [req.user.id]);
  res.status(201).json({
    bet: db.get('SELECT * FROM sports_bets WHERE id = ?', [id]),
    potential_payout: round2(stake * odds),
    balance: round2(updated.balance),
  });
});

router.get('/sports-bets', (req, res) => {
  const rows = db.all(
    `SELECT b.*, s.sport, s.league, s.home_team, s.away_team, s.status AS event_status, s.score_home, s.score_away
     FROM sports_bets b LEFT JOIN sports s ON s.id = b.sport_id
     WHERE b.user_id = ? ORDER BY b.id DESC LIMIT 50`, [req.user.id]
  );
  res.json({ bets: rows });
});

/* ------------------------- Home overview (user) ------------------------- */
router.get('/overview', (req, res) => {
  const u = db.get('SELECT * FROM users WHERE id = ?', [req.user.id]);
  const recent = db.all('SELECT * FROM transactions WHERE user_id = ? ORDER BY id DESC LIMIT 5', [req.user.id]);
  res.json({
    user: db.publicUser(u),
    transactions: recent,
    games: db.all("SELECT * FROM games WHERE status = 'active' AND is_featured = 1 ORDER BY sort_order ASC LIMIT 6"),
  });
});

module.exports = router;
