'use strict';
const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../db');
const { sign, setAuthCookie, clearAuthCookie, authRequired } = require('../auth');
const router = express.Router();

function validateUsername(u) {
  return typeof u === 'string' && /^[a-zA-Z0-9_]{3,20}$/.test(u);
}
function validatePhone(p) {
  return typeof p === 'string' && /^[0-9+\- ]{6,20}$/.test(p);
}

router.post('/register', (req, res) => {
  const { username, phone, email, password, referral } = req.body || {};
  if (!validateUsername(username)) return res.status(400).json({ error: 'Username must be 3-20 characters (letters, numbers, underscore).' });
  if (typeof password !== 'string' || password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  if (phone && !validatePhone(phone)) return res.status(400).json({ error: 'Please enter a valid phone number.' });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });

  if (db.get('SELECT id FROM users WHERE username = ? COLLATE NOCASE', [username])) {
    return res.status(409).json({ error: 'This username is already taken.' });
  }
  if (phone && db.get('SELECT id FROM users WHERE phone = ?', [phone])) {
    return res.status(409).json({ error: 'This phone number is already registered.' });
  }

  let referredBy = null;
  if (referral) {
    const ref = db.get('SELECT id FROM users WHERE referral_code = ? COLLATE NOCASE', [String(referral).trim()]);
    if (ref) referredBy = ref.id;
  }

  const settings = db.getSettings();
  const signupBonus = db.numSetting(settings, 'signup_bonus', 0);
  const code = (username.toUpperCase().slice(0, 6) + crypto.randomInt(1000, 9999));
  const now = new Date().toISOString();
  const id = db.run(
    'INSERT INTO users (username, phone, email, password_hash, role, balance, referral_code, referred_by, created_at, last_login) VALUES (?,?,?,?,?,?,?,?,?,?)',
    [username, phone || null, email || null, bcrypt.hashSync(password, 10), 'user', signupBonus, code, referredBy, now, now]
  );
  if (signupBonus > 0) {
    db.addTransaction(id, 'bonus', signupBonus, { note: 'Signup bonus', reference: 'SIGNUP' });
  }
  const user = db.get('SELECT * FROM users WHERE id = ?', [id]);
  setAuthCookie(res, sign(user.id));
  res.status(201).json({ user: db.publicUser(user) });
});

router.post('/login', (req, res) => {
  const { identifier, password } = req.body || {};
  if (!identifier || !password) return res.status(400).json({ error: 'Please enter username/phone and password.' });
  const key = String(identifier).trim();
  const user = db.get('SELECT * FROM users WHERE username = ? COLLATE NOCASE OR phone = ?', [key, key]);
  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }
  if (user.status !== 'active') return res.status(403).json({ error: 'Your account is blocked. Contact support.' });
  db.run('UPDATE users SET last_login = ? WHERE id = ?', [new Date().toISOString(), user.id]);
  setAuthCookie(res, sign(user.id));
  res.json({ user: db.publicUser({ ...user, last_login: new Date().toISOString() }) });
});

router.post('/logout', (req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  if (!req.user) return res.json({ user: null });
  const levels = db.all('SELECT * FROM vip_levels ORDER BY level ASC');
  const current = levels.find((l) => l.level === req.user.vip_level) || levels[0];
  const next = levels.find((l) => l.level === req.user.vip_level + 1) || null;
  const refCount = db.get('SELECT COUNT(*) AS c FROM users WHERE referred_by = ?', [req.user.id])?.c || 0;
  res.json({
    user: db.publicUser(req.user),
    vip: { current, next, levels },
    referral_count: refCount,
  });
});

router.put('/profile', authRequired, (req, res) => {
  const { email, phone } = req.body || {};
  if (phone && !validatePhone(phone)) return res.status(400).json({ error: 'Please enter a valid phone number.' });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
  if (phone && db.get('SELECT id FROM users WHERE phone = ? AND id != ?', [phone, req.user.id])) {
    return res.status(409).json({ error: 'This phone number is already used by another account.' });
  }
  db.run('UPDATE users SET email = ?, phone = ? WHERE id = ?', [email ?? req.user.email, phone ?? req.user.phone, req.user.id]);
  const user = db.get('SELECT * FROM users WHERE id = ?', [req.user.id]);
  res.json({ user: db.publicUser(user) });
});

router.put('/password', authRequired, (req, res) => {
  const { current_password, new_password } = req.body || {};
  if (typeof new_password !== 'string' || new_password.length < 6) return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  if (!bcrypt.compareSync(String(current_password || ''), req.user.password_hash)) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }
  db.run('UPDATE users SET password_hash = ? WHERE id = ?', [bcrypt.hashSync(new_password, 10), req.user.id]);
  res.json({ ok: true, message: 'Password updated successfully.' });
});

module.exports = router;
