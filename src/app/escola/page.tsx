import { readMarketplace } from '@/lib/public-store-server';
import { flattenMarketplace } from '@/lib/marketplace';
import { MarketplaceClient } from './marketplace-client';

export const dynamic = 'force-dynamic';

export default async function EscolasPage() {
  const { stores, sources, incomplete } = await readMarketplace();
  return <MarketplaceClient items={flattenMarketplace(sources)} stores={stores.map(({slug,name,slogan,cities})=>({slug,name,slogan,cities,accent:null}))} incomplete={incomplete}/>;
}
