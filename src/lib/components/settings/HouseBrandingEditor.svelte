<script>
  import { onMount, onDestroy } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import { page } from '$app/stores';
  import { translate } from '$lib/i18n.js';
  import { houseSlugProblem, normalizeHouseSlug, publicHousePath } from '$lib/utils/houseSlugs.js';
  import { prepareUploadImage } from '$lib/utils/imageUpload.js';
  let { house } = $props();
  const t = (text, values) => translate($page.data.locale || 'en', text, values);
  let slug = $state(house.slug || ''), savedSlug = $state(house.slug || ''), preview = $state(null), pendingFile = $state(null), localPreview = $state(null), removeLogo = $state(false);
  let loading = $state(true), loaded = $state(false), saving = $state(false), failure = $state(''), notice = $state('');
  let fileInput;
  let slugProblem = $derived(houseSlugProblem(normalizeHouseSlug(slug)));
  async function load() {
    loading = true; failure = '';
    try {
      const response = await fetch(`/api/auction-houses/${house.id}/branding`);
      const result = await response.json(); if (!response.ok) throw new Error(result.message || 'Unable to load house branding.');
      slug = result.slug; savedSlug = result.slug; preview = result.logoPreviewUrl; loaded = true;
    } catch (err) { failure = err.message; } finally { loading = false; }
  }
  function clearLocal() { if (localPreview) URL.revokeObjectURL(localPreview); localPreview = null; pendingFile = null; if (fileInput) fileInput.value = ''; }
  function chooseFile(event) {
    const file = event.currentTarget.files?.[0];
    clearLocal(); notice = ''; failure = '';
    if (!file) return;
    pendingFile = file; localPreview = URL.createObjectURL(file); removeLogo = false;
  }
  async function save(event) {
    event.preventDefault(); if (saving || slugProblem) return;
    saving = true; failure = ''; notice = '';
    try {
      const form = new FormData(); form.set('slug', slug); form.set('removeLogo', String(removeLogo));
      if (pendingFile) form.set('logo', await prepareUploadImage(pendingFile));
      const response = await fetch(`/api/auction-houses/${house.id}/branding`, { method: 'PATCH', body: form });
      const result = await response.json(); if (!response.ok) throw new Error(result.message || 'Unable to save house branding.');
      slug = result.branding.slug; savedSlug = result.branding.slug; preview = result.branding.logoPreviewUrl; clearLocal(); removeLogo = false;
      notice = t('Logo and public address saved.');
      await invalidateAll();
    } catch (err) { failure = err.message; } finally { saving = false; }
  }
  onMount(load);
  onDestroy(clearLocal);
</script>
{#if failure}<p role="alert" class="mb-4 border border-red-200 bg-red-50 p-3 text-sm text-red-800">{t(failure)}</p>{/if}
{#if notice}<p role="status" class="mb-4 border border-green-200 bg-green-50 p-3 text-sm text-green-900">{notice}</p>{/if}
{#if loading}<p>{t('Loading house branding…')}</p>{:else if !loaded}<button type="button" class="pumbi-btn-secondary" onclick={load}>{t('Retry loading')}</button>{:else}
  <form onsubmit={save}>
    <fieldset disabled={saving} class="space-y-6">
      <div class="flex flex-wrap items-start gap-6"><div class="grid h-32 w-32 place-items-center border border-[var(--pumbi-line)] bg-white">{#if !removeLogo && (localPreview || preview)}<img src={localPreview || preview} alt={t('Auction house logo')} class="h-full w-full object-contain p-2" />{:else}<span class="text-sm text-[var(--pumbi-ink-soft)]">{t('No logo')}</span>{/if}</div>
        <div class="min-w-0 flex-1"><label><span>{t('Upload auction house logo')}</span><input bind:this={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onchange={chooseFile} /><small>{t('Choose a JPEG, PNG, WebP or GIF image. Logo changes apply after saving.')}</small></label><div class="mt-3 flex flex-wrap gap-4">{#if preview || localPreview}<button type="button" class="settings-remove" onclick={() => { clearLocal(); removeLogo = true; }}>{t('Remove logo')}</button>{/if}{#if pendingFile || removeLogo}<button type="button" class="pumbi-link" onclick={() => { clearLocal(); removeLogo = false; }}>{t('Cancel logo change')}</button>{/if}</div></div>
      </div>
      <label><span>{t('Public address slug')}</span><input bind:value={slug} maxlength="50" required autocomplete="off" spellcheck="false" dir="ltr" /><small>{t('Use 3–50 lowercase letters, numbers and hyphens. This is the last part of your public house address.')}</small>{#if slugProblem}<small class="text-red-800">{t(slugProblem)}</small>{:else}<small dir="ltr">{publicHousePath(slug)}</small>{/if}</label>
      <p class="settings-help">{t('Changing the slug changes your public URL. Existing links using the old slug will stop working.')}</p>
      <div class="flex flex-wrap items-center gap-4"><button class="pumbi-btn" disabled={saving || Boolean(slugProblem)}>{saving ? t('Saving…') : t('Save logo and address')}</button>{#if house.isActive && house.onboardingStatus === 'APPROVED'}<a class="pumbi-link" href={publicHousePath(savedSlug)} target="_blank" rel="noreferrer">{t('Open public page ↗')}</a>{/if}</div>
    </fieldset>
  </form>
{/if}
