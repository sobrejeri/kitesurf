import Link from 'next/link';
import { notFound } from 'next/navigation';

import { readCatalog } from '@/lib/public-store-server';
import { brl, minutesLabel, rentalName, type StoreCatalog } from '@/lib/public-store';

import { StoreClient } from './store-client';

function CatalogPreview({ catalog }: { catalog: StoreCatalog }) {
  const unitName = new Map(catalog.units.map(unit => [unit.id, unit.name]));
  return (
    <>
      <p className="lead">Vitrine somente para consulta.</p>
      {catalog.services.length > 0 && <section className="store-section"><h2>Aulas</h2><div className="store-grid">
      {catalog.services.map(service => (
        <article className="card" id={`lesson-${service.id}`} key={service.id}>
          <h3>{service.name} · {minutesLabel(service.minutes)}</h3>
          {service.description && <p className="muted">{service.description}</p>}
          {service.units.map(unit => <div className="row" key={unit.unit_id}>
            <span>{unitName.get(unit.unit_id)}</span><span className="price">{brl(unit.price_cents)}</span>
          </div>)}
        </article>
      ))}</div></section>}
      {catalog.products.length > 0 && <section className="store-section"><h2>Produtos</h2><div className="store-grid">
      {catalog.products.map(product => <article className="card" id={`product-${product.id}`} key={product.id}>
        <div className="row"><h3>{product.name}</h3><span className="price">{brl(product.price_cents)}</span></div>
        {product.category && <p className="muted">{product.category}</p>}
      </article>)}</div></section>}
      {catalog.rentals.length > 0 && <section className="store-section"><h2>Aluguel</h2><div className="store-grid">
      {catalog.rentals.map(rental => <article className="card" id={`rental-${rental.type}`} key={rental.type}>
        <div className="row"><h3>{rentalName(rental.type)}</h3><span className="price">{brl(rental.cents_per_hour)} / hora</span></div>
      </article>)}</div></section>}
    </>
  );
}

function CatalogPackages({ catalog }: { catalog: StoreCatalog }) {
  const packages = catalog.packages ?? [];
  if (packages.length === 0) return null;
  return (
    <section className="store-section">
      <h2>Pacotes de aulas</h2><div className="store-grid">
      {packages.map(pack => (
        <article className="card" id={`package-${pack.id}`} key={pack.id}>
          <div className="row"><h3>{pack.name}</h3><span className="price">{brl(pack.price_cents)}</span></div>
          <p className="muted">{pack.service_name} · {pack.lessons} aulas · Validade de {pack.valid_days} dias</p>
          <p className="muted">{catalog.store.whatsapp ? 'Consulte a escola para contratar este pacote. Ainda não disponível no carrinho.' : 'Somente para consulta.'}</p>
        </article>
      ))}</div>
    </section>
  );
}

export const dynamic = 'force-dynamic';

export default async function StorePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const catalog = await readCatalog(slug);
  if (!catalog) notFound();
  return (
    <div className="storefront" data-accent={catalog.store.accent ?? 'azul'}>
      <Link href="/escola" className="back">← Voltar ao marketplace</Link>
      <header className="store-header">
        <span className="eyebrow">Loja parceira VentoKite</span>
        <h1>{catalog.store.name}</h1>
        {catalog.store.slogan && <p className="lead">{catalog.store.slogan}</p>}
        <div className="store-location">{[...new Set(catalog.units.map(unit=>unit.city))].map(city=><span key={city}>{city}</span>)}<span>·</span><span>{catalog.products.length} {catalog.products.length===1?'produto':'produtos'}</span></div>
      </header>
      {catalog.store.whatsapp ? <StoreClient catalog={catalog} /> : <CatalogPreview catalog={catalog} />}
      <CatalogPackages catalog={catalog} />
    </div>
  );
}
