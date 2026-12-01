import prisma from '$lib/prisma.js';
export const SELLER_HOUSE_COOKIE = 'pumbi_seller_house';
const controlRoles = new Set(['OWNER', 'ADMIN', 'AUCTION_MANAGER']);
export async function sellerHouseChoices(session) {
  if (!session?.user?.email) return { user: null, houses: [] };
  const user = await prisma.user.findUnique({ where: { email: session.user.email }, select: {
    id: true, role: true, auctionHouseId: true,
    auctionHouseMemberships: { select: { auctionHouseId: true, role: true, status: true } }
  } });
  if (!user) return { user: null, houses: [] };
  const memberships = user.auctionHouseMemberships || [];
  const ids = memberships.filter(item => item.status === 'ACTIVE' && controlRoles.has(item.role)).map(item => item.auctionHouseId);
  // Keep legacy access only when no membership record supersedes it.
  if (user.auctionHouseId && ['SELLER', 'AUCTIONEER'].includes(user.role) && !memberships.some(item => item.auctionHouseId === user.auctionHouseId)) ids.push(user.auctionHouseId);
  const houses = user.role === 'PLATFORM_ADMIN' || ids.length ? await prisma.auctionHouse.findMany({
    where: user.role === 'PLATFORM_ADMIN' ? {} : { id: { in: [...new Set(ids)] } },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: { id: true, name: true, slug: true, isActive: true, onboardingStatus: true }
  }) : [];
  return { user, houses };
}
export function rememberedSellerHouse(cookies, userId) {
  try { const saved = JSON.parse(cookies?.get(SELLER_HOUSE_COOKIE) || 'null'); return saved?.userId === userId && typeof saved.houseId === 'string' ? saved.houseId : null; }
  catch { return null; }
}
export function rememberSellerHouse(cookies, userId, houseId, url) {
  cookies.set(SELLER_HOUSE_COOKIE, JSON.stringify({ userId, houseId }), { path: '/', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: 60 * 60 * 24 * 30 });
}
