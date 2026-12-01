import test, { beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
const state = globalThis.__houseBrandingTest = {};
const client = {
  $queryRaw: async () => [],
  auctionHouse: {
    findUnique: async () => state.house,
    findFirst: async ({ where }) => { state.duplicateQuery = where; return where.slug.equals === 'taken-house' ? { id: 'other' } : null; },
    update: async ({ data, select }) => { if (state.failWrite) throw Object.assign(new Error('Duplicate'), { code: 'P2002' }); state.writes++; Object.assign(state.house, data); return Object.fromEntries(Object.keys(select).map(key => [key, state.house[key]])); }
  },
  $transaction: async callback => { const previous = structuredClone(state.house); try { return await callback(client); } catch (err) { state.house = previous; throw err; } }
};
state.client = client;
const server = await createServer({ configFile: false, appType: 'custom', server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true }, plugins: [{ name: 'branding-fixtures', resolveId(id) {
  if (['$lib/prisma.js', '$lib/server/authorization.js', '$lib/services/cloudStorage.js', '$lib/utils/s3Presigned.js'].includes(id)) return '\0brand-' + id;
  if (id.startsWith('$lib/')) return fileURLToPath(new URL('../src/lib/' + id.slice(5), import.meta.url));
}, load(id) {
  if (id === '\0brand-$lib/prisma.js') return 'export default globalThis.__houseBrandingTest.client;';
  if (id === '\0brand-$lib/server/authorization.js') return `import{error}from'@sveltejs/kit';export const HOUSE_PERMISSIONS={VIEW:'VIEW',MANAGE_COMPANY:'MANAGE_COMPANY'};export async function requireAuthenticatedUser(){const user=globalThis.__houseBrandingTest.user;if(!user)throw error(401,'Login');return user;}export async function requireAuctionHousePermission(user,id,permission){if(user.house!==id||permission==='MANAGE_COMPANY'&&!['OWNER','ADMIN'].includes(user.role))throw error(403,'Forbidden');}`;
  if (id === '\0brand-$lib/services/cloudStorage.js') return `export async function uploadFile(...args){globalThis.__houseBrandingTest.uploads.push(args);return {url:'auction-house-logos/house/new.png',key:'auction-house-logos/house/new.png'};}export async function deleteFile(key){globalThis.__houseBrandingTest.deleted.push(key);}`;
  if (id === '\0brand-$lib/utils/s3Presigned.js') return `export async function convertToPresignedUrl(value){if(globalThis.__houseBrandingTest.previewFails)throw new Error('Preview unavailable');return 'https://storage.example/'+value+'?signed=1';}`;
} }] });
const route = await server.ssrLoadModule('/src/routes/api/auction-houses/[id]/branding/+server.js');
after(async () => { await server.close(); delete globalThis.__houseBrandingTest; });
beforeEach(() => { state.user = { house: 'house', role: 'OWNER' }; state.house = { id: 'house', name: 'House', slug: 'old-house', logoUrl: 'old/logo.png', onboardingStatus: 'APPROVED', settings: '{"private":"SECRET"}' }; state.writes = 0; state.uploads = []; state.deleted = []; state.failWrite = false; state.previewFails = false; });
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3l0AAAAASUVORK5CYII=', 'base64');
const form = (slug = 'new-house', file = null) => { const body = new FormData(); body.set('slug', slug); if (file) body.set('logo', file); return body; };
const event = body => ({ params: { id: 'house' }, locals: {}, request: new Request('https://pumbi.test/api/auction-houses/house/branding', { method: 'PATCH', body }) });
const logo = () => new File([png], 'test.jpg', { type: 'image/jpeg' });
test('approved house owners can change slug/logo atomically using detected image MIME and safe display data', async () => {
  const result = await route.PATCH(event(form(' New-House ', logo()))); assert.equal(result.status, 200);
  const { branding } = await result.json(); assert.equal(branding.slug, 'new-house'); assert.equal(branding.logoUrl, 'auction-house-logos/house/new.png'); assert.match(branding.logoPreviewUrl, /signed=1/);
  assert.equal(state.uploads[0][2], 'auction-house-logos/house'); assert.equal(state.uploads[0][3], 'image/png');
  assert.equal(state.house.onboardingStatus, 'APPROVED'); assert.equal(state.house.settings, '{"private":"SECRET"}'); assert.ok(!JSON.stringify(branding).includes('SECRET'));
});
test('reserved/duplicate slugs and invalid files do not upload or change the house', async () => {
  for (const [slug,status] of [['admin',400],['has space',400],['taken-house',409]]) await assert.rejects(route.PATCH(event(form(slug, logo()))), err => err.status === status);
  await assert.rejects(route.PATCH(event(form('new-house', new File(['not a PNG'], 'fake.png')))), err => err.status === 400);
  assert.equal(state.writes, 0); assert.equal(state.uploads.length, 0); assert.equal(state.house.slug, 'old-house');
});
test('branding operations remain house scoped and require company-edit permission', async () => {
  state.user.role = 'AUCTION_MANAGER'; await assert.rejects(route.PATCH(event(form())), err => err.status === 403);
  state.user.role = 'OWNER'; state.user.house = 'other'; await assert.rejects(route.PATCH(event(form())), err => err.status === 403);
  state.user = null; await assert.rejects(route.GET(event(form())), err => err.status === 401);
  assert.equal(state.uploads.length, 0); assert.equal(state.writes, 0);
});
test('slug-only saves preserve the logo and removal clears the reference without deleting shared files', async () => {
  await route.PATCH(event(form())); assert.equal(state.house.logoUrl, 'old/logo.png');
  const body = form(); body.set('removeLogo', 'true'); await route.PATCH(event(body)); assert.equal(state.house.logoUrl, null); assert.equal(state.deleted.length, 0);
});
test('a failed database update cleans up only the new upload; failed previews do not undo a successful save', async () => {
  state.failWrite = true; await assert.rejects(route.PATCH(event(form('new-house', logo()))), err => err.status === 409);
  assert.equal(state.house.logoUrl, 'old/logo.png'); assert.deepEqual(state.deleted, ['auction-house-logos/house/new.png']);
  state.failWrite = false; state.previewFails = true;
  assert.equal((await route.PATCH(event(form()))).status, 200); assert.equal(state.house.slug, 'new-house');
});
