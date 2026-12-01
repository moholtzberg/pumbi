<script>
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { translate } from '$lib/i18n.js';
  import { defaultHouseHomepage } from '$lib/schemas/houseHomepage.js';
  let { homepage = $bindable(defaultHouseHomepage()), houseId } = $props();
  const t = (text, values) => translate($page.data.locale || 'en', text, values);
  let options = $state({ auctions: [], lots: [] }), query = $state(''), failure = $state(''), loading = $state(false);
  const titles = { content: 'Content sections', featuredAuctions: 'Featured auctions', featuredLots: 'Featured lots', catalog: 'Auction catalog' };
  async function loadOptions() {
    loading = true; failure = '';
    try {
      const response = await fetch(`/api/auction-houses/${houseId}/homepage-options?q=${encodeURIComponent(query)}`);
      const result = await response.json(); if (!response.ok) throw new Error(result.message || 'Unable to load featured items.');
      options = { auctions: [...new Map([...options.auctions.filter(item => homepage.featuredAuctionIds.includes(item.id)), ...result.auctions].map(item => [item.id, item])).values()], lots: [...new Map([...options.lots.filter(item => homepage.featuredLotIds.includes(item.id)), ...result.lots].map(item => [item.id, item])).values()] };
    } catch (err) { failure = err.message; } finally { loading = false; }
  }
  onMount(loadOptions);
  function move(key, index, direction) {
    const values = [...homepage[key]], next = index + direction;
    if (next < 0 || next >= values.length) return;
    [values[index], values[next]] = [values[next], values[index]]; homepage[key] = values;
  }
</script>
<div class="space-y-7">
  <p class="settings-help">{t('Use the house settings save button to publish homepage changes. Blank headings use the house name and standard labels.')}</p>
  <div class="settings-grid">
    <label><span>{t('Homepage heading')}</span><input bind:value={homepage.heading} maxlength="160" /></label>
    <label><span>{t('Homepage subheading')}</span><input bind:value={homepage.subheading} maxlength="300" /></label>
    <label class="settings-wide"><span>{t('Homepage introduction')}</span><textarea bind:value={homepage.introduction} rows="4" maxlength="5000"></textarea><small>{t('Plain text with line breaks. Leave blank to use the company description.')}</small></label>
    <label><span>{t('Header layout')}</span><select bind:value={homepage.heroLayout}><option value="classic">{t('Classic header')}</option><option value="centered">{t('Centered header')}</option><option value="banner">{t('Image banner')}</option></select></label>
    <label><span>{t('Banner image URL')}</span><input type="url" bind:value={homepage.bannerUrl} maxlength="2048" placeholder="https://" /><small>{t('Use an HTTPS image URL. The banner layout shows this image above the heading.')}</small></label>
    <label><span>{t('Catalog layout')}</span><select bind:value={homepage.catalogLayout}><option value="grid">{t('Card grid')}</option><option value="list">{t('Compact list')}</option></select></label>
    <label><span>{t('Default auction view')}</span><select bind:value={homepage.defaultAuctionFilter}><option value="current">{t('Current auctions')}</option><option value="all">{t('All auctions')}</option><option value="past">{t('Past auctions')}</option></select></label>
    <label class="flex items-center gap-3"><input type="checkbox" bind:checked={homepage.showContact} /><span>{t('Show contact information')}</span></label>
  </div>
  <div><h3 class="text-xl font-semibold">{t('Page section order')}</h3><p class="settings-help">{t('Move sections up or down. Empty featured sections are hidden automatically.')}</p><ol class="mt-3 space-y-2">{#each homepage.sectionOrder as section, index}<li class="flex flex-wrap items-center justify-between gap-3 border p-3"><span>{t(titles[section])}</span><div class="flex gap-3"><button type="button" disabled={index === 0} onclick={() => move('sectionOrder', index, -1)} aria-label={t('Move {section} up', { section: t(titles[section]) })}>{t('Move up')}</button><button type="button" disabled={index === 3} onclick={() => move('sectionOrder', index, 1)} aria-label={t('Move {section} down', { section: t(titles[section]) })}>{t('Move down')}</button></div></li>{/each}</ol></div>
  <div><h3 class="text-xl font-semibold">{t('Content sections')}</h3><p class="settings-help">{t('Add up to six text sections for your story, specialties, visiting information or sale announcements.')}</p>
    <div class="mt-3 space-y-4">{#each homepage.contentSections as section, index}<div class="space-y-3 border p-4"><label><span>{t('Section heading')}</span><input bind:value={section.title} maxlength="160" /></label><label><span>{t('Section content')}</span><textarea bind:value={section.body} rows="4" maxlength="5000"></textarea></label><label><input type="checkbox" bind:checked={section.enabled} /> {t('Show this section')}</label><div class="flex flex-wrap gap-4"><button type="button" disabled={index === 0} onclick={() => move('contentSections', index, -1)}>{t('Move up')}</button><button type="button" disabled={index === homepage.contentSections.length - 1} onclick={() => move('contentSections', index, 1)}>{t('Move down')}</button><button type="button" class="settings-remove" onclick={() => homepage.contentSections = homepage.contentSections.filter((_, i) => i !== index)}>{t('Remove')}</button></div></div>{/each}</div>
    <button type="button" class="pumbi-btn-secondary mt-3" disabled={homepage.contentSections.length >= 6} onclick={() => homepage.contentSections = [...homepage.contentSections, { title: '', body: '', enabled: true }]}>{t('Add content section')}</button>
  </div>
  <div class="space-y-4"><h3 class="text-xl font-semibold">{t('Choose featured auctions and lots')}</h3><p class="settings-help">{t('Only published items from this house can be featured. Search shows up to 100 matches of each type. Selected order is the display order.')}</p>
    <div class="flex flex-wrap items-end gap-3"><label class="flex-1"><span>{t('Search your auctions and lots')}</span><input bind:value={query} onkeydown={event => { if (event.key === 'Enter') { event.preventDefault(); loadOptions(); } }} /></label><button type="button" class="pumbi-btn-secondary" disabled={loading} onclick={loadOptions}>{loading ? t('Loading…') : t('Search')}</button></div>
    {#if failure}<p role="alert" class="text-sm text-red-800">{t(failure)}</p>{/if}
    {#each [{ key: 'featuredAuctionIds', items: options.auctions, title: 'Featured auctions', max: 6 }, { key: 'featuredLotIds', items: options.lots, title: 'Featured lots', max: 12 }] as group}
      <fieldset class="space-y-3 border p-4"><legend class="px-2 font-semibold">{t(group.title)}</legend><label><span>{t('Add featured item')}</span><select disabled={loading || homepage[group.key].length >= group.max} onchange={event => { const id = event.currentTarget.value; if (id && !homepage[group.key].includes(id)) homepage[group.key] = [...homepage[group.key], id]; event.currentTarget.value = ''; }}><option value="">{t('Choose an item')}</option>{#each group.items.filter(item => !homepage[group.key].includes(item.id)) as item}<option value={item.id}>{item.title}{item.auction ? ` · ${item.auction.title} · #${item.lotNumber}` : ''}</option>{/each}</select></label>
        <ol class="space-y-2">{#each homepage[group.key] as id, index}<li class="flex flex-wrap items-center justify-between gap-3 border p-3"><span dir="auto">{group.items.find(item => item.id === id)?.title || t('Selected item {id}', { id })}</span><div class="flex gap-3"><button type="button" disabled={index === 0} onclick={() => move(group.key, index, -1)}>{t('Move up')}</button><button type="button" disabled={index === homepage[group.key].length - 1} onclick={() => move(group.key, index, 1)}>{t('Move down')}</button><button type="button" class="settings-remove" onclick={() => homepage[group.key] = homepage[group.key].filter(value => value !== id)}>{t('Remove')}</button></div></li>{/each}</ol>
      </fieldset>
    {/each}
    <div class="settings-grid">{#each [['featuredAuctionsHeading', 'Featured auctions heading'], ['featuredLotsHeading', 'Featured lots heading'], ['catalogHeading', 'Auction catalog heading']] as [key, label]}<label><span>{t(label)}</span><input bind:value={homepage[key]} maxlength="160" /></label>{/each}</div>
  </div>
</div>
