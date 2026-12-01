<script>
  import { page } from '$app/stores';
  import { translate } from '$lib/i18n.js';
  import { localeTag } from '$lib/utils/region.js';
  let { card } = $props();
  const t = (text, values) => translate($page.data.locale || 'en', text, values);
  let details = $derived(card?.details);
  let brand = $derived(details?.brand || card?.brand);
  let last4 = $derived(details?.last4 || card?.last4);
  let expired = $derived(Boolean(details?.expiryYear && details?.expiryMonth && Date.UTC(details.expiryYear, details.expiryMonth, 1) <= Date.now()));
</script>
<div class="mt-4 space-y-4 rounded-sm border border-[var(--pumbi-line)] bg-[var(--pumbi-cream)] p-4">
  <p class="text-lg font-bold" dir="ltr">{brand ? brand.toUpperCase() : t('Linked card')} · •••• {last4 || '—'}</p>
  {#if details?.testMode === true}<p class="border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{t('Stripe test card — no real card payment is represented by this verification.')}</p>{/if}
  <dl class="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
    {#if details?.holderName}<div><dt class="text-slate-500">{t('Cardholder name')}</dt><dd class="mt-1 font-semibold" dir="auto">{details.holderName}</dd></div>{/if}
    {#if details?.expiryMonth && details?.expiryYear}<div><dt class="text-slate-500">{t('Expires')}</dt><dd class="mt-1 font-semibold" dir="ltr">{String(details.expiryMonth).padStart(2, '0')} / {details.expiryYear}{#if expired} · {t('Expired')}{/if}</dd></div>{/if}
    {#if details?.funding}<div><dt class="text-slate-500">{t('Card type')}</dt><dd class="mt-1 font-semibold">{t(details.funding)}</dd></div>{/if}
    {#if details?.issuingCountry}<div><dt class="text-slate-500">{t('Card issuing country')}</dt><dd class="mt-1 font-semibold">{details.issuingCountry}</dd></div>{/if}
    {#if details?.billingCountry}<div><dt class="text-slate-500">{t('Billing country')}</dt><dd class="mt-1 font-semibold">{details.billingCountry}</dd></div>{/if}
    {#if card?.verifiedAt}<div><dt class="text-slate-500">{t('Verified on')}</dt><dd class="mt-1 font-semibold">{new Date(card.verifiedAt).toLocaleDateString(localeTag($page.data.locale), { year:'numeric',month:'short',day:'numeric' })}</dd></div>{/if}
  </dl>
  {#if expired}<p class="text-sm text-amber-900">{t('This card has expired. Link an updated card in Stripe.')}</p>{/if}
  {#if card?.detailsState === 'unavailable'}<p class="text-sm text-amber-900">{t('Card details could not be refreshed from Stripe. Saved verification information is shown.')}</p>{/if}
</div>
