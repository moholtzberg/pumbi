import { error, redirect } from '@sveltejs/kit';
import prisma from '$lib/prisma.js';
import { SELLER_HOUSE_COOKIE, sellerHouseChoices, rememberedSellerHouse, rememberSellerHouse } from '$lib/server/sellerHouseContext.js';
import { readSettings, defaultCurrency } from '$lib/utils/region.js';

/**
 * Server-side authentication check for all seller portal routes
 * This ensures users cannot access seller routes after session expiration
 */
export async function load({ locals, url, cookies, params = {} }) {
  const session = await locals.auth?.();
  
  // If no session, redirect to login
  if (!session?.user) {
    throw redirect(302, `/auth/login?redirect=${encodeURIComponent(url.pathname)}`);
  }

  const { user, houses } = await sellerHouseChoices(session);
  const isPlatformAdmin = user?.role === 'PLATFORM_ADMIN';
  if (!user || (!isPlatformAdmin && !houses.length)) throw redirect(302, '/dashboard');
  let routeHouseId = url.pathname.startsWith('/seller/bidders') ? url.searchParams.get('houseId') : null;
  if (params.id && url.pathname.startsWith('/seller/auctions/')) {
    const auction = await prisma.auction.findUnique({ where: { id: params.id }, select: { auctionHouseId: true } });
    if (!auction) throw error(404, 'Auction not found');
    routeHouseId = auction.auctionHouseId;
  } else if (params.id && url.pathname.startsWith('/seller/sold/')) {
    const invoice = await prisma.invoice.findUnique({ where: { id: params.id }, select: { auctionHouseId: true } });
    if (!invoice) throw error(404, 'Invoice not found');
    routeHouseId = invoice.auctionHouseId;
  }
  if (routeHouseId && !houses.some(house => house.id === routeHouseId)) throw error(403, 'You do not have permission to manage this auction house');
  const remembered = rememberedSellerHouse(cookies, user.id);
  const preferred = routeHouseId || remembered;
  const primaryHouseId = houses.find(house => house.id === preferred)?.id ||
    houses.find(house => house.id === user.auctionHouseId)?.id ||
    houses.find(house => user.auctionHouseMemberships?.some(item => item.auctionHouseId === house.id && item.status === 'ACTIVE' && item.role === 'OWNER'))?.id || houses[0]?.id || null;
  if (cookies && primaryHouseId && primaryHouseId !== remembered) rememberSellerHouse(cookies, user.id, primaryHouseId, url);
  else if (cookies && !primaryHouseId && cookies.get(SELLER_HOUSE_COOKIE)) cookies.delete(SELLER_HOUSE_COOKIE, { path: '/' });

  const auctionHouse = primaryHouseId
    ? await prisma.auctionHouse.findUnique({
        where: { id: primaryHouseId },
        select: { id: true, name: true, onboardingStatus: true, country: true, settings: true, slug: true, isActive: true }
      })
    : null;

  if (!isPlatformAdmin && !auctionHouse) throw redirect(302, '/dashboard');

  const limitedRoutes = ['/seller/onboarding', '/seller/team', '/seller/banking'];
  if (
    !isPlatformAdmin &&
    auctionHouse?.onboardingStatus !== 'APPROVED' &&
    !limitedRoutes.some((path) => url.pathname.startsWith(path))
  ) {
    throw redirect(302, '/seller/onboarding');
  }

  // Return session data for use in child routes
  return {
    auctionHouses: houses,
    session: {
      user: {
        ...session.user,
        role: user.role,
        auctionHouseId: primaryHouseId
      }
    },
    auctionHouse: auctionHouse ? { id: auctionHouse.id, name: auctionHouse.name, slug: auctionHouse.slug, isActive: auctionHouse.isActive, onboardingStatus: auctionHouse.onboardingStatus, country: auctionHouse.country, currency: readSettings(auctionHouse.settings).defaultCurrency || defaultCurrency(auctionHouse.country) } : null
  };
}

