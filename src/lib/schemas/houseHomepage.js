import { z } from 'zod';
export const homepageSections = ['content', 'featuredAuctions', 'featuredLots', 'catalog'];
const copy = max => z.string().trim().max(max).default('');
export const houseHomepageSchema = z.object({
  heading: copy(160), subheading: copy(300), introduction: copy(5000),
  bannerUrl: z.string().trim().max(2048).refine(value => !value || /^https:\/\//i.test(value) && (() => { try { return Boolean(new URL(value).hostname); } catch { return false; } })(), 'Use an HTTPS image URL.').default(''),
  heroLayout: z.enum(['classic', 'centered', 'banner']).default('classic'),
  catalogLayout: z.enum(['grid', 'list']).default('grid'),
  defaultAuctionFilter: z.enum(['current', 'past', 'all']).default('current'),
  showContact: z.boolean().default(true),
  featuredAuctionsHeading: copy(160), featuredLotsHeading: copy(160), catalogHeading: copy(160),
  featuredAuctionIds: z.array(z.string().min(1).max(100)).max(6).default([]),
  featuredLotIds: z.array(z.string().min(1).max(100)).max(12).default([]),
  sectionOrder: z.array(z.enum(homepageSections)).length(4).refine(value => new Set(value).size === 4, 'Include each homepage section once.').default(homepageSections),
  contentSections: z.array(z.object({ title: copy(160), body: copy(5000), enabled: z.boolean().default(true) })).max(6).default([])
});
export const defaultHouseHomepage = () => houseHomepageSchema.parse({});
export function readHouseHomepage(value) {
  const parsed = houseHomepageSchema.safeParse(value);
  return parsed.success ? parsed.data : defaultHouseHomepage();
}
