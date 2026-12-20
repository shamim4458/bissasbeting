'use strict';
/**
 * Database layer: SQLite via sql.js (WASM, no native build) persisted to data/db.sqlite.
 * Exposes small synchronous helpers used by all route modules.
 */
const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const bcrypt = require('bcryptjs');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.sqlite');

let SQL = null;
let raw = null; // sql.js Database
let saveTimer = null;

function initSql() {
  if (SQL) return SQL;
  const distDir = path.join(__dirname, '..', 'node_modules', 'sql.js', 'dist');
  SQL = require('sql.js')({
    locateFile: (file) => path.join(distDir, file),
  });
  return SQL;
}

async function open() {
  if (raw) return;
  const S = await initSql();
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    const buf = fs.readFileSync(DB_FILE);
    raw = new S.Database(new Uint8Array(buf));
  } else {
    raw = new S.Database();
  }
  migrate();
  seed();
  saveNow();
}

function exportBytes() {
  return Buffer.from(raw.export());
}

function saveNow() {
  if (!raw) return;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, exportBytes());
  fs.renameSync(tmp, DB_FILE);
}

function save() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try { saveNow(); } catch (e) { console.error('DB save failed', e.message); }
  }, 30);
  if (saveTimer.unref) saveTimer.unref();
}

function all(sql, params = []) {
  const stmt = raw.prepare(sql);
  const rows = [];
  try {
    if (params && params.length) stmt.bind(params);
    while (stmt.step()) rows.push(stmt.getAsObject());
  } finally {
    stmt.free();
  }
  return rows;
}

function get(sql, params = []) {
  const rows = all(sql, params);
  return rows[0] || null;
}

function run(sql, params = []) {
  raw.run(sql, params);
  const r = get('SELECT last_insert_rowid() AS id');
  save();
  return r ? r.id : null;
}

function exec(sql) {
  raw.exec(sql);
  save();
}

/* ------------------------------- Schema ------------------------------- */
function migrate() {
  raw.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    phone TEXT,
    email TEXT,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    status TEXT NOT NULL DEFAULT 'active',
    balance REAL NOT NULL DEFAULT 0,
    locked_balance REAL NOT NULL DEFAULT 0,
    turnover REAL NOT NULL DEFAULT 0,
    vip_level INTEGER NOT NULL DEFAULT 1,
    referral_code TEXT UNIQUE,
    referred_by INTEGER,
    last_bonus_at INTEGER,
    created_at TEXT NOT NULL,
    last_login TEXT
  );
  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    type TEXT NOT NULL,
    amount REAL NOT NULL,
    balance_after REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'completed',
    method TEXT,
    reference TEXT,
    note TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS bank_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    account_type TEXT NOT NULL DEFAULT 'bank',
    account_name TEXT NOT NULL,
    account_number TEXT NOT NULL,
    bank_name TEXT,
    branch TEXT,
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS deposits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    amount REAL NOT NULL,
    bonus REAL NOT NULL DEFAULT 0,
    method TEXT NOT NULL,
    sender_number TEXT,
    txn_id TEXT,
    promotion_id INTEGER,
    status TEXT NOT NULL DEFAULT 'pending',
    note TEXT,
    processed_by INTEGER,
    processed_at TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS withdrawals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    amount REAL NOT NULL,
    bank_account_id INTEGER,
    account_snapshot TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    note TEXT,
    processed_by INTEGER,
    processed_at TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS games (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'originals',
    provider TEXT DEFAULT 'Bissas Originals',
    play_type TEXT NOT NULL DEFAULT 'dice',
    badge TEXT,
    color TEXT DEFAULT '#16b76a',
    rtp REAL DEFAULT 97,
    min_bet REAL DEFAULT 10,
    max_bet REAL DEFAULT 100000,
    is_featured INTEGER DEFAULT 0,
    status TEXT DEFAULT 'active',
    sort_order INTEGER DEFAULT 0,
    description TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS game_bets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    game_id INTEGER NOT NULL,
    game_title TEXT,
    stake REAL NOT NULL,
    payout REAL NOT NULL DEFAULT 0,
    multiplier REAL NOT NULL DEFAULT 0,
    result TEXT NOT NULL,
    detail TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sport TEXT NOT NULL DEFAULT 'Football',
    league TEXT,
    home_team TEXT NOT NULL,
    away_team TEXT NOT NULL,
    start_time TEXT,
    status TEXT NOT NULL DEFAULT 'upcoming',
    score_home INTEGER DEFAULT 0,
    score_away INTEGER DEFAULT 0,
    minute TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS markets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sport_id INTEGER NOT NULL,
    name TEXT NOT NULL DEFAULT 'Match Winner',
    odds_home REAL NOT NULL DEFAULT 1.9,
    odds_draw REAL NOT NULL DEFAULT 3.3,
    odds_away REAL NOT NULL DEFAULT 2.4,
    status TEXT NOT NULL DEFAULT 'open',
    result TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sports_bets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    market_id INTEGER NOT NULL,
    sport_id INTEGER NOT NULL,
    bet_label TEXT,
    selection TEXT NOT NULL,
    odds REAL NOT NULL,
    stake REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    payout REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    settled_at TEXT
  );
  CREATE TABLE IF NOT EXISTS banners (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    subtitle TEXT,
    cta_text TEXT,
    link TEXT,
    gradient TEXT DEFAULT 'linear-gradient(120deg,#0f9d58,#0a5c3a)',
    image_url TEXT,
    position TEXT DEFAULT 'home_hero',
    status TEXT DEFAULT 'active',
    sort_order INTEGER DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS promotions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    bonus_percent REAL DEFAULT 0,
    max_bonus REAL DEFAULT 0,
    min_deposit REAL DEFAULT 0,
    code TEXT,
    gradient TEXT DEFAULT 'linear-gradient(120deg,#7b2ff7,#f107a3)',
    status TEXT DEFAULT 'active',
    ends_at TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS vip_levels (
    level INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    min_turnover REAL NOT NULL DEFAULT 0,
    cashback_percent REAL NOT NULL DEFAULT 0,
    weekly_bonus REAL NOT NULL DEFAULT 0,
    perks TEXT
  );
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  );
  `);
}

/* ------------------------------- Seed ------------------------------- */
const DEFAULT_SETTINGS = {
  site_name: 'BISSAS BETTING',
  tagline: 'Play Smart. Win Big.',
  currency: '৳',
  support_phone: '+8801700000000',
  support_email: 'support@bissasbetting.com',
  marquee: '🎉 Welcome bonus up to ৳10,000 on your first deposit • 24/7 fast withdrawal • Live sports odds every day!',
  min_deposit: '100',
  max_deposit: '500000',
  min_withdraw: '500',
  max_withdraw: '200000',
  signup_bonus: '0',
  welcome_bonus_percent: '20',
  welcome_bonus_max: '10000',
  referral_percent: '5',
  deposit_bkash: '01700000000',
  deposit_nagad: '01700000000',
  deposit_rocket: '01700000000',
  bank_deposit_info: 'Bissas Betting Ltd • Dutch-Bangla Bank • A/C: 1234567890123 • Routing: 090105001',
  maintenance: '0',
  site_notice: 'All deposits are verified by our team within 5-15 minutes.',
};

const VIP_LEVELS = [
  { level: 1, name: 'Bronze', min_turnover: 0, cashback_percent: 1, weekly_bonus: 50, perks: 'Basic support, daily login rewards' },
  { level: 2, name: 'Silver', min_turnover: 10000, cashback_percent: 2, weekly_bonus: 200, perks: 'Priority support, 2% cashback' },
  { level: 3, name: 'Gold', min_turnover: 50000, cashback_percent: 3, weekly_bonus: 600, perks: 'Faster withdrawals, higher bet limits' },
  { level: 4, name: 'Platinum', min_turnover: 200000, cashback_percent: 5, weekly_bonus: 1500, perks: 'Personal VIP manager, exclusive bonuses' },
  { level: 5, name: 'Diamond', min_turnover: 1000000, cashback_percent: 8, weekly_bonus: 5000, perks: 'Custom perks, instant withdrawals' },
];

const GAMES_SEED = [
  { slug: 'dice-royale', title: 'Dice Royale', category: 'originals', play_type: 'dice', badge: 'HOT', color: '#16b76a', rtp: 98, is_featured: 1, sort_order: 1, description: 'Roll the dice and predict whether the number lands under or over your target.' },
  { slug: 'coin-flip', title: 'Coin Flip', category: 'originals', play_type: 'coinflip', badge: 'NEW', color: '#f59e0b', rtp: 96, is_featured: 1, sort_order: 2, description: 'Pick heads or tails and double your bet.' },
  { slug: 'lucky-6', title: 'Lucky 6', category: 'originals', play_type: 'lucky6', badge: 'x5.5', color: '#8b5cf6', rtp: 95, is_featured: 1, sort_order: 3, description: 'Choose a lucky number from 1 to 6 and win up to 5.5x.' },
  { slug: 'lucky-wheel', title: 'Lucky Wheel', category: 'originals', play_type: 'spin', badge: 'x5', color: '#ef4444', rtp: 95, is_featured: 1, sort_order: 4, description: 'Spin the wheel for multipliers up to 5x.' },
  { slug: 'mega-slots-777', title: 'Mega Slots 777', category: 'slots', provider: 'Bissas Originals', play_type: 'spin', badge: 'JACKPOT', color: '#f43f5e', rtp: 97, is_featured: 1, sort_order: 5, description: 'Classic 777 slot experience with instant multipliers.' },
  { slug: 'golden-roulette', title: 'Golden Roulette', category: 'table', provider: 'Bissas Originals', play_type: 'lucky6', badge: 'LIVE', color: '#d4af37', rtp: 96, is_featured: 0, sort_order: 6, description: 'Fast roulette with 5.5x single number payouts.' },
  { slug: 'speed-crash', title: 'Speed Crash', category: 'crash', provider: 'Bissas Originals', play_type: 'spin', badge: 'HOT', color: '#06b6d4', rtp: 96, is_featured: 0, sort_order: 7, description: 'Ride the multiplier before the crash.' },
  { slug: 'dice-ice', title: 'Ice Dice', category: 'originals', provider: 'Bissas Originals', play_type: 'dice', badge: null, color: '#3b82f6', rtp: 98, is_featured: 0, sort_order: 8, description: 'Cold numbers, hot payouts. Under/over dice game.' },
  { slug: 'baccarat-pro', title: 'Baccarat Pro', category: 'table', provider: 'Bissas Originals', play_type: 'coinflip', badge: null, color: '#e11d48', rtp: 98, is_featured: 0, sort_order: 9, description: 'Classic baccarat style coin flip with 1.96x payout.' },
  { slug: 'lucky-6-asia', title: 'Lucky 6 Asia', category: 'arcade', provider: 'Bissas Originals', play_type: 'lucky6', badge: 'NEW', color: '#10b981', rtp: 95, is_featured: 0, sort_order: 10, description: 'Asian-style lucky number arcade game.' },
  { slug: 'rocket-dice', title: 'Rocket Dice', category: 'crash', provider: 'Bissas Originals', play_type: 'dice', badge: null, color: '#f97316', rtp: 98, is_featured: 0, sort_order: 11, description: 'Launch your luck with a single dice roll.' },
  { slug: 'platinum-coin', title: 'Platinum Coin', category: 'arcade', provider: 'Bissas Originals', play_type: 'coinflip', badge: null, color: '#64748b', rtp: 96, is_featured: 0, sort_order: 12, description: 'High-stakes coin flip with platinum payouts.' },
];

const BANNERS_SEED = [
  { title: 'Welcome Bonus 20%', subtitle: 'Up to ৳10,000 on your first deposit', cta_text: 'Deposit Now', link: '/deposit', gradient: 'linear-gradient(120deg,#0f9d58,#0a5c3a 60%,#063d26)', position: 'home_hero', sort_order: 1 },
  { title: 'Live Sports Betting', subtitle: 'Daily odds on cricket, football & more', cta_text: 'Bet Live', link: '/sports', gradient: 'linear-gradient(120deg,#1e3a8a,#3b82f6)', position: 'home_hero', sort_order: 2 },
  { title: 'Refer & Earn 5%', subtitle: 'Earn lifetime commission on every referral deposit', cta_text: 'Invite Friends', link: '/invite', gradient: 'linear-gradient(120deg,#7b2ff7,#f107a3)', position: 'home_hero', sort_order: 3 },
];

const PROMOS_SEED = [
  { title: 'Welcome Deposit Bonus', description: 'Get 20% extra on your first deposit. Max bonus ৳10,000.', bonus_percent: 20, max_bonus: 10000, min_deposit: 100, code: 'WELCOME20', gradient: 'linear-gradient(120deg,#0f9d58,#16b76a)' },
  { title: ' Weekend Reload Bonus', description: 'Get 10% bonus on every deposit above ৳500 with code RELOAD10.', bonus_percent: 10, max_bonus: 3000, min_deposit: 500, code: 'RELOAD10', gradient: 'linear-gradient(120deg,#f59e0b,#ef4444)' },
  { title: 'VIP Referral Boost', description: 'Refer friends and earn 5% lifetime commission on their deposits.', bonus_percent: 5, max_bonus: 0, min_deposit: 0, code: 'REF5', gradient: 'linear-gradient(120deg,#7b2ff7,#3b82f6)' },
];

const SPORTS_SEED = [
  { sport: 'Cricket', league: 'Asia Cup T20', home_team: 'Bangladesh', away_team: 'India', start_time: offsetIso(3), status: 'live', score_home: 156, score_away: 120, minute: '18.4 Over', odds: [1.85, 4.2, 2.05] },
  { sport: 'Cricket', league: 'Asia Cup T20', home_team: 'Pakistan', away_team: 'Sri Lanka', start_time: offsetIso(26), status: 'upcoming', odds: [1.95, 4.5, 1.9] },
  { sport: 'Football', league: 'Premier League', home_team: 'Manchester City', away_team: 'Arsenal', start_time: offsetIso(8), status: 'upcoming', odds: [1.7, 3.8, 4.5] },
  { sport: 'Football', league: 'La Liga', home_team: 'Real Madrid', away_team: 'Barcelona', start_time: offsetIso(30), status: 'upcoming', odds: [2.1, 3.4, 2.9] },
  { sport: 'Football', league: 'Champions League', home_team: 'Bayern Munich', away_team: 'Inter Milan', start_time: offsetIso(1), status: 'live', score_home: 1, score_away: 1, minute: "62'", odds: [1.75, 3.6, 4.2] },
  { sport: 'Tennis', league: 'ATP Finals', home_team: 'Novak Djokovic', away_team: 'Carlos Alcaraz', start_time: offsetIso(18), status: 'upcoming', odds: [2.2, 0, 1.65] },
  { sport: 'Basketball', league: 'NBA', home_team: 'LA Lakers', away_team: 'Boston Celtics', start_time: offsetIso(5), status: 'upcoming', odds: [1.9, 0, 1.9] },
  { sport: 'Football', league: 'Serie A', home_team: 'AC Milan', away_team: 'Juventus', start_time: offsetIso(-2), status: 'finished', score_home: 2, score_away: 1, odds: [2.0, 3.3, 3.0] },
];

function offsetIso(hours) {
  return new Date(Date.now() + hours * 3600 * 1000).toISOString();
}

function seed() {
  // Settings
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    const row = get('SELECT key FROM settings WHERE key = ?', [key]);
    if (!row) run('INSERT INTO settings (key, value) VALUES (?, ?)', [key, String(value)]);
  }
  // VIP levels
  for (const v of VIP_LEVELS) {
    if (!get('SELECT level FROM vip_levels WHERE level = ?', [v.level])) {
      run('INSERT INTO vip_levels (level, name, min_turnover, cashback_percent, weekly_bonus, perks) VALUES (?,?,?,?,?,?)', [v.level, v.name, v.min_turnover, v.cashback_percent, v.weekly_bonus, v.perks]);
    }
  }
  // Admin
  const adminUsername = process.env.ADMIN_USERNAME || 'admin';
  if (!get('SELECT id FROM users WHERE username = ?', [adminUsername])) {
    const pass = process.env.ADMIN_PASSWORD || 'admin123';
    run('INSERT INTO users (username, phone, email, password_hash, role, referral_code, created_at) VALUES (?,?,?,?,?,?,?)', [
      adminUsername, '01700000000', 'admin@bissasbetting.com', bcrypt.hashSync(pass, 10), 'admin', 'ADMIN' + Math.floor(1000 + Math.random() * 9000), new Date().toISOString(),
    ]);
  }
  // Seed catalog when empty
  if (!get('SELECT id FROM games LIMIT 1')) {
    for (const g of GAMES_SEED) {
      run('INSERT INTO games (slug, title, category, provider, play_type, badge, color, rtp, is_featured, sort_order, description, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', [
        g.slug, g.title, g.category, g.provider || 'Bissas Originals', g.play_type, g.badge || null, g.color, g.rtp, g.is_featured || 0, g.sort_order, g.description, new Date().toISOString(),
      ]);
    }
  }
  if (!get('SELECT id FROM banners LIMIT 1')) {
    for (const b of BANNERS_SEED) {
      run('INSERT INTO banners (title, subtitle, cta_text, link, gradient, position, status, sort_order, created_at) VALUES (?,?,?,?,?,?,?,?,?)', [b.title, b.subtitle, b.cta_text, b.link, b.gradient, b.position, 'active', b.sort_order, new Date().toISOString()]);
    }
  }
  if (!get('SELECT id FROM promotions LIMIT 1')) {
    for (const p of PROMOS_SEED) {
      run('INSERT INTO promotions (title, description, bonus_percent, max_bonus, min_deposit, code, gradient, status, created_at) VALUES (?,?,?,?,?,?,?,?,?)', [p.title, p.description, p.bonus_percent, p.max_bonus, p.min_deposit, p.code, p.gradient, 'active', new Date().toISOString()]);
    }
  }
  if (!get('SELECT id FROM sports LIMIT 1')) {
    for (const s of SPORTS_SEED) {
      const sid = run('INSERT INTO sports (sport, league, home_team, away_team, start_time, status, score_home, score_away, minute, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)', [
        s.sport, s.league, s.home_team, s.away_team, s.start_time, s.status, s.score_home || 0, s.score_away || 0, s.minute || null, new Date().toISOString(),
      ]);
      run('INSERT INTO markets (sport_id, name, odds_home, odds_draw, odds_away, status, created_at) VALUES (?,?,?,?,?,?,?)', [sid, 'Match Winner', s.odds[0], s.odds[1], s.odds[2], 'open', new Date().toISOString()]);
    }
  }
  // Demo user for quick testing
  if (!get('SELECT id FROM users WHERE username = ?', ['demo'])) {
    const demoPass = process.env.DEMO_PASSWORD || 'demo1234';
    run('INSERT INTO users (username, phone, email, password_hash, role, balance, referral_code, created_at) VALUES (?,?,?,?,?,?,?,?)', [
      'demo', '01800000000', 'demo@example.com', bcrypt.hashSync(demoPass, 10), 'user', 5000, 'DEMO2026', new Date().toISOString(),
    ]);
  }
}

/* ------------------------------- Helpers ------------------------------- */
function getSettings() {
  const rows = all('SELECT key, value FROM settings');
  const out = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

function setSetting(key, value) {
  const row = get('SELECT key FROM settings WHERE key = ?', [key]);
  if (row) raw.run('UPDATE settings SET key = key WHERE key = ?', [key]), raw.run('UPDATE settings SET value = ? WHERE key = ?', [String(value), key]);
  else raw.run('INSERT INTO settings (key, value) VALUES (?, ?)', [key, String(value)]);
  save();
}

function numSetting(settings, key, fallback) {
  const v = parseFloat(settings[key]);
  return Number.isFinite(v) ? v : fallback;
}

function addTransaction(userId, type, amount, opts = {}) {
  const u = get('SELECT balance FROM users WHERE id = ?', [userId]);
  return run(
    'INSERT INTO transactions (user_id, type, amount, balance_after, status, method, reference, note, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    [userId, type, amount, u ? u.balance : 0, opts.status || 'completed', opts.method || null, opts.reference || null, opts.note || null, new Date().toISOString()]
  );
}

function recalcVip(userId) {
  const u = get('SELECT turnover FROM users WHERE id = ?', [userId]);
  if (!u) return 1;
  const levels = all('SELECT level, min_turnover FROM vip_levels ORDER BY level ASC');
  let lvl = 1;
  for (const l of levels) if (u.turnover >= l.min_turnover) lvl = l.level;
  raw.run('UPDATE users SET vip_level = ? WHERE id = ?', [lvl, userId]);
  save();
  return lvl;
}

function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id, username: u.username, phone: u.phone, email: u.email, role: u.role, status: u.status,
    balance: round2(u.balance), locked_balance: round2(u.locked_balance), turnover: round2(u.turnover),
    vip_level: u.vip_level, referral_code: u.referral_code, created_at: u.created_at, last_login: u.last_login,
  };
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

module.exports = {
  open, save, saveNow, all, get, run, exec, exportBytes,
  getSettings, setSetting, numSetting, addTransaction, recalcVip, publicUser, round2,
  DB_FILE,
};
