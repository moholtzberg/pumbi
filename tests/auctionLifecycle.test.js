import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const state = globalThis.__lifecycleTests = { settings: null, role: 'PLATFORM_ADMIN' };
const db = state.db = {
  user: { findFirst: async () => ({ id: 'actor', role: state.role }) },
  platformSettings: {
    findUnique: async () => state.settings,
    upsert: async ({ create }) => { state.settings = create; return create; }
  },
  auctionSeries: { findMany: async () => [] },
  auction: { updateMany: async ({ where, data }) => {
    const rows = state.rows.filter(row =>
      (typeof where.status === 'string' ? row.status === where.status : where.status.in.includes(row.status)) &&
      (!where.startDate || row.startDate <= where.startDate.lte) &&
      (!where.endDate.lte || row.endDate <= where.endDate.lte) &&
      (!where.endDate.gt || row.endDate > where.endDate.gt) &&
      (where.auctioneerStartedAt !== null || row.auctioneerStartedAt === null));
    rows.forEach(row => Object.assign(row, data)); return { count: rows.length };
  } }
};
const server = await createServer({ configFile: false, appType: 'custom', server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true }, plugins: [{ name: 'lifecycle-fixtures', resolveId(id) {
  if (id === '$lib/prisma.js') return '\0lifecycle-db';
  if (id.startsWith('$lib/')) return fileURLToPath(new URL('../src/lib/' + id.slice(5), import.meta.url));
}, load(id) { if (id === '\0lifecycle-db') return 'export default globalThis.__lifecycleTests.db;'; } }] });
const automation = await server.ssrLoadModule('/src/lib/server/auctionAutomation.js');
const settings = await server.ssrLoadModule('/src/lib/server/platformAuctionSettings.js');
const route = await server.ssrLoadModule('/src/routes/api/admin/auction-automation/+server.js');
after(async () => { await server.close(); delete globalThis.__lifecycleTests; });
const now = new Date('2026-11-30T17:00:00Z');
const auction = (id, offsetMinutes, endOffset = 60, status = 'UPCOMING', started = null) => ({ id, status, startDate: new Date(+now + offsetMinutes * 60000), endDate: new Date(+now + endOffset * 60000), auctioneerStartedAt: started });
const event = (value, loggedIn = true) => ({ locals: { auth: async () => loggedIn ? { user: { id: 'actor' } } : null }, request: new Request('https://pumbi.test/api/admin/auction-automation', { method: 'PUT', body: JSON.stringify({ autoLiveLeadMinutes: value }) }) });

test('default opens at exactly fifteen minutes, cancels expired never-started auctions, preserves started floors and is idempotent', async () => {
  state.settings = null;
  state.rows = [auction('boundary', 15), auction('later', 15.001), auction('expired', -60, 0), auction('unstarted-live', -60, -1, 'LIVE'), auction('started', -60, -1, 'LIVE', now), auction('ended', -60, -1, 'ENDED')];
  const result = await automation.processAuctionAutomation({ client: db, now });
  assert.deepEqual(result.transitions, { live: 1, cancelled: 2, ended: 0, relisted: 0 });
  assert.deepEqual(state.rows.map(row => row.status), ['LIVE', 'UPCOMING', 'CANCELLED', 'CANCELLED', 'LIVE', 'ENDED']);
  assert.deepEqual((await automation.processAuctionAutomation({ client: db, now })).transitions, { live: 0, cancelled: 0, ended: 0, relisted: 0 });
});
test('only platform admins can save a bounded lead time; scheduler uses saved values including zero', async () => {
  await assert.rejects(route.PUT(event(30, false)), err => err.status === 401);
  state.role = 'BUYER'; await assert.rejects(route.PUT(event(30)), err => err.status === 403); state.role = 'PLATFORM_ADMIN';
  for (const value of [-1, 1441, 1.5, '', null, true, {}]) await assert.rejects(route.PUT(event(value)), err => err.status === 400);
  assert.equal((await route.PUT(event(30))).status, 200);
  state.rows = [auction('early', 30), auction('later', 31)];
  assert.equal((await automation.processAuctionAutomation({ client: db, now })).transitions.live, 1);
  await route.PUT(event(0)); state.rows = [auction('now', 0), auction('future', 1)];
  assert.equal((await automation.processAuctionAutomation({ client: db, now })).transitions.live, 1);
  assert.equal((await route.GET(event())).headers.get('cache-control'), 'private, no-store');
  assert.equal(settings.validAutoLiveLead('1440'), 1440);
});
