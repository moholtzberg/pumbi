import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
const state = globalThis.__directoryTest = { total: 0, queries: [] };
state.db = {
  auction: {
    count: async ({ where }) => { state.where = where; return state.total; },
    findMany: async args => { state.queries.push(args); if (args.skip === undefined) return []; return [{ id: 'auction', imageUrl: 'broken', _count: { lots: 2 }, auctionHouse: { name: 'House', slug: 'house' } }]; }
  },
  lot: { findMany: async () => [] },
  auctionHouse: { findMany: async args => { state.houseQuery = args; return [{ id: 'house', name: 'House', slug: 'house' }]; } },
  $transaction: async promises => Promise.all(promises)
};
const server = await createServer({ configFile: false, appType: 'custom', server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true }, plugins: [{ name: 'directory-fixtures', resolveId(id) {
  if (id === '$lib/prisma.js') return '\0directory-db';
  if (id === '$lib/utils/s3Presigned.js') return '\0directory-images';
  if (id.startsWith('$lib/')) return fileURLToPath(new URL('../src/lib/' + id.slice(5), import.meta.url));
}, load(id) {
  if (id === '\0directory-db') return 'export default globalThis.__directoryTest.db;';
  if (id === '\0directory-images') return 'export const convertToPresignedUrl=async value=>{if(value==="broken")throw new Error("missing");return value;};';
} }] });
const service = await server.ssrLoadModule('/src/lib/server/auctionDirectory.js');
const home = await server.ssrLoadModule('/src/routes/+page.server.js');
const listing = await server.ssrLoadModule('/src/routes/auctions/+page.server.js');
after(async () => { await server.close(); delete globalThis.__directoryTest; });
const url = query => new URL('https://pumbi.test/auctions?' + query);
test('homepage ignores requested past statuses and only loads live/upcoming with house homepage links', async () => {
  state.total = 100; state.queries = [];
  const result = await home.load({ url: url('status=past&page=9') });
  assert.deepEqual(state.where.status.in, ['LIVE', 'UPCOMING']); assert.equal(state.queries[0].take, 6); assert.equal(state.queries[0].skip, 0);
  assert.deepEqual(state.houseQuery.where, { isActive: true, onboardingStatus: 'APPROVED' });
  assert.equal(result.auctionHouses[0].slug, 'house'); assert.equal(result.currentAuctions[0].imageUrl, null);
  assert.deepEqual(state.queries[1].where.status.in, ['UPCOMING', 'LIVE']);
});
test('directory defaults to all published statuses, supports past/search/pagination, and selects house slugs', async () => {
  state.total = 50; state.queries = [];
  const all = await listing.load({ url: url('') });
  assert.equal(all.status, 'all'); assert.deepEqual(state.where.status.in, ['LIVE', 'UPCOMING', 'ENDED', 'CANCELLED']);
  assert.deepEqual(state.where.auctionHouse, { isActive: true, onboardingStatus: 'APPROVED' });
  const past = await service.loadAuctionDirectory(url('status=past&q=Silver&page=999'));
  assert.deepEqual(state.where.status.in, ['ENDED', 'CANCELLED']); assert.equal(state.where.OR[2].auctionHouse.name.contains, 'Silver');
  assert.equal(past.page, 3); assert.equal(state.queries.at(-1).skip, 48); assert.equal(state.queries.at(-1).orderBy[0].startDate, 'desc');
  assert.equal(state.queries.at(-1).select.auctionHouse.select.slug, true);
  for (const status of ['live', 'upcoming']) { await service.loadAuctionDirectory(url('status=' + status)); assert.deepEqual(state.where.status.in, [status.toUpperCase()]); }
  assert.equal((await service.loadAuctionDirectory(url('status=DRAFT&page=-1'))).status, 'all');
});
