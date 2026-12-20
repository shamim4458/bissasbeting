'use strict';
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const db = require('./db');
const { attachUser } = require('./auth');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

// Basic security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

let readyPromise = null;
async function ensureReady() {
  if (!readyPromise) readyPromise = db.open();
  await readyPromise;
}

app.use(async (req, res, next) => {
  try {
    await ensureReady();
    next();
  } catch (e) {
    console.error('DB init error:', e);
    res.status(500).json({ error: 'Database initialization failed' });
  }
});

app.use(attachUser);

app.get('/api/health', (req, res) => res.json({ ok: true, service: 'bissas-betting', time: new Date().toISOString() }));

app.use('/api', require('./routes/public'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/me', require('./routes/user'));
app.use('/api/admin', require('./routes/admin'));

// Unknown API routes -> JSON 404
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Static client (built by Vite into client/dist)
const CLIENT_DIST = path.join(__dirname, '..', 'client', 'dist');
const fs = require('fs');
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST, { maxAge: '1h', index: false }));
  // SPA fallback (express 5: use middleware, no wildcard path)
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
} else {
  app.use((req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.status(200).type('html').send('<h1>Bissas Betting API</h1><p>Client build not found. Run <code>npm run build</code>.</p>');
  });
}

// Error handler
app.use((err, req, res, next) => {
  console.error('Server error:', err.message);
  if (res.headersSent) return next(err);
  res.status(err.status || 500).json({ error: err.expose ? err.message : 'Something went wrong. Please try again.' });
});

const PORT = parseInt(process.env.PORT || '3000', 10);

if (require.main === module) {
  ensureReady()
    .then(() => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`Bissas Betting server listening on http://0.0.0.0:${PORT}`);
      });
    })
    .catch((e) => {
      console.error('Failed to start server:', e);
      process.exit(1);
    });
}

module.exports = app;
