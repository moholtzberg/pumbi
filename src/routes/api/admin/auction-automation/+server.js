import { error, json } from '@sveltejs/kit';
import prisma from '$lib/prisma.js';
import { requirePlatformAdmin } from '$lib/server/platformAdmin.js';
import { getPlatformAuctionSettings, validAutoLiveLead } from '$lib/server/platformAuctionSettings.js';
export async function GET({ locals }) {
  await requirePlatformAdmin(locals);
  return json(await getPlatformAuctionSettings(), { headers: { 'cache-control': 'private, no-store' } });
}
export async function PUT({ locals, request }) {
  await requirePlatformAdmin(locals);
  const body = await request.json().catch(() => { throw error(400, 'Request body must be valid JSON'); });
  const minutes = validAutoLiveLead(body?.autoLiveLeadMinutes);
  await prisma.platformSettings.upsert({ where: { id: 'platform' }, create: { id: 'platform', auctionAutoLiveLeadMinutes: minutes }, update: { auctionAutoLiveLeadMinutes: minutes } });
  return json({ autoLiveLeadMinutes: minutes });
}
