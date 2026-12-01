import { error, json } from '@sveltejs/kit';
import prisma from '$lib/prisma.js';
import { HOUSE_PERMISSIONS, requireAuthenticatedUser, requireAuctionHousePermission } from '$lib/server/authorization.js';
import { normalizeHouseSlug, houseSlugProblem } from '$lib/utils/houseSlugs.js';
import { readUploadImage } from '$lib/server/uploadImages.js';
import { uploadFile, deleteFile } from '$lib/services/cloudStorage.js';
import { convertToPresignedUrl } from '$lib/utils/s3Presigned.js';
const select = { id: true, name: true, slug: true, logoUrl: true };
async function access(locals, id, permission) {
  const user = await requireAuthenticatedUser(locals);
  await requireAuctionHousePermission(user, id, permission);
}
async function present(house) {
  let logoPreviewUrl = null;
  if (house.logoUrl) { try { logoPreviewUrl = await convertToPresignedUrl(house.logoUrl); } catch { /* Saving does not depend on preview availability. */ } }
  return { id: house.id, name: house.name, slug: house.slug, logoUrl: house.logoUrl, logoPreviewUrl };
}
export async function GET({ params, locals }) {
  await access(locals, params.id, HOUSE_PERMISSIONS.VIEW);
  const house = await prisma.auctionHouse.findUnique({ where: { id: params.id }, select });
  if (!house) throw error(404, 'Auction house not found');
  return json(await present(house), { headers: { 'cache-control': 'private, no-store' } });
}
export async function PATCH({ params, locals, request }) {
  await access(locals, params.id, HOUSE_PERMISSIONS.MANAGE_COMPANY);
  const form = await request.formData().catch(() => { throw error(400, 'Upload a valid branding form.'); });
  const slug = normalizeHouseSlug(form.get('slug'));
  const problem = houseSlugProblem(slug);
  if (problem) throw error(400, problem);
  const file = form.get('logo');
  if (file && (typeof file === 'string' || !file.size)) throw error(400, 'Choose an image to upload');
  const input = file ? await readUploadImage(file) : null;
  const removeLogo = form.get('removeLogo') === 'true';
  if (file && removeLogo) throw error(400, 'Choose either a new logo or remove the existing logo.');
  let uploaded = null, updated;
  const folder = `auction-house-logos/${params.id}`;
  try {
    updated = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM auction_houses WHERE id = ${params.id} FOR UPDATE`;
      const current = await tx.auctionHouse.findUnique({ where: { id: params.id }, select });
      if (!current) throw error(404, 'Auction house not found');
      const duplicate = await tx.auctionHouse.findFirst({ where: { id: { not: params.id }, slug: { equals: slug, mode: 'insensitive' } }, select: { id: true } });
      if (duplicate) throw error(409, 'This auction house address is already in use.');
      if (input) uploaded = await uploadFile(input.buffer, `logo.${input.extension}`, folder, input.mime);
      return tx.auctionHouse.update({ where: { id: params.id }, data: { slug, ...(uploaded ? { logoUrl: uploaded.url || uploaded.key } : removeLogo ? { logoUrl: null } : {}) }, select });
    }, { timeout: 30000 });
  } catch (err) {
    if (uploaded?.key) { try { await deleteFile(uploaded.key, folder); } catch { /* Preserve the original error. */ } }
    if (err.code === 'P2002') throw error(409, 'This auction house address is already in use.');
    throw err;
  }
  return json({ branding: await present(updated) }, { headers: { 'cache-control': 'private, no-store' } });
}
