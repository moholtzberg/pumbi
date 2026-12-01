<script>
  import { page } from '$app/stores';
  import { translate } from '$lib/i18n.js';
  let { details } = $props();
  const t = (text, values) => translate($page.data.locale || 'en', text, values);
  const label = value => t(String(value || '').replaceAll('_', ' '));
</script>
{#if details?.state === 'available'}
  <div class="mt-5 space-y-4 border-t border-[var(--pumbi-line)] pt-5">
    <h3 class="text-lg font-semibold">{t('Payout account and destinations')}</h3>
    {#if details.testMode === true}<p class="border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{t('Stripe test mode — these payout details are for testing.')}</p>{/if}
    <dl class="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
      {#if details.accountName}<div><dt class="text-[var(--pumbi-ink-soft)]">{t('Account name')}</dt><dd class="mt-1 font-semibold" dir="auto">{details.accountName}</dd></div>{/if}
      {#if details.contactEmail}<div><dt class="text-[var(--pumbi-ink-soft)]">{t('Stripe account email')}</dt><dd class="mt-1 break-all font-semibold" dir="ltr">{details.contactEmail}</dd></div>{/if}
      {#if details.country}<div><dt class="text-[var(--pumbi-ink-soft)]">{t('Account country')}</dt><dd class="mt-1 font-semibold">{details.country}</dd></div>{/if}
      {#if details.accountId}<div><dt class="text-[var(--pumbi-ink-soft)]">{t('Connected account')}</dt><dd class="mt-1 break-all font-mono text-xs" dir="ltr">{details.accountId}</dd></div>{/if}
      {#if details.defaultCurrency}<div><dt class="text-[var(--pumbi-ink-soft)]">{t('Default payout currency')}</dt><dd class="mt-1 font-semibold">{details.defaultCurrency}</dd></div>{/if}
      {#if details.schedule?.interval}<div><dt class="text-[var(--pumbi-ink-soft)]">{t('Payout schedule')}</dt><dd class="mt-1 font-semibold">{label(details.schedule.interval)}{#if details.schedule.weekDays?.length} · {details.schedule.weekDays.map(label).join(', ')}{/if}{#if details.schedule.monthDays?.length} · {details.schedule.monthDays.join(', ')}{/if}</dd></div>{/if}
    </dl>
    <div class="grid gap-3 sm:grid-cols-2">
      {#each details.destinations || [] as bank}<article class="border border-[var(--pumbi-line)] bg-[var(--pumbi-cream)] p-4">
        <p class="font-semibold" dir="auto">{bank.bankName || (bank.brand ? bank.brand.toUpperCase() : t(bank.type === 'card' ? 'Payout card' : 'Bank account'))}</p>
        <p class="mt-1 text-lg font-bold" dir="ltr">•••• {bank.last4 || '—'}</p>
        {#if bank.holderName}<p class="mt-2 text-sm" dir="auto">{t('Account holder')}: {bank.holderName}</p>{/if}
        <p class="mt-2 text-xs font-semibold text-[var(--pumbi-forest)]">{bank.defaultForCurrency ? t('Default for {currency}', { currency: bank.currency || '—' }) : t('Additional payout destination')}</p>
        <p class="mt-2 text-xs text-[var(--pumbi-ink-soft)]">{[bank.currency, bank.country, bank.accountType ? label(bank.accountType) : null, bank.status ? label(bank.status) : null].filter(Boolean).join(' · ')}</p>
      </article>{/each}
    </div>
    {#if details.destinationsState === 'unavailable'}<p class="text-sm text-amber-900">{t('Payout destinations could not be fully refreshed from Stripe. Open Stripe details to confirm them.')}</p>{:else if !details.destinations?.length}<p class="text-sm text-[var(--pumbi-ink-soft)]">{t('Stripe has not listed a payout destination yet. Complete or update your Stripe details.')}</p>{/if}
    {#if details.hasMoreDestinations}<p class="text-xs text-[var(--pumbi-ink-soft)]">{t('More payout destinations are available in Stripe.')}</p>{/if}
    <p class="text-xs text-[var(--pumbi-ink-soft)]">{t('Bank details are shown masked from Stripe. Full bank numbers and routing details are not displayed.')}</p>
  </div>
{:else if details?.state === 'unavailable'}
  <p class="mt-4 text-sm text-amber-900">{t('Account details could not be refreshed from Stripe. Saved status is shown; try refreshing again.')}</p>
{/if}
