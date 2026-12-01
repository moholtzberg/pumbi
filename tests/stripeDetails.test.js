import test from 'node:test';
import assert from 'node:assert/strict';
import { cardDisplayDetails, payoutDisplayDetails } from '../src/lib/server/stripeDetails.js';

test('verified card details require customer ownership and expose only masked display fields', () => {
  const method = { id: 'pm_private', type: 'card', customer: { id: 'cus_owner' }, livemode: false, billing_details: { name: 'Test Buyer', address: { country: 'IL', line1: 'Private address' } }, card: { brand: 'visa', last4: '4242', exp_month: 12, exp_year: 2030, funding: 'credit', country: 'US', fingerprint: 'private', number: '4242424242424242', cvc: '123' } };
  assert.equal(cardDisplayDetails(method, 'cus_other'), null);
  const details = cardDisplayDetails(method, 'cus_owner');
  assert.equal(details.holderName, 'Test Buyer'); assert.equal(details.last4, '4242'); assert.equal(details.testMode, true); assert.equal(details.billingCountry, 'IL');
  for (const secret of ['pm_private', 'cus_owner', 'Private address', 'fingerprint', '4242424242424242', 'cvc']) assert.ok(!JSON.stringify(details).includes(secret));
});

test('payout details paginate past embedded accounts, identify defaults, and mask bank data', async () => {
  const calls = [];
  const account = { id: 'acct_test', default_currency: 'usd', business_profile: { name: 'Test House' }, external_accounts: { data: [{ id: 'ba_first', account: 'acct_test', object: 'bank_account', last4: '1111', currency: 'usd', bank_name: 'Old Bank', routing_number: 'SECRET_ROUTING' }], has_more: true }, settings: { payouts: { schedule: { interval: 'weekly', weekly_payout_days: ['monday'], delay_days: 2 } } } };
  const stripe = { accounts: { listExternalAccounts: async (id, options) => { calls.push([id, options]); return { data: [{ id: 'ba_default', account: 'acct_test', object: 'bank_account', last4: '2222', bank_name: 'Default Bank', default_for_currency: true, currency: 'usd', account_holder_name: 'Test House', fingerprint: 'SECRET_FINGERPRINT' }, { id: 'foreign', account: 'acct_other', object: 'bank_account' }], has_more: false }; } } };
  const result = await payoutDisplayDetails(stripe, account, true);
  assert.equal(calls[0][1].starting_after, 'ba_first'); assert.equal(result.destinations.length, 2);
  assert.equal(result.destinations[0].bankName, 'Default Bank'); assert.equal(result.destinations[0].currency, 'USD');
  assert.deepEqual(result.schedule.weekDays, ['monday']); assert.equal(result.hasMoreDestinations, false);
  assert.ok(!JSON.stringify(result).includes('SECRET_')); assert.ok(!JSON.stringify(result).includes('ba_default'));
});

test('payout lookup failure preserves account status without claiming an empty bank list or more accounts', async () => {
  const result = await payoutDisplayDetails({ accounts: { listExternalAccounts: async () => { throw new Error('Stripe unavailable'); } } }, { id: 'acct_test' });
  assert.equal(result.state, 'available'); assert.equal(result.destinationsState, 'unavailable'); assert.equal(result.hasMoreDestinations, false);
  assert.deepEqual(await payoutDisplayDetails({}, { deleted: true }), { state: 'unavailable' });
});
