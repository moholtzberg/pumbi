<script>
  import { page } from '$app/stores';
  import { translate } from '$lib/i18n.js';
  import AuctionCards from '$lib/components/AuctionCards.svelte';
  let { data } = $props();
  const t = (text, values) => translate($page.data.locale || 'en', text, values);
  function href(status = data.status, pageNumber = 1) {
    const query = new URLSearchParams();
    if (status !== 'all') query.set('status', status);
    if (data.q) query.set('q', data.q);
    if (pageNumber > 1) query.set('page', String(pageNumber));
    return `/auctions${query.size ? '?' + query : ''}`;
  }
</script>
<svelte:head><title>{t('All auctions')} | Pumbi</title></svelte:head>
<main class="mx-auto min-h-screen max-w-7xl space-y-8 px-4 py-12 sm:px-6 lg:px-8">
  <header><a href="/" class="pumbi-link">{t('Home')}</a><h1 class="mt-4 text-4xl font-semibold">{t('All auctions')}</h1><p class="mt-3 text-slate-600">{t('Live, upcoming and past auctions from auction houses across Pumbi.')}</p></header>
  <form action="/auctions" method="GET" class="flex flex-wrap items-end gap-3">
    {#if data.status !== 'all'}<input type="hidden" name="status" value={data.status} />{/if}
    <label class="flex-1 text-sm font-semibold">{t('Search auctions')}<input type="search" name="q" value={data.q} placeholder={t('Search auctions or auction houses…')} class="mt-2 block w-full rounded-sm border-slate-300" /></label>
    <button class="pumbi-btn">{t('Search')}</button>
  </form>
  <nav class="flex flex-wrap gap-2" aria-label={t('Filter auctions by status')}>
    {#each [['all', 'All'], ['live', 'Live now'], ['upcoming', 'Upcoming'], ['past', 'Past auctions']] as [status, label]}<a href={href(status)} aria-current={data.status === status ? 'page' : undefined} class="rounded-sm px-4 py-2 text-sm font-semibold {data.status === status ? 'bg-slate-950 text-white' : 'border border-slate-200 bg-white text-slate-700'}">{t(label)}</a>{/each}
  </nav>
  {#if data.auctions.length}<AuctionCards auctions={data.auctions} />{:else}<p class="rounded-sm border border-dashed border-slate-300 p-12 text-center text-slate-600">{t('No auctions found. Try another search or filter.')}</p>{/if}
  {#if data.pages > 1}<nav class="flex items-center justify-center gap-5" aria-label={t('Pagination')}>
    {#if data.page > 1}<a href={href(data.status, data.page - 1)} class="pumbi-link">{t('Previous')}</a>{/if}<span>{data.page} / {data.pages}</span>{#if data.page < data.pages}<a href={href(data.status, data.page + 1)} class="pumbi-link">{t('Next')}</a>{/if}
  </nav>{/if}
</main>
