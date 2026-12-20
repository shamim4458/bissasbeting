'use strict';
/* End-to-end API regression test (in-process server, temp database). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bissas-test-'));
process.env.DATA_DIR = tmpDir;
process.env.ADMIN_USERNAME = 'admin';
process.env.ADMIN_PASSWORD = 'test-admin-pass';
process.env.DEMO_PASSWORD = 'demo1234';
process.env.SESSION_SECRET = 'test-secret';

const app = require('../index');

let base;
let server;
const cookies = { user: '', admin: '', demo: '' };

async function req(method, url, body, who) {
  const headers = { 'Content-Type': 'application/json' };
  if (who && cookies[who]) headers.Cookie = cookies[who];
  const res = await fetch(base + url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const sc = res.headers.get('set-cookie');
  if (sc && who) cookies[who] = sc.split(';')[0];
  let json = null;
  try { json = await res.json(); } catch (e) { /* ignore */ }
  return { status: res.status, json };
}

async function run() {
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  base = 'http://127.0.0.1:' + server.address().port;
  const results = [];
  const step = async (name, fn) => { await fn(); results.push('ok - ' + name); };

  await step('health + seeded site data', async () => {
    const h = await req('GET', '/api/health');
    assert.equal(h.status, 200);
    assert.equal(h.json.ok, true);
    const site = await req('GET', '/api/site');
    assert.equal(site.status, 200);
    assert.equal(site.json.settings.site_name, 'BISSAS BETTING');
    assert.ok(site.json.vip_levels.length >= 5);
    assert.ok(site.json.banners.length >= 3);
    assert.ok(site.json.promotions.length >= 2);
    const games = await req('GET', '/api/games');
    assert.ok(games.json.games.length >= 10);
    const sports = await req('GET', '/api/sports');
    assert.ok(sports.json.sports.length >= 5);
    assert.ok(sports.json.sports[0].markets.length >= 1);
  });

  await step('register with referral, login, profile', async () => {
    const reg = await req('POST', '/api/auth/register', { username: 'player1', phone: '01911111111', email: 'p1@example.com', password: 'secret123', referral: 'DEMO2026' }, 'user');
    assert.equal(reg.status, 201, JSON.stringify(reg.json));
    assert.equal(reg.json.user.username, 'player1');
    assert.equal(reg.json.user.balance, 0);
    const me = await req('GET', '/api/auth/me', null, 'user');
    assert.equal(me.json.user.id, reg.json.user.id);
    assert.equal(me.json.referral_count, 0);
    const dup = await req('POST', '/api/auth/register', { username: 'player1', password: 'secret123' });
    assert.equal(dup.status, 409);
    const prof = await req('PUT', '/api/auth/profile', { email: 'p1new@example.com', phone: '01911111112' }, 'user');
    assert.equal(prof.json.user.email, 'p1new@example.com');
    const badLogin = await req('POST', '/api/auth/login', { identifier: 'player1', password: 'wrong' });
    assert.equal(badLogin.status, 401);
    const login = await req('POST', '/api/auth/login', { identifier: 'player1', password: 'secret123' }, 'user');
    assert.equal(login.status, 200);
    const pw = await req('PUT', '/api/auth/password', { current_password: 'secret123', new_password: 'secret456' }, 'user');
    assert.equal(pw.status, 200);
    const login2 = await req('POST', '/api/auth/login', { identifier: '01911111112', password: 'secret456' }, 'user');
    assert.equal(login2.status, 200);
  });

  await step('unauthenticated access blocked', async () => {
    const r = await req('GET', '/api/me/wallet');
    assert.equal(r.status, 401);
    const r2 = await req('GET', '/api/admin/stats');
    assert.equal(r2.status, 401);
    const r3 = await req('GET', '/api/admin/stats', null, 'user');
    assert.equal(r3.status, 403);
  });

  await step('bank account + deposit request + admin approval + bonus + referral commission', async () => {
    const acc = await req('POST', '/api/me/bank-accounts', { account_type: 'bkash', account_name: 'Player One', account_number: '01911111112' }, 'user');
    assert.equal(acc.status, 201);
    assert.equal(acc.json.account.is_default, 1);
    const dep = await req('POST', '/api/me/deposits', { amount: 1000, method: 'bkash', sender_number: '01911111112', txn_id: 'TXN-1001' }, 'user');
    assert.equal(dep.status, 201, JSON.stringify(dep.json));
    assert.equal(dep.json.deposit.bonus, 200); // 20% welcome bonus
    const dupTxn = await req('POST', '/api/me/deposits', { amount: 100, method: 'bkash', sender_number: '01911111112', txn_id: 'TXN-1001' }, 'user');
    assert.equal(dupTxn.status, 409);

    const adminLogin = await req('POST', '/api/auth/login', { identifier: 'admin', password: 'test-admin-pass' }, 'admin');
    assert.equal(adminLogin.status, 200);
    const stats = await req('GET', '/api/admin/stats', null, 'admin');
    assert.equal(stats.json.pending_deposits, 1);
    const list = await req('GET', '/api/admin/deposits', null, 'admin');
    const depositId = list.json.deposits[0].id;
    const appr = await req('POST', `/api/admin/deposits/${depositId}/approve`, { note: 'verified' }, 'admin');
    assert.equal(appr.status, 200);
    assert.equal(appr.json.deposit.status, 'approved');
    const wallet = await req('GET', '/api/me/wallet', null, 'user');
    assert.equal(wallet.json.balance, 1200);
    const tx = await req('GET', '/api/me/transactions', null, 'user');
    assert.ok(tx.json.transactions.some((t) => t.type === 'deposit' && t.status === 'completed' && t.amount === 1000));
    assert.ok(tx.json.transactions.some((t) => t.type === 'bonus' && t.amount === 200));

    // demo (referrer) received 5% = 50
    await req('POST', '/api/auth/login', { identifier: 'demo', password: 'demo1234' }, 'demo');
    const demoInvite = await req('GET', '/api/me/invite', null, 'demo');
    assert.equal(demoInvite.json.referrals.length, 1);
    assert.equal(demoInvite.json.total_earned, 50);
    const demoWallet = await req('GET', '/api/me/wallet', null, 'demo');
    assert.equal(demoWallet.json.balance, 5050);
  });

  await step('games play deducts stake, records bet, updates turnover/VIP', async () => {
    const before = (await req('GET', '/api/me/wallet', null, 'user')).json;
    const play = await req('POST', '/api/me/games/dice-royale/play', { stake: 100, choice: 'under', target: 50 }, 'user');
    assert.equal(play.status, 200, JSON.stringify(play.json));
    assert.ok(['win', 'lose'].includes(play.json.result));
    assert.ok(play.json.detail.roll >= 1 && play.json.detail.roll <= 100);
    const expected = Math.round((before.balance - 100 + play.json.payout) * 100) / 100;
    assert.equal(play.json.balance, expected);
    const coin = await req('POST', '/api/me/games/coin-flip/play', { stake: 50, choice: 'heads' }, 'user');
    assert.equal(coin.status, 200);
    const wheel = await req('POST', '/api/me/games/lucky-wheel/play', { stake: 50 }, 'user');
    assert.equal(wheel.status, 200);
    const after = (await req('GET', '/api/me/wallet', null, 'user')).json;
    assert.equal(after.turnover, before.turnover + 200);
    const bets = await req('GET', '/api/me/game-bets', null, 'user');
    assert.equal(bets.json.bets.length, 3);
    const tooSmall = await req('POST', '/api/me/games/dice-royale/play', { stake: 1, choice: 'under', target: 50 }, 'user');
    assert.equal(tooSmall.status, 400);
  });

  await step('sports bet placement + admin settlement payout', async () => {
    const sports = await req('GET', '/api/sports?status=upcoming');
    const ev = sports.json.sports[0];
    const market = ev.markets[0];
    const before = (await req('GET', '/api/me/wallet', null, 'user')).json.balance;
    const bet = await req('POST', '/api/me/sports/bets', { market_id: market.id, selection: 'home', stake: 100 }, 'user');
    assert.equal(bet.status, 201, JSON.stringify(bet.json));
    assert.equal(bet.json.balance, Math.round((before - 100) * 100) / 100);
    // Suspended market cannot accept bets
    await req('PUT', `/api/admin/markets/${market.id}`, { status: 'suspended' }, 'admin');
    const blocked = await req('POST', '/api/me/sports/bets', { market_id: market.id, selection: 'home', stake: 100 }, 'user');
    assert.equal(blocked.status, 400);
    const settle = await req('POST', `/api/admin/markets/${market.id}/settle`, { result: 'home' }, 'admin');
    assert.equal(settle.status, 200);
    assert.equal(settle.json.winners, 1);
    const payout = Math.round(100 * market.odds_home * 100) / 100;
    const after = (await req('GET', '/api/me/wallet', null, 'user')).json.balance;
    assert.equal(after, Math.round((before - 100 + payout) * 100) / 100);
    const myBets = await req('GET', '/api/me/sports-bets', null, 'user');
    assert.equal(myBets.json.bets[0].status, 'won');
  });

  await step('withdrawal request locks funds; reject refunds; approve completes', async () => {
    const w0 = (await req('GET', '/api/me/wallet', null, 'user')).json.balance;
    const accList = await req('GET', '/api/me/bank-accounts', null, 'user');
    const accId = accList.json.accounts[0].id;
    const wd = await req('POST', '/api/me/withdrawals', { amount: 500, bank_account_id: accId }, 'user');
    assert.equal(wd.status, 201, JSON.stringify(wd.json));
    const locked = (await req('GET', '/api/me/wallet', null, 'user')).json;
    assert.equal(locked.balance, Math.round((w0 - 500) * 100) / 100);
    assert.equal(locked.locked_balance, 500);
    const over = await req('POST', '/api/me/withdrawals', { amount: 999999, bank_account_id: accId }, 'user');
    assert.equal(over.status, 400);
    // reject first -> refund
    const wlist = await req('GET', '/api/admin/withdrawals', null, 'admin');
    const wid = wlist.json.withdrawals[0].id;
    assert.ok(wlist.json.withdrawals[0].account_snapshot.account_number);
    const rej = await req('POST', `/api/admin/withdrawals/${wid}/reject`, { note: 'wrong account' }, 'admin');
    assert.equal(rej.status, 200);
    const refunded = (await req('GET', '/api/me/wallet', null, 'user')).json;
    assert.equal(refunded.balance, w0);
    assert.equal(refunded.locked_balance, 0);
    // new request -> approve
    const wd2 = await req('POST', '/api/me/withdrawals', { amount: 500, bank_account_id: accId }, 'user');
    assert.equal(wd2.status, 201);
    const appr2 = await req('POST', `/api/admin/withdrawals/${wd2.json.withdrawal.id}/approve`, {}, 'admin');
    assert.equal(appr2.status, 200);
    const done = (await req('GET', '/api/me/wallet', null, 'user')).json;
    assert.equal(done.balance, Math.round((w0 - 500) * 100) / 100);
    assert.equal(done.locked_balance, 0);
    const tx = await req('GET', '/api/me/transactions?limit=20', null, 'user');
    assert.ok(tx.json.transactions.some((t) => t.type === 'refund' && t.amount === 500));
  });

  await step('admin crystal management: banner/promotion/game/settings reflect in public + user panel', async () => {
    const ban = await req('POST', '/api/admin/banners', { title: 'Eid Mega Offer', subtitle: '50% bonus', cta_text: 'Claim', link: '/promotion', gradient: 'linear-gradient(120deg,#f59e0b,#ef4444)' }, 'admin');
    assert.equal(ban.status, 201);
    const prom = await req('POST', '/api/admin/promotions', { title: 'Eid Bonus', description: '30% extra', bonus_percent: 30, max_bonus: 2000, min_deposit: 200, code: 'EID30' }, 'admin');
    assert.equal(prom.status, 201);
    const game = await req('POST', '/api/admin/games', { title: 'Admin Test Dice', play_type: 'dice', badge: 'VIP', min_bet: 20 }, 'admin');
    assert.equal(game.status, 201);
    assert.equal(game.json.game.slug, 'admin-test-dice');
    const site = await req('GET', '/api/site');
    assert.ok(site.json.banners.some((b) => b.title === 'Eid Mega Offer'));
    assert.ok(site.json.promotions.some((p) => p.code === 'EID30'));
    const games = await req('GET', '/api/games');
    assert.ok(games.json.games.some((g) => g.title === 'Admin Test Dice'));

    const setRes = await req('PUT', '/api/admin/settings', { site_name: 'Bissas Test', min_deposit: '150' }, 'admin');
    assert.equal(setRes.json.settings.site_name, 'Bissas Test');
    const site2 = await req('GET', '/api/site');
    assert.equal(site2.json.settings.site_name, 'Bissas Test');
    assert.equal(site2.json.settings.min_deposit, '150');

    // Promotion applied on new deposit request
    const dep2 = await req('POST', '/api/me/deposits', { amount: 300, method: 'nagad', sender_number: '01911111112', txn_id: 'TXN-2002', promotion_id: prom.json.promotion.id }, 'user');
    assert.equal(dep2.status, 201, JSON.stringify(dep2.json));
    assert.equal(dep2.json.deposit.bonus, 90);
    // deactivate banner -> disappears from public
    await req('PUT', `/api/admin/banners/${ban.json.banner.id}`, { status: 'inactive' }, 'admin');
    const site3 = await req('GET', '/api/site');
    assert.ok(!site3.json.banners.some((b) => b.title === 'Eid Mega Offer'));
  });

  await step('admin user management (adjust, block, vip) + VIP claim', async () => {
    const users = await req('GET', '/api/admin/users?search=player1', null, 'admin');
    assert.equal(users.json.users.length, 1);
    const uid = users.json.users[0].id;
    const adj = await req('POST', `/api/admin/users/${uid}/adjust`, { amount: 250, note: 'goodwill' }, 'admin');
    assert.equal(adj.status, 200);
    const adjNegativeBlocked = await req('POST', `/api/admin/users/${uid}/adjust`, { amount: -999999 }, 'admin');
    assert.equal(adjNegativeBlocked.status, 400);
    const vipClaim = await req('POST', '/api/me/vip/claim', null, 'user');
    assert.equal(vipClaim.status, 200, JSON.stringify(vipClaim.json));
    assert.equal(vipClaim.json.amount, 50);
    const again = await req('POST', '/api/me/vip/claim', null, 'user');
    assert.equal(again.status, 400);
    const blocked = await req('PUT', `/api/admin/users/${uid}`, { status: 'blocked' }, 'admin');
    assert.equal(blocked.json.user.status, 'blocked');
    const blockedMe = await req('GET', '/api/me/wallet', null, 'user');
    assert.equal(blockedMe.status, 403);
    await req('PUT', `/api/admin/users/${uid}`, { status: 'active' }, 'admin');
    const activeMe = await req('GET', '/api/me/wallet', null, 'user');
    assert.equal(activeMe.status, 200);
  });

  await step('live feed exposes winners after game wins', async () => {
    const live = await req('GET', '/api/live');
    assert.equal(live.status, 200);
    assert.ok(Array.isArray(live.json.winners));
    assert.ok(live.json.liveSports.length >= 1);
  });

  await step('data persists to sqlite file and reloads', async () => {
    const db = require('../db');
    db.saveNow();
    assert.ok(fs.existsSync(db.DB_FILE));
    const bytes = fs.readFileSync(db.DB_FILE);
    assert.ok(bytes.length > 4096);
    // Re-open a second database instance from the same file and verify rows exist
    const initSqlJs = require('sql.js');
    const SQL = await initSqlJs({ locateFile: (f) => path.join(__dirname, '..', '..', 'node_modules', 'sql.js', 'dist', f) });
    const db2 = new SQL.Database(new Uint8Array(bytes));
    const r = db2.exec("SELECT COUNT(*) AS c FROM users");
    assert.ok(r[0].values[0][0] >= 3);
    db2.close();
  });

  console.log(results.join('\n'));
  console.log(`\n${results.length} checks passed`);
}

run()
  .catch((e) => {
    console.error('TEST FAILED:', e && e.stack ? e.stack : e);
    process.exitCode = 1;
  })
  .finally(() => {
    try { if (server) server.close(); } catch (e) { /* ignore */ }
    setTimeout(() => process.exit(process.exitCode || 0), 100);
  });
