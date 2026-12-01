import { error, redirect } from '@sveltejs/kit';
import prisma from '$lib/prisma.js';
import {
  normalizeHouseSlug,
  houseSlugProblem,
  publicHousePath,
} from '$lib/utils/houseSlugs.js';
import { readHouseHomepage } from '$lib/schemas/houseHomepage.js';
import { featuredAuctionStatuses } from '$lib/server/houseHomepage.js';
import { readSettings } from '$lib/utils/region.js';
import { invoiceHouseContact } from '$lib/utils/addresses.js';
import { convertToPresignedUrl } from '$lib/utils/s3Presigned.js';
async function publicImage(value) {
  if (!value) return null;
  try {
    return await convertToPresignedUrl(value);
  } catch {
    return null;
  }
}
export async function loadHouseStorefront({ params, url }) {
  const slug = normalizeHouseSlug(params.slug);
  if (houseSlugProblem(slug)) throw error(404, 'Auction house not found');
  // Exact lookup is canonical. The fallback supports older mixed-case records.
  let house = await prisma.auctionHouse.findUnique({
    where: { slug },
    select: houseSelect,
  });
  if (!house)
    house = await prisma.auctionHouse.findFirst({
      where: { slug: { equals: slug, mode: 'insensitive' } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: houseSelect,
    });
  if (!house || !house.isActive || house.onboardingStatus !== 'APPROVED')
    throw error(404, 'Auction house not found');
  const path = publicHousePath(house.slug);
  if (url.pathname !== path) throw redirect(308, path + url.search);
  const homepage = readHouseHomepage(readSettings(house.settings).homepage);
  const filter = ['current', 'past', 'all'].includes(
    url.searchParams.get('status'),
  )
    ? url.searchParams.get('status')
    : homepage.defaultAuctionFilter;
  const where = {
    auctionHouseId: house.id,
    status: {
      in:
        filter === 'past'
          ? ['ENDED', 'CANCELLED']
          : filter === 'all'
            ? ['UPCOMING', 'LIVE', 'ENDED', 'CANCELLED']
            : ['UPCOMING', 'LIVE'],
    },
  };
  const total = await prisma.auction.count({ where });
  const pageSize = 12,
    pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(
    pages,
    Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1),
  );
  const auctions = await prisma.auction.findMany({
    where,
    orderBy: [{ startDate: filter === 'past' ? 'desc' : 'asc' }, { id: 'asc' }],
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      title: true,
      description: true,
      imageUrl: true,
      status: true,
      startDate: true,
      endDate: true,
      currency: true,
      _count: { select: { lots: { where: { isReady: true } } } },
    },
  });
  const featuredAuctions = homepage.featuredAuctionIds.length ? await prisma.auction.findMany({
    where: { id: { in: homepage.featuredAuctionIds }, auctionHouseId: house.id, status: { in: featuredAuctionStatuses } },
    select: { id: true, title: true, description: true, imageUrl: true, status: true, startDate: true, _count: { select: { lots: { where: { isReady: true } } } } }
  }) : [];
  const featuredLots = homepage.featuredLotIds.length ? await prisma.lot.findMany({
    where: { id: { in: homepage.featuredLotIds }, isReady: true, status: { not: 'WITHDRAWN' }, auction: { auctionHouseId: house.id, status: { in: featuredAuctionStatuses } } },
    select: { id: true, title: true, lotNumber: true, status: true, currentBid: true, startingBid: true, auction: { select: { title: true, currency: true } }, images: { where: { isHidden: false }, orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }], take: 1, select: { url: true } } }
  }) : [];
  const contact = invoiceHouseContact({
    ...house,
    settings: readSettings(house.settings),
  });
  let website = null;
  try {
    const parsed = new URL(contact.website);
    if (['http:', 'https:'].includes(parsed.protocol)) website = parsed.href;
  } catch {
    /* No public web link. */
  }
  return {
    homepage,
    featuredAuctions: await Promise.all(homepage.featuredAuctionIds.map(id => featuredAuctions.find(item => item.id === id)).filter(Boolean).map(async item => ({ id: item.id, title: item.title, description: item.description, status: item.status, startDate: item.startDate, totalLots: item._count.lots, imageUrl: await publicImage(item.imageUrl) }))),
    featuredLots: await Promise.all(homepage.featuredLotIds.map(id => featuredLots.find(item => item.id === id)).filter(Boolean).map(async item => ({ id: item.id, title: item.title, lotNumber: item.lotNumber, status: item.status, currentBid: item.currentBid, startingBid: item.startingBid, auction: item.auction, imageUrl: await publicImage(item.images[0]?.url) }))),
    house: {
      id: house.id,
      name: house.name,
      slug: normalizeHouseSlug(house.slug),
      description: house.description,
      logoUrl: await publicImage(house.logoUrl),
      address: contact.address,
      email: contact.email,
      phone: contact.phone,
      website,
    },
    auctions: await Promise.all(
      auctions.map(async (auction) => ({
        id: auction.id,
        title: auction.title,
        description: auction.description,
        status: auction.status,
        startDate: auction.startDate,
        endDate: auction.endDate,
        currency: auction.currency,
        lotCount: auction._count.lots,
        imageUrl: await publicImage(auction.imageUrl),
      })),
    ),
    filter,
    total,
    page,
    pages,
    canonical: new URL(path, url.origin).href,
  };
}
const houseSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  logoUrl: true,
  isActive: true,
  onboardingStatus: true,
  contactEmail: true,
  contactPhone: true,
  website: true,
  settings: true,
  locations: {
    where: { type: 'HEADQUARTERS' },
    select: {
      type: true,
      isPrimary: true,
      addressLine1: true,
      addressLine2: true,
      city: true,
      stateProvince: true,
      postalCode: true,
      country: true,
      contactEmail: true,
      contactPhone: true,
    },
  },
};
