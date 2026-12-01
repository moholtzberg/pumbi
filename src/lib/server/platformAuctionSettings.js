import { error } from '@sveltejs/kit';
import prisma from '$lib/prisma.js';
export const DEFAULT_AUTO_LIVE_LEAD_MINUTES = 15;
export function validAutoLiveLead(value) {
  if (!['number', 'string'].includes(typeof value) || String(value).trim() === '') throw error(400, 'Enter a whole number of minutes between 0 and 1440.');
  const minutes = Number(value);
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440) throw error(400, 'Enter a whole number of minutes between 0 and 1440.');
  return minutes;
}
export async function getPlatformAuctionSettings(client = prisma) {
  let saved;
  try { saved = await client.platformSettings.findUnique({ where: { id: 'platform' } }); }
  catch (err) { if (err.code !== 'P2021') throw err; }
  return { autoLiveLeadMinutes: saved?.auctionAutoLiveLeadMinutes ?? DEFAULT_AUTO_LIVE_LEAD_MINUTES };
}
