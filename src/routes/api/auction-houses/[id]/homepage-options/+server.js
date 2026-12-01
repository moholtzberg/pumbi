import { json } from '@sveltejs/kit';
import prisma from '$lib/prisma.js';
import { HOUSE_PERMISSIONS, requireAuthenticatedUser, requireAuctionHousePermission } from '$lib/server/authorization.js';
import { featuredAuctionStatuses } from '$lib/server/houseHomepage.js';
export async function GET({ params, locals, url }) {
  const user = await requireAuthenticatedUser(locals);
  await requireAuctionHousePermission(user, params.id, HOUSE_PERMISSIONS.VIEW);
  const q = (url.searchParams.get('q') || '').trim().slice(0, 200);
  const [auctions, lots] = await Promise.all([
    prisma.auction.findMany({ where: { auctionHouseId: params.id, status: { in: featuredAuctionStatuses }, ...(q ? { title: { contains: q, mode: 'insensitive' } } : {}) }, orderBy: [{ startDate: 'desc' }, { id: 'asc' }], take: 100, select: { id: true, title: true, status: true } }),
    prisma.lot.findMany({ where: { isReady: true, status: { not: 'WITHDRAWN' }, auction: { auctionHouseId: params.id, status: { in: featuredAuctionStatuses } }, ...(q ? { title: { contains: q, mode: 'insensitive' } } : {}) }, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], take: 100, select: { id: true, title: true, lotNumber: true, auction: { select: { title: true } } } })
  ]);
  return json({ auctions, lots }, { headers: { 'cache-control': 'private, no-store' } });
}
