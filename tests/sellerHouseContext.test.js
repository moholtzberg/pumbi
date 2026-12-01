import test, { beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
const state = globalThis.__sellerHouseSwitch = {};
const membership = (auctionHouseId, role = 'OWNER', status = 'ACTIVE') => ({ auctionHouseId, role, status });
const client = {
  user: { findUnique: async ({ where }) => where.id === 'outsider' ? { id: 'outsider', role: 'SELLER', auctionHouseId: 'foreign', auctionHouseMemberships: [] } : state.user },
  auctionHouseMembership: { findUnique: async ({ where }) => state.user.auctionHouseMemberships.find(item => item.auctionHouseId === where.userId_auctionHouseId.auctionHouseId) || null },
  auctionHouse: {
    findMany: async args => { state.choicesQuery = args; return state.houses.filter(house => !args.where.id || args.where.id.in.includes(house.id)).map(({ id, name, slug, isActive, onboardingStatus }) => ({ id, name, slug, isActive, onboardingStatus })); },
    findUnique: async ({ where }) => state.houses.find(house => house.id === where.id) || null
  },
  auction: { findUnique: async () => ({ auctionHouseId: state.routeHouse }) },
  invoice: { findUnique: async () => ({ auctionHouseId: state.routeHouse }), findMany: async args => { state.invoiceQuery = args; return []; } }
};
state.client = client;
const server = await createServer({ configFile: false, appType: 'custom', server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true }, plugins: [{ name: 'house-switch-fixtures', resolveId(id) {
  if (id === '$lib/prisma.js') return '\0switch-db';
  if (id === '$lib/db.js') return '\0switch-auctions';
  if (id === '$lib/utils/s3Presigned.js') return '\0switch-images';
  if (id === '$lib/zod.js') return fileURLToPath(new URL('../src/lib/zod.ts', import.meta.url));
  if (id.startsWith('$lib/')) return fileURLToPath(new URL('../src/lib/' + id.slice(5), import.meta.url));
}, load(id) {
  if (id === '\0switch-db') return 'export default globalThis.__sellerHouseSwitch.client;';
  if (id === '\0switch-images') return 'export const convertToPresignedUrl=async value=>value;';
  if (id === '\0switch-auctions') return 'export const db={auctions:{create:async data=>{globalThis.__sellerHouseSwitch.created=data;return data;}}};';
} }] });
const service = await server.ssrLoadModule('/src/lib/server/sellerHouseContext.js');
const route = await server.ssrLoadModule('/src/routes/api/seller/active-house/+server.js');
const layout = await server.ssrLoadModule('/src/routes/seller/+layout.server.js');
const sold = await server.ssrLoadModule('/src/routes/seller/sold/+page.server.js');
const auctionApi = await server.ssrLoadModule('/src/routes/api/auctions/+server.js');
after(async () => { await server.close(); delete globalThis.__sellerHouseSwitch; });
beforeEach(() => {
  state.user = { id: 'owner', email: 'owner@example.invalid', role: 'SELLER', auctionHouseId: 'a', auctionHouseMemberships: [membership('a'), membership('b')] };
  state.houses = ['a', 'b', 'foreign'].map(id => ({ id, name: `House ${id}`, slug: `house-${id}`, onboardingStatus: 'APPROVED', isActive: true, country: 'US', settings: '{"privateKey":"SECRET"}' }));
  state.jar = new Map(); state.cookieOptions = null; state.created = null; state.routeHouse = 'b';
});
const session = () => ({ user: { email: state.user?.email } });
function event(body = { auctionHouseId: 'b' }, path = '/seller') {
  return { locals: { auth: async () => session() }, params: {}, url: new URL('https://pumbi.test' + path),
    cookies: { get: key => state.jar.get(key), set: (key, value, options) => { state.jar.set(key, value); state.cookieOptions = options; }, delete: key => state.jar.delete(key) },
    request: new Request('https://pumbi.test/api/seller/active-house', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }) };
}
test('switch is persisted per user with a protected cookie without changing the account primary house', async () => {
  assert.equal((await route.POST(event())).status, 200);
  const data = await layout.load(event());
  assert.equal(data.auctionHouse.id, 'b'); assert.equal(data.session.user.auctionHouseId, 'b'); assert.equal(state.user.auctionHouseId, 'a');
  assert.deepEqual(data.auctionHouses.map(house => house.id), ['a', 'b']); assert.ok(!JSON.stringify(data).includes('SECRET'));
  assert.equal(state.cookieOptions.httpOnly, true); assert.equal(state.cookieOptions.secure, true); assert.equal(state.cookieOptions.sameSite, 'lax');
  assert.equal((await layout.load(event({}, '/seller/settings'))).auctionHouse.id, 'b');
  state.user.id = 'other-login'; assert.equal((await layout.load(event())).auctionHouse.id, 'a');
});
test('foreign, suspended and missing memberships cannot be selected, and stale choices fall back safely', async () => {
  await assert.rejects(route.POST(event({ auctionHouseId: 'foreign' })), err => err.status === 403);
  await route.POST(event()); state.user.auctionHouseMemberships[1].status = 'SUSPENDED';
  assert.equal((await layout.load(event())).auctionHouse.id, 'a');
  await assert.rejects(route.POST(event()), err => err.status === 403);
  state.user.auctionHouseMemberships[0].status = 'SUSPENDED';
  assert.deepEqual((await service.sellerHouseChoices(session())).houses, []);
  await assert.rejects(layout.load(event()), err => err.status === 302 && err.location === '/dashboard');
});
test('platform admins may select any house; legacy staff fallback never overrides a suspended membership', async () => {
  state.user.role = 'PLATFORM_ADMIN'; assert.equal((await route.POST(event({ auctionHouseId: 'foreign' }))).status, 200); assert.equal((await layout.load(event())).auctionHouse.id, 'foreign');
  state.user.role = 'SELLER'; state.user.auctionHouseMemberships = [];
  assert.deepEqual((await service.sellerHouseChoices(session())).houses.map(house => house.id), ['a']);
});
test('deep links use the resource owning house and reject unrelated houses', async () => {
  const request = event({}, '/seller/auctions/sale/lots'); request.params.id = 'sale';
  assert.equal((await layout.load(request)).auctionHouse.id, 'b');
  state.routeHouse = 'foreign'; await assert.rejects(layout.load(request), err => err.status === 403);
  const bidder = event({}, '/seller/bidders/person?houseId=b'); assert.equal((await layout.load(bidder)).auctionHouse.id, 'b');
});
test('unapproved house selection leads to its own onboarding and sold lots use the parent selection', async () => {
  await route.POST(event()); state.houses[1].onboardingStatus = 'DRAFT';
  await assert.rejects(layout.load(event()), err => err.status === 302 && err.location === '/seller/onboarding');
  assert.equal((await layout.load(event({}, '/seller/onboarding'))).auctionHouse.id, 'b');
  state.houses[1].onboardingStatus = 'APPROVED';
  const request = event({}, '/seller/sold'); request.parent = async () => ({ auctionHouse: { id: 'b' } });
  await sold.load(request); assert.equal(state.invoiceQuery.where.auctionHouseId, 'b');
});
test('a secondary-house owner can create its auction while an unrelated seller remains rejected', async () => {
  const body = { title: 'Second house sale', auctionHouseId: 'b', sellerId: 'owner', startDate: '2026-12-10T17:00:00Z', endDate: '2026-12-10T19:00:00Z', type: 'PRIVATE', status: 'UPCOMING' };
  assert.equal((await auctionApi.POST(event(body))).status, 201); assert.equal(state.created.auctionHouseId, 'b');
  assert.equal((await auctionApi.POST(event({ ...body, sellerId: 'outsider' }))).status, 400);
});
test('switch requires sign-in and a valid body', async () => {
  const request = event(); request.locals.auth = async () => null;
  await assert.rejects(route.POST(request), err => err.status === 401);
  await assert.rejects(route.POST(event({})), err => err.status === 400);
});
