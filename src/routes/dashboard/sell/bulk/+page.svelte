<script>
  import { page } from '$app/stores';
  import { translate } from '$lib/i18n.js';
  import { defaultSubmissionOpportunity } from '$lib/utils/lotSubmission.js';
  import { SUBMISSION_COLUMNS, MAX_SUBMISSION_ROWS, emptySubmissionRow, submissionRowsFromSheet, submissionRowHasContent } from '$lib/utils/submissionCsv.js';
  const t = (text, values) => translate($page.data.locale || 'en', text, values);
  let { data } = $props();
  const labels = { title: 'Title', description: 'Description', condition: 'Condition', category: 'Category', requestedStartingBid: 'Starting bid', requestedBidIncrement: 'Bid increment' };
  let rows = $state([emptySubmissionRow()]);
  let opportunity = $state(defaultSubmissionOpportunity(data.opportunities));
  let saving = $state(false), importing = $state(false), problem = $state(''), notice = $state(''), errors = $state([]), created = $state([]), currentPage = $state(0);
  let visible = $derived(rows.slice(currentPage * 20, (currentPage + 1) * 20));
  let pages = $derived(Math.max(1, Math.ceil(rows.length / 20)));
  async function importFile(event) {
    const file = event.currentTarget.files?.[0]; if (!file) return;
    importing = true; problem = ''; errors = [];
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('Choose a spreadsheet smaller than 5 MB.');
      const XLSX = await import('xlsx');
      const book = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: true });
      rows = submissionRowsFromSheet(XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { header: 1, defval: '', raw: true }));
      currentPage = 0; notice = t('{count} lots loaded. Review the grid before saving.', { count: rows.length });
    } catch (err) { problem = t(err.message); }
    finally { importing = false; event.target.value = ''; }
  }
  function template() {
    const text = '\uFEFFtitle,description,condition,category,startingBid,bidIncrement\r\nExample Judaica item,Describe the item,Describe visible wear,Judaica,25,5\r\n';
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = 'pumbi-seller-lots-template.csv'; a.click(); URL.revokeObjectURL(url);
  }
  function remove(index) { rows = rows.filter((_, i) => i !== index); currentPage = Math.min(currentPage, Math.max(0, Math.ceil(rows.length / 20) - 1)); errors = []; }
  async function save() {
    if (saving || importing) return;
    saving = true; problem = ''; notice = ''; errors = [];
    try {
      const meaningful = rows.map((row, index) => ({ row, index })).filter(item => submissionRowHasContent(item.row));
      if (!meaningful.length) throw new Error('Add some lot details before saving.');
      const [kind, id] = opportunity.split(':');
      const response = await fetch('/api/lot-submissions/bulk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rows: meaningful.map(item => item.row), auctionId: kind === 'auction' ? id : null, auctionSeriesId: kind === 'series' ? id : null }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) { errors = (result.errors || []).map(item => ({ ...item, row: meaningful[item.row - 1].index + 1 })); throw new Error(result.message || 'Could not save the drafts.'); }
      created = result.submissions; notice = t('{count} drafts saved. Review each draft before submitting.', { count: created.length }); rows = [emptySubmissionRow()]; currentPage = 0;
    } catch (err) { problem = t(err.message); } finally { saving = false; }
  }
</script>
<svelte:head><title>{t('Bulk seller lots | Pumbi')}</title></svelte:head>
<main class="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
  <a href="/dashboard/sell" class="pumbi-link">{t('← Seller workspace')}</a>
  <header><p class="pumbi-eyebrow">{t('Seller workspace')}</p><h1 class="mt-2 text-3xl">{t('Bulk CSV / Grid')}</h1><p class="mt-3 text-sm text-[var(--pumbi-ink-soft)]">{t('Import up to 100 lots or enter them in the grid. Save drafts now; add photos and submit each draft from the seller workspace.')}</p></header>
  {#if problem}<div role="alert" class="border border-red-200 bg-red-50 p-4 text-sm text-red-800">{problem}{#if errors.length}<ul class="mt-2 list-inside list-disc">{#each errors as item}<li>{t('Row {row}: {message}', { row: item.row, message: t(item.message) })}</li>{/each}</ul>{/if}</div>{/if}
  {#if notice}<p role="status" class="border border-green-200 bg-green-50 p-4 text-sm text-green-900">{notice}</p>{/if}
  <section class="pumbi-panel space-y-4 p-5">
    <div class="flex flex-wrap items-end gap-4"><label class="block text-sm font-semibold">{t('Upload CSV or Excel')}<input class="mt-2 block max-w-full text-sm" type="file" accept=".csv,.xlsx,.xls" onchange={importFile} disabled={saving || importing} /></label><button type="button" class="pumbi-btn-secondary" onclick={template}>{t('Download CSV template')}</button></div>
    <label class="block max-w-xl text-sm font-semibold">{t('Public auction (optional for drafts)')}<select class="mt-2 w-full rounded-sm border-[var(--pumbi-line)]" bind:value={opportunity} disabled={saving}><option value="">{t('Choose later')}</option>{#each data.opportunities.series as series}<option value={`series:${series.id}`}>{series.name}</option>{/each}{#each data.opportunities.auctions as auction}<option value={`auction:${auction.id}`}>{auction.title}</option>{/each}</select></label>
    <form onsubmit={event => { event.preventDefault(); save(); }}>
      <div class="overflow-x-auto"><table class="w-full min-w-[1050px] text-start text-sm"><thead><tr><th class="p-2">#</th>{#each SUBMISSION_COLUMNS as key}<th class="p-2">{t(labels[key])}</th>{/each}<th class="p-2">{t('Actions')}</th></tr></thead><tbody>{#each visible as row, index}<tr class:bg-red-50={errors.some(item => item.row === currentPage * 20 + index + 1)}><td class="p-2">{currentPage * 20 + index + 1}</td>{#each SUBMISSION_COLUMNS as key}<td class="p-1">{#if key === 'description' || key === 'condition'}<textarea rows="2" class="w-full min-w-44 rounded-sm border-[var(--pumbi-line)]" aria-label={t('Row {row} {field}', { row: currentPage * 20 + index + 1, field: t(labels[key]) })} bind:value={row[key]} disabled={saving}></textarea>{:else}<input class="w-full min-w-32 rounded-sm border-[var(--pumbi-line)]" type={key.startsWith('requested') ? 'number' : 'text'} min="0" step="0.01" aria-label={t('Row {row} {field}', { row: currentPage * 20 + index + 1, field: t(labels[key]) })} bind:value={row[key]} disabled={saving} />{/if}</td>{/each}<td class="p-2"><button type="button" onclick={() => remove(currentPage * 20 + index)} disabled={saving} class="text-red-700">{t('Remove')}</button></td></tr>{/each}</tbody></table></div>
      <div class="mt-4 flex flex-wrap items-center justify-between gap-3"><button type="button" class="pumbi-btn-secondary" disabled={saving || rows.length >= MAX_SUBMISSION_ROWS} onclick={() => { rows = [...rows, emptySubmissionRow()]; currentPage = Math.floor((rows.length - 1) / 20); }}>{t('Add row')}</button><div class="flex items-center gap-3"><button type="button" disabled={currentPage === 0} onclick={() => currentPage--}>{t('Previous')}</button><span>{currentPage + 1} / {pages}</span><button type="button" disabled={currentPage + 1 >= pages} onclick={() => currentPage++}>{t('Next')}</button></div><button class="pumbi-btn" disabled={saving || importing}>{saving ? t('Saving…') : t('Save drafts')}</button></div>
    </form>
  </section>
  {#if created.length}<section class="pumbi-panel p-5"><h2 class="text-xl">{t('Saved drafts')}</h2><ul class="mt-3 space-y-2">{#each created as draft}<li><a class="pumbi-link" href={`/dashboard/sell?draft=${encodeURIComponent(draft.id)}`}>{draft.title || t('Untitled draft')} · {t('Review draft →')}</a></li>{/each}</ul></section>{/if}
</main>
