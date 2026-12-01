import { error } from '@sveltejs/kit';
export const featuredAuctionStatuses = ['LIVE', 'UPCOMING', 'ENDED'];
export async function validateHomepageSelections(tx, houseId, homepage) {
  const auctions = [...new Set(homepage.featuredAuctionIds)], lots = [...new Set(homepage.featuredLotIds)];
  if (auctions.length && await tx.auction.count({ where: { id: { in: auctions }, auctionHouseId: houseId, status: { in: featuredAuctionStatuses } } }) !== auctions.length) throw error(400, 'Featured auctions must belong to this house and be live, upcoming or ended.');
  if (lots.length && await tx.lot.count({ where: { id: { in: lots }, isReady: true, status: { not: 'WITHDRAWN' }, auction: { auctionHouseId: houseId, status: { in: featuredAuctionStatuses } } } }) !== lots.length) throw error(400, 'Featured lots must be published lots belonging to this house.');
}
