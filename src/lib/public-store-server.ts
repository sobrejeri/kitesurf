import 'server-only';
import { businessPublicStoreEnabled } from '@/lib/business/public-store-feature';

import { z } from 'zod';

import type { PublicOrder, StoreCatalog, PublicStoreListing, MyOrder } from '@/lib/public-store';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const Slug = z.string().regex(/^[a-z0-9-]{3,40}$/);

/** Leitura no servidor para as páginas. Falha vira null (a página mostra "não encontrado"). */
export async function readCatalog(slug: string): Promise<StoreCatalog | null> {
  if (!businessPublicStoreEnabled()) return null;
  if (!Slug.safeParse(slug).success) return null;
  const db = await createSupabaseServerClient('aluno');
  const { data, error } = await db.rpc('public_store_catalog', { p_slug: slug });
  return error ? null : (data as StoreCatalog);
}
export async function readOrder(number: string, token: string | null): Promise<PublicOrder | null> {
  if (!businessPublicStoreEnabled()) return null;
  const db = await createSupabaseServerClient('aluno');
  const { data, error } = await db.rpc('get_public_order', { p_number: number, p_token: token });
  return error ? null : (data as PublicOrder);
}

export async function readStoreList(): Promise<PublicStoreListing[]> {
  if (!businessPublicStoreEnabled()) return [];
  const db = await createSupabaseServerClient('aluno');
  const { data } = await db.rpc('public_store_list');
  return (data as PublicStoreListing[] | null) ?? [];
}
export async function readMyOrders(): Promise<MyOrder[]> {
  if (!businessPublicStoreEnabled()) return [];
  const db = await createSupabaseServerClient('aluno');
  const { data } = await db.rpc('my_orders');
  return (data as MyOrder[] | null) ?? [];
}

/** Read only the public catalog RPCs, in bounded batches; report partial failures visibly. */
export async function readMarketplace() {
  const stores: PublicStoreListing[] = [];
  const sources: { listing: PublicStoreListing; catalog: StoreCatalog }[] = [];
  let incomplete = false;
  if (!businessPublicStoreEnabled()) return { stores, sources, incomplete };
  let db: Awaited<ReturnType<typeof createSupabaseServerClient>>;
  try { db = await createSupabaseServerClient('aluno'); }
  catch { return { stores, sources, incomplete: true }; }
  // Paginate the public directory to avoid PostgREST silently truncating the marketplace.
  const pageSize = 100;
  const seen = new Set<string>();
  for (let offset = 0; ; offset += pageSize) {
    try {
      const { data, error } = await db.rpc('public_store_list').order('slug', { ascending: true }).range(offset, offset + pageSize - 1);
      if (error || !Array.isArray(data)) { incomplete = true; break; }
      const page = data as PublicStoreListing[];
      const fresh = page.filter(s => Slug.safeParse(s.slug).success && !seen.has(s.slug));
      if (fresh.length !== page.length) incomplete = true;
      for (const entry of fresh) { seen.add(entry.slug); stores.push(entry); }
      if (page.length < pageSize || fresh.length === 0) break;
    } catch { incomplete = true; break; }
  }
  for (let i = 0; i < stores.length; i += 8) {
    const batch = await Promise.allSettled(stores.slice(i, i + 8).map(async listing => {
      const { data, error } = await db.rpc('public_store_catalog', { p_slug: listing.slug });
      if (error || !data) throw new Error('Catalog unavailable');
      return { listing, catalog: data as StoreCatalog };
    }));
    for (const entry of batch) {
      if (entry.status === 'fulfilled') sources.push(entry.value);
      else incomplete = true;
    }
  }
  return { stores, sources, incomplete };
}
