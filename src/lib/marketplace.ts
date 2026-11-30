import { minutesLabel, rentalName, type StoreCatalog, type PublicStoreListing } from './public-store.ts';

export type MarketKind = 'product' | 'lesson' | 'package' | 'rental';
export type MarketItem = { key: string; anchor: string; kind: MarketKind; name: string; detail: string; cents: number; from: boolean; store: string; slug: string; cities: string[]; inquiryOnly: boolean };
export const MARKET_LABELS: Record<MarketKind,string> = { product: 'Produtos', lesson: 'Aulas', package: 'Pacotes', rental: 'Aluguel' };
export function flattenMarketplace(sources: { listing: PublicStoreListing; catalog: StoreCatalog }[]): MarketItem[] {
  const items: MarketItem[] = [];
  for (const { listing, catalog } of sources) {
    if (catalog.store.slug !== listing.slug) continue;
    const base = { store: listing.name, slug: listing.slug, cities: listing.cities, inquiryOnly: !catalog.store.whatsapp };
    const citiesFor = (unitIds: string[]) => [...new Set(catalog.units.filter(u => unitIds.includes(u.id)).map(u => u.city))];
    for (const p of catalog.products) {
      if (!p.units.some(u => u.available)) continue;
      items.push({ ...base, cities: citiesFor(p.units.filter(u => u.available).map(u => u.unit_id)), key: listing.slug + ':product:' + p.id, anchor: 'product-' + p.id, kind: 'product', name: p.name, detail: p.category ?? 'Produto', cents: p.price_cents, from: false });
    }
    for (const s of catalog.services) {
      if (!s.units.length) continue;
      if (!base.inquiryOnly && !s.units.some(u => u.instructors.length)) continue;
      const units = base.inquiryOnly ? s.units : s.units.filter(u => u.instructors.length);
      const cents = Math.min(...units.map(u => u.price_cents));
      items.push({ ...base, cities: citiesFor(units.map(u => u.unit_id)), key: listing.slug + ':lesson:' + s.id, anchor: 'lesson-' + s.id, kind: 'lesson', name: s.name, detail: minutesLabel(s.minutes), cents, from: units.some(u => u.price_cents !== cents) });
    }
    for (const p of catalog.packages ?? []) {
      items.push({ ...base, key: listing.slug + ':package:' + p.id, anchor: 'package-' + p.id, kind: 'package', name: p.name, detail: p.lessons + ' aulas · ' + p.valid_days + ' dias de validade', cents: p.price_cents, from: false, inquiryOnly: true });
    }
    for (const r of catalog.rentals) {
      if (!r.units.some(u => u.available > 0)) continue;
      items.push({ ...base, cities: citiesFor(r.units.filter(u => u.available > 0).map(u => u.unit_id)), key: listing.slug + ':rental:' + r.type, anchor: 'rental-' + r.type, kind: 'rental', name: rentalName(r.type), detail: 'Aluguel de equipamento', cents: r.cents_per_hour, from: false });
    }
  }
  return items;
}
const normalized = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
export function filterMarketplace(items: MarketItem[], query: string, category: MarketKind | 'all', city: string, sort: string) {
  const terms = normalized(query.trim()).split(/\s+/).filter(Boolean);
  const list = items.filter(item => (category === 'all' || item.kind === category) && (!city || item.cities.includes(city))
    && terms.every(term => normalized([item.name,item.detail,item.store,...item.cities,MARKET_LABELS[item.kind]].join(' ')).includes(term)));
  if (sort === 'price-asc') list.sort((a,b)=>a.cents-b.cents || a.name.localeCompare(b.name,'pt-BR'));
  else if (sort === 'price-desc') list.sort((a,b)=>b.cents-a.cents || a.name.localeCompare(b.name,'pt-BR'));
  else list.sort((a,b)=>a.name.localeCompare(b.name,'pt-BR') || a.key.localeCompare(b.key));
  return list;
}
