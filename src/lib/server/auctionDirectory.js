import prisma from '$lib/prisma.js';
import { convertToPresignedUrl } from '$lib/utils/s3Presigned.js';
export const catalogStatuses = ['LIVE', 'UPCOMING', 'ENDED', 'CANCELLED'];
export async function loadAuctionDirectory(url, { currentOnly = false } = {}) {
  const requested = url.searchParams.get('status');
  const status = currentOnly ? 'current' : ['live', 'upcoming', 'past'].includes(requested) ? requested : 'all';
  const q = (url.searchParams.get('q') || '').trim().slice(0, 200);
  const where = {
    status: { in: status === 'current' ? ['LIVE', 'UPCOMING'] : status === 'past' ? ['ENDED', 'CANCELLED'] : status === 'live' ? ['LIVE'] : status === 'upcoming' ? ['UPCOMING'] : catalogStatuses },
    auctionHouse: { isActive: true, onboardingStatus: 'APPROVED' },
    ...(q ? { OR: [{ title: { contains: q, mode: 'insensitive' } }, { description: { contains: q, mode: 'insensitive' } }, { auctionHouse: { name: { contains: q, mode: 'insensitive' } } }] } : {})
  };
  const pageSize = currentOnly ? 6 : 24;
  const total = await prisma.auction.count({ where });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = currentOnly ? 1 : Math.min(pages, Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1));
  const rows = await prisma.auction.findMany({ where, orderBy: [{ startDate: status === 'past' ? 'desc' : 'asc' }, { id: 'asc' }], skip: (page - 1) * pageSize, take: pageSize,
    select: { id: true, title: true, description: true, status: true, type: true, startDate: true, endDate: true, imageUrl: true, auctionHouse: { select: { name: true, slug: true } }, _count: { select: { lots: { where: { isReady: true } } } } }
  });
  const auctions = await Promise.all(rows.map(async row => {
    let imageUrl = null;
    try { imageUrl = await convertToPresignedUrl(row.imageUrl); } catch { /* A missing image does not hide the catalog. */ }
    return { ...row, imageUrl, totalLots: row._count.lots };
  }));
  return { auctions, total, page, pages, status, q };
}
