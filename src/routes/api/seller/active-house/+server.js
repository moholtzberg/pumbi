import { error, json } from '@sveltejs/kit';
import { sellerHouseChoices, rememberSellerHouse } from '$lib/server/sellerHouseContext.js';
export async function POST({ locals, request, cookies, url }) {
  const { user, houses } = await sellerHouseChoices(await locals.auth?.());
  if (!user) throw error(401, 'Authentication required');
  const body = await request.json().catch(() => { throw error(400, 'Request body must be valid JSON'); });
  if (typeof body?.auctionHouseId !== 'string') throw error(400, 'Choose an auction house');
  const house = houses.find(item => item.id === body.auctionHouseId);
  if (!house) throw error(403, 'You do not have permission to switch to this auction house');
  rememberSellerHouse(cookies, user.id, house.id, url);
  return json({ auctionHouseId: house.id }, { headers: { 'cache-control': 'private, no-store' } });
}
