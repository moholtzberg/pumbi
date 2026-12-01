import { error, json } from '@sveltejs/kit';
import prisma from '$lib/prisma.js';
import { connectCountryParams, payoutAvailability } from '$lib/server/connectCountries.js';
import { invoiceHouseContact, legacyAddress } from '$lib/utils/addresses.js';
import {
  requireAuthenticatedUser,
  requireAuctionHouseRole
} from '$lib/server/authorization.js';
import {
  getStripe,
  publicConnectStatus,
  syncConnectedAccount,
  stripeTestMode
} from '$lib/server/stripe.js';
import { payoutDisplayDetails } from '$lib/server/stripeDetails.js';

const BANKING_ROLES = ['OWNER', 'ADMIN', 'FINANCE'];

async function requireHouse(locals, id) {
  const user = await requireAuthenticatedUser(locals);
  await requireAuctionHouseRole(user, id, BANKING_ROLES);
  const house = await prisma.auctionHouse.findUnique({ where: { id }, include: { locations: true } });
  if (!house) throw error(404, 'Auction house not found');
  return house;
}

function accountCreateParams(house, locale = 'en') {
  const country = (house.country || house.locations?.find(row => row.isPrimary)?.country || house.locations?.[0]?.country || 'US').trim().toUpperCase();
  const countryParams = connectCountryParams(country, locale);
  const contact = invoiceHouseContact(house);
  const location = legacyAddress(contact.address, country);
  const address = Object.fromEntries(Object.entries({ line1: location.street1, line2: location.street2, city: location.city, state: location.state, postal_code: location.zip, country }).filter(([, value]) => value));
  if (country && !/^[A-Z]{2}$/.test(country)) {
    throw error(400, 'Auction house country must be a two-letter ISO country code');
  }

  const profile = {
    name: house.legalName || house.name,
    product_description: 'Auction house sales and seller settlements'
  };
  if (house.website && /^https?:\/\//i.test(house.website)) profile.url = house.website;

  return {
    type: 'express',
    ...countryParams,
    ...(house.contactEmail ? { email: house.contactEmail } : {}),
    business_type: 'company',
    business_profile: profile,
    company: { name: house.legalName || house.name, ...(contact.phone && { phone: contact.phone }), ...(location.street1 && { address }) },
    capabilities: { transfers: { requested: true } },
    metadata: {
      auctionHouseId: house.id,
      auctionHouseSlug: house.slug
    }
  };
}

async function retrieveAndSync(house) {
  if (!house.stripeConnectAccountId) return house;
  const account = await getStripe().accounts.retrieve(house.stripeConnectAccountId);
  if (account.deleted) throw error(409, 'The connected Stripe account was deleted');
  await syncConnectedAccount(account);
  return { ...await prisma.auctionHouse.findUnique({ where: { id: house.id } }), payoutDetails: await payoutDisplayDetails(getStripe(), account, stripeTestMode()) };
}

export async function GET({ params, locals }) {
  try {
    const house = await retrieveAndSync(await requireHouse(locals, params.id));
    return json({ ...publicConnectStatus(house), payoutDetails: house.payoutDetails || null, availability: payoutAvailability(house.country, house.stripeConnectAccountId) }, { headers: { 'cache-control': 'private, no-store' } });
  } catch (err) {
    if (err?.status) throw err;
    console.error('Failed to retrieve Stripe Connect status', err);
    throw error(502, 'Unable to retrieve Stripe Connect status');
  }
}

export async function POST({ params, locals, request }) {
  try {
    let house = await requireHouse(locals, params.id);
    const stripe = getStripe();

    if (!house.stripeConnectAccountId) {
      const account = await stripe.accounts.create(
        accountCreateParams(house, locals.locale),
        { idempotencyKey: `auction-house-connect-${house.id}` }
      );
      await prisma.auctionHouse.update({
        where: { id: house.id },
        data: {
          stripeConnectAccountId: account.id,
          stripeConnectStatus: 'PENDING'
        }
      });
      await syncConnectedAccount(account);
      house = await prisma.auctionHouse.findUnique({ where: { id: house.id } });
    } else {
      house = await retrieveAndSync(house);
    }

    const origin = new URL(request.url).origin;
    const accountLink = await stripe.accountLinks.create({
      account: house.stripeConnectAccountId,
      type: 'account_onboarding',
      refresh_url: `${origin}/seller/banking?stripe=refresh`,
      return_url: `${origin}/seller/banking?stripe=return`
    });

    return json({
      ...publicConnectStatus(house),
      onboardingUrl: accountLink.url,
      expiresAt: accountLink.expires_at
    });
  } catch (err) {
    if (err?.status) throw err;
    console.error('Failed to create Stripe Connect onboarding link', err);
    throw error(502, 'Unable to start Stripe Connect onboarding');
  }
}
