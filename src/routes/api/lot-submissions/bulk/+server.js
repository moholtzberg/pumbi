import { error, json } from '@sveltejs/kit';
import prisma from '$lib/prisma.js';
import { requireCurrentUser, readSubmissionInput, validateDraftTarget } from '$lib/server/seller-submissions.js';
import { MAX_SUBMISSION_ROWS, submissionRowHasContent } from '$lib/utils/submissionCsv.js';
export async function POST({ request, locals }) {
  const user = await requireCurrentUser(locals);
  const body = await request.json().catch(() => { throw error(400, 'Request body must be valid JSON'); });
  if (!Array.isArray(body?.rows) || !body.rows.length || body.rows.length > MAX_SUBMISSION_ROWS) throw error(400, 'Provide between 1 and 100 lots.');
  const target = readSubmissionInput({ auctionId: body.auctionId ?? null, auctionSeriesId: body.auctionSeriesId ?? null });
  await validateDraftTarget(target);
  const failures = [];
  const rows = body.rows.map((row, index) => {
    try {
      if (!row || typeof row !== 'object' || Array.isArray(row) || !submissionRowHasContent(row)) throw error(400, 'Add some lot details before saving.');
      return readSubmissionInput({ ...row, auctionId: target.auctionId, auctionSeriesId: target.auctionSeriesId });
    } catch (err) { failures.push({ row: index + 1, message: err.body?.message || 'Invalid lot details' }); return null; }
  });
  if (failures.length) return json({ message: 'Check the highlighted rows.', errors: failures }, { status: 400 });
  const submissions = await prisma.$transaction(async tx => {
    const profile = await tx.sellerProfile.upsert({ where: { userId: user.id }, create: { userId: user.id }, update: {}, select: { id: true } });
    return tx.lotSubmission.createManyAndReturn({ data: rows.map(row => ({ ...row, sellerProfileId: profile.id, status: 'DRAFT' })), select: { id: true, title: true } });
  });
  return json({ submissions }, { status: 201 });
}
