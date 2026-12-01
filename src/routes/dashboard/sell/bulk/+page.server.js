import { redirect } from '@sveltejs/kit';
import { requireCurrentUser, getPublicOpportunities, getSubmissionCategories } from '$lib/server/seller-submissions.js';
export async function load({ locals }) {
  try { await requireCurrentUser(locals); }
  catch (err) { if (err.status === 401) throw redirect(302, '/auth/login?redirect=%2Fdashboard%2Fsell%2Fbulk'); throw err; }
  const [opportunities, categories] = await Promise.all([getPublicOpportunities(), getSubmissionCategories()]);
  return { opportunities, categories };
}
