<script>
  import { page } from '$app/stores';
  import { translate } from '$lib/i18n.js';
  import { localeTag } from '$lib/utils/region.js';
  import { publicHousePath } from '$lib/utils/houseSlugs.js';
  let { auctions = [] } = $props();
  const t = (text, values) => translate($page.data.locale || 'en', text, values);
  const date = value => value ? new Date(value).toLocaleDateString(localeTag($page.data.locale), { month: 'short', day: 'numeric', year: 'numeric' }) : t('To be announced');
</script>
<div class="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
  {#each auctions as auction}
    <article class="overflow-hidden rounded-sm border border-slate-200 bg-white shadow-sm transition hover:shadow-lg">
      <a href={`/auctions/${auction.id}`} class="group block">
        <div class="relative h-48 overflow-hidden bg-gradient-to-br from-[#efe8dc] to-slate-200">
          {#if auction.imageUrl}<img src={auction.imageUrl} alt={auction.title} class="h-full w-full object-cover transition group-hover:scale-105" />{/if}
          <span class="absolute end-4 top-4 rounded-sm px-3 py-1 text-xs font-semibold {auction.status === 'LIVE' ? 'bg-red-100 text-red-700' : auction.status === 'UPCOMING' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}">{t(auction.status)}</span>
        </div>
        <div class="p-6 pb-3"><h3 class="text-xl font-semibold group-hover:text-[#a95739]">{auction.title}</h3><p class="mt-2 line-clamp-2 text-sm leading-6 text-slate-600">{auction.description || t('Explore the lots in this auction.')}</p></div>
      </a>
      <div class="px-6 pb-6">
        {#if auction.auctionHouse?.slug}<a href={publicHousePath(auction.auctionHouse.slug)} class="pumbi-link text-sm">{auction.auctionHouse.name}</a>{:else}<p class="text-sm text-slate-500">{auction.auctionHouse?.name || 'Pumbi'}</p>{/if}
        <div class="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm"><span class="text-slate-500">{auction.totalLots} {t(auction.totalLots === 1 ? 'lot' : 'lots')}</span><span>{date(auction.startDate)}</span></div>
      </div>
    </article>
  {/each}
</div>
