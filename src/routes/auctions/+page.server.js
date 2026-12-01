import { loadAuctionDirectory } from '$lib/server/auctionDirectory.js';
export const load = ({ url }) => loadAuctionDirectory(url);
