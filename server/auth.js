'use strict';
const jwt = require('jsonwebtoken');
const db = require('./db');

const SECRET = process.env.SESSION_SECRET || 'bissas-dev-secret-change-in-production';
const COOKIE = 'bb_token';
const MAX_AGE = 30 * 24 * 3600 * 1000;

function sign(id, role) {
  return jwt.sign({ id: Number(id), role: role || 'user' }, SECRET, { expiresIn: '30d' });
}

function setAuthCookie(res, token) {
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === '1',
    maxAge: MAX_AGE,
    path: '/',
  });
}

function clearAuthCookie(res) {
  res.clearCookie(COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === '1',
    path: '/',
  });
}

function readUser(req) {
  const token = req.cookies ? req.cookies[COOKIE] : null;
  if (!token) return null;
  try {
    const payload = jwt.verify(token, SECRET);
    const user = db.get('SELECT * FROM users WHERE id = ?', [payload.id]);
    return user || null;
  } catch (e) {
    return null;
  }
}

function attachUser(req, res, next) {
  req.user = readUser(req);
  next();
}

function authRequired(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please login to continue.' });
  if (req.user.status !== 'active') return res.status(403).json({ error: 'Your account is blocked. Contact support.' });
  next();
}

function adminRequired(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please login to continue.' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required.' });
  if (req.user.status !== 'active') return res.status(403).json({ error: 'Admin account is blocked.' });
  next();
}

module.exports = { sign, setAuthCookie, clearAuthCookie, attachUser, authRequired, adminRequired };
