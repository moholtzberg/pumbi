// Explicit display allowlists. Raw Stripe objects never leave the server.
const text = value => typeof value === 'string' && value.trim() ? value.trim() : null;
const last4 = value => typeof value === 'string' && /^\d{4}$/.test(value) ? value : null;
const ref = value => typeof value === 'string' ? value : value?.id;
const finite = value => Number.isFinite(value) ? value : null;
export function cardDisplayDetails(method, expectedCustomerId) {
  if (!expectedCustomerId || ref(method?.customer) !== expectedCustomerId || method?.type !== 'card' || !method.card) return null;
  const card = method.card;
  return {
    brand: text(card.brand), last4: last4(card.last4), funding: text(card.funding),
    expiryMonth: Number.isInteger(card.exp_month) && card.exp_month >= 1 && card.exp_month <= 12 ? card.exp_month : null,
    expiryYear: Number.isInteger(card.exp_year) && card.exp_year >= 2000 ? card.exp_year : null,
    holderName: text(method.billing_details?.name), issuingCountry: text(card.country),
    billingCountry: text(method.billing_details?.address?.country),
    testMode: typeof method.livemode === 'boolean' ? !method.livemode : null,
    checkedAt: new Date().toISOString()
  };
}
function destinationDisplay(item, accountId) {
  if (!['bank_account', 'card'].includes(item?.object) || item.deleted || (ref(item.account) && ref(item.account) !== accountId)) return null;
  return {
    type: item.object, bankName: text(item.bank_name), holderName: text(item.account_holder_name || item.name),
    last4: last4(item.last4), currency: text(item.currency)?.toUpperCase() || null, country: text(item.country),
    defaultForCurrency: item.default_for_currency === true, status: text(item.status),
    brand: text(item.brand), accountType: text(item.account_type)
  };
}
export async function payoutDisplayDetails(stripe, account, testMode = null) {
  if (!account || account.deleted) return { state: 'unavailable' };
  let external = [...(account.external_accounts?.data || [])];
  let more = account.external_accounts?.has_more === true || !account.external_accounts;
  let destinationsState = 'available';
  try {
    for (let page = 0; more && page < 3; page++) {
      const cursor = external.at(-1)?.id;
      const result = await stripe.accounts.listExternalAccounts(account.id, { limit: 100, ...(cursor ? { starting_after: cursor } : {}) });
      external.push(...result.data);
      more = result.has_more === true;
      if (!result.data.length) break;
    }
  } catch { destinationsState = 'unavailable'; more = account.external_accounts?.has_more === true; }
  const schedule = account.settings?.payouts?.schedule;
  return {
    state: 'available', accountId: text(account.id),
    accountName: text(account.business_profile?.name) || text(account.company?.name) || text([account.individual?.first_name, account.individual?.last_name].filter(Boolean).join(' ')),
    contactEmail: text(account.email), country: text(account.country), businessType: text(account.business_type),
    defaultCurrency: text(account.default_currency)?.toUpperCase() || null, testMode,
    destinations: external.map(item => destinationDisplay(item, account.id)).filter(Boolean).sort((a, b) => Number(b.defaultForCurrency) - Number(a.defaultForCurrency)),
    destinationsState, hasMoreDestinations: more,
    schedule: schedule ? {
      interval: text(schedule.interval), delayDays: finite(schedule.delay_days),
      weekDays: (schedule.weekly_payout_days || [schedule.weekly_anchor]).filter(day => typeof day === 'string'),
      monthDays: (schedule.monthly_payout_days || [schedule.monthly_anchor]).filter(day => Number.isInteger(day) && day >= 1 && day <= 31)
    } : null,
    checkedAt: new Date().toISOString()
  };
}
