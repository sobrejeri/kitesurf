'use client';

import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import { Icon, type IconName } from '@/components/icon';
import { brl, type PublicStoreListing } from '@/lib/public-store';
import { filterMarketplace, MARKET_LABELS, type MarketItem, type MarketKind } from '@/lib/marketplace';

const groups: { value: MarketKind | 'all' | 'stores'; label: string; icon: IconName }[] = [
  { value: 'all', label: 'Tudo', icon: 'grid' },
  { value: 'product', label: 'Produtos', icon: 'image' },
  { value: 'lesson', label: 'Aulas', icon: 'kite' },
  { value: 'package', label: 'Pacotes', icon: 'book' },
  { value: 'rental', label: 'Aluguel', icon: 'waves' },
  { value: 'stores', label: 'Lojas', icon: 'globe' },
];
const symbols: Record<MarketKind,IconName> = { product: 'image', lesson: 'kite', package: 'book', rental: 'waves' };
const PAGE_SIZE = 24;

function OfferCard({ item }: { item: MarketItem }) {
  return (
    <article className="market-card market-offer-card">
            <Link className="market-item-link" href={'/escola/'+encodeURIComponent(item.slug)+'#'+encodeURIComponent(item.anchor)}>
              <div className={'market-art kind-'+item.kind}><Icon name={symbols[item.kind]}/><span>Foto não cadastrada</span><span className="offer-kind">{MARKET_LABELS[item.kind]}</span></div>
              <div className="market-card-body"><h3>{item.name}</h3><p>{item.detail}</p><div className="market-price-block"><span className="market-price-prefix">{item.from ? 'A partir de' : '\u00a0'}</span><div className="market-price">{brl(item.cents)}{item.kind==='rental' && <small> /h</small>}</div></div><span className="market-consult">{item.inquiryOnly ? 'Somente consulta' : '\u00a0'}</span></div>
            </Link>
            <Link className="market-seller" href={'/escola/'+encodeURIComponent(item.slug)}><span><strong>{item.store}</strong><small>{item.cities.join(' · ')}</small></span><Icon name="chevron"/></Link>
          </article>
  );
}

const shelves: { kind: MarketKind; title: string }[] = [
  { kind: 'product', title: 'Produtos e acessórios' },
  { kind: 'rental', title: 'Equipamentos para alugar' },
  { kind: 'lesson', title: 'Aulas de kitesurf' },
  { kind: 'package', title: 'Pacotes de aulas' },
];

function OfferShelf({ title, offers, onViewAll }: { title: string; offers: MarketItem[]; onViewAll: () => void }) {
  const rail = useRef<HTMLDivElement>(null);
  const move = (direction: number) => {
    const node = rail.current;
    if (node) node.scrollBy({ left: direction * node.clientWidth * 0.85, behavior: 'smooth' });
  };
  return <section className={`market-shelf ${offers.length <= 3 ? 'market-shelf-compact' : 'market-shelf-wide'}`} aria-label={title}>
    <div className="market-shelf-head"><div className="shelf-heading"><h2>{title}</h2><span>{offers.length} {offers.length === 1 ? 'oferta' : 'ofertas'}</span></div><button type="button" onClick={onViewAll}>Ver todos <Icon name="chevron"/></button></div>
    <div className="market-rail-frame">
      <div className={`market-rail ${offers.length <= 3 ? 'market-rail-compact' : ''}`} ref={rail} tabIndex={0} role="group" aria-label={'Ofertas de '+title.toLocaleLowerCase('pt-BR')}>
        {offers.slice(0,12).map(item=><OfferCard key={item.key} item={item}/>)}
      </div>
      {offers.length > 3 && <div className="market-rail-controls">
        <button type="button" aria-label={'Ofertas anteriores: '+title} onClick={()=>move(-1)}><Icon name="back"/></button>
        <button type="button" aria-label={'Próximas ofertas: '+title} onClick={()=>move(1)}><Icon name="chevron"/></button>
      </div>}
    </div>
  </section>;
}

export function MarketplaceClient({ items, stores, incomplete }: { items: MarketItem[]; stores: PublicStoreListing[]; incomplete: boolean }) {
  const [category, setCategory] = useState<MarketKind | 'all' | 'stores'>('all');
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');
  const [sort, setSort] = useState('name');
  const [visible, setVisible] = useState(PAGE_SIZE);
  const cities = useMemo(() => [...new Set(stores.flatMap(s => s.cities))].sort((a,b) => a.localeCompare(b,'pt-BR')), [stores]);
  const results = useMemo(() => filterMarketplace(items, query, category === 'stores' ? 'all' : category, city, sort), [items,query,category,city,sort]);
  const normalized = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
  const storeResults = stores.filter(s => (!city || s.cities.includes(city)) && normalized([s.name,s.slogan ?? '',...s.cities].join(' ')).includes(normalized(query.trim())));
  const isStores = category === 'stores';
  const count = isStores ? storeResults.length : results.length;
  const browseShelves = category === 'all' && !query.trim() && !city && sort === 'name';
  return (
    <div className="marketplace">
      <header className="market-hero">
        <div className="market-top"><Link href="/aluno/inicio" className="market-back"><Icon name="back" /> Voltar ao VentoKite</Link><span>VENTOKITE MARKETPLACE</span></div>
        <span className="market-overline">O MUNDO DO KITESURF EM UM SÓ LUGAR</span>
        <h1>Encontre seu próximo <em>equipamento.</em></h1>
        <p>Explore produtos, aulas e experiências de escolas parceiras.</p>
        <div className="market-search"><Icon name="search"/><input aria-label="Buscar no marketplace" placeholder="Buscar kite, prancha, aulas ou lojas…" value={query} onChange={e=>{setQuery(e.target.value);setVisible(PAGE_SIZE);}}/>{query && <button type="button" aria-label="Limpar busca" onClick={()=>{setQuery('');setVisible(PAGE_SIZE);}}><Icon name="close"/></button>}</div>
        <div className="market-summary"><span><Icon name="grid"/><strong>{items.length}</strong> ofertas</span><span><Icon name="globe"/><strong>{stores.length}</strong> {stores.length===1?'loja':'lojas'}</span><span><Icon name="pin"/><strong>{cities.length}</strong> {cities.length===1?'cidade':'cidades'}</span></div>
      </header>
      <div className="market-filter-panel">
      <nav className="market-tabs" aria-label="Categorias do marketplace">
        {groups.map(g=><button key={g.value} type="button" aria-pressed={category===g.value} onClick={()=>{setCategory(g.value);setVisible(PAGE_SIZE);}}><Icon name={g.icon}/><span>{g.label}</span></button>)}
      </nav>
      {incomplete && <p role="status" className="market-notice">Algumas lojas não puderam ser carregadas agora. Atualize a página para consultar novamente.</p>}
      <div className="market-toolbar">
        <div><h2>{isStores ? 'Lojas parceiras' : category === 'all' ? 'Explore todas as ofertas' : MARKET_LABELS[category]}</h2><p aria-live="polite">{count} {isStores ? (count===1?'loja':'lojas') : (count===1?'oferta':'ofertas')}</p></div>
        <div className="market-filters"><label>Cidade<select value={city} onChange={e=>{setCity(e.target.value);setVisible(PAGE_SIZE);}}><option value="">Todas as cidades</option>{cities.map(c=><option key={c}>{c}</option>)}</select></label>
        {!isStores && <label>Ordenar<select value={sort} onChange={e=>{setSort(e.target.value);setVisible(PAGE_SIZE);}}><option value="name">Nome (A–Z)</option><option value="price-asc">Menor preço</option><option value="price-desc">Maior preço</option></select></label>}</div>
      </div>
      </div>
      {count === 0 ? <div className="market-empty"><Icon name="search"/><h3>Nenhum resultado encontrado</h3><p>Experimente outra categoria ou altere a busca.</p><button className="btn ghost" type="button" onClick={()=>{setQuery('');setCity('');setCategory('all');setVisible(PAGE_SIZE);}}>Limpar filtros</button></div> :
        browseShelves ? <div className="market-shelves">
          {shelves.map(shelf => {
            const offers = results.filter(item => item.kind === shelf.kind);
            if (!offers.length) return null;
            return <OfferShelf key={shelf.kind} title={shelf.title} offers={offers} onViewAll={()=>{setCategory(shelf.kind);setVisible(PAGE_SIZE);}}/>;
          })}
        </div> :
        <div className="market-grid">
          {isStores ? storeResults.slice(0,visible).map(s=><article className="market-card market-store-card" key={s.slug}><Link className="market-item-link" href={'/escola/'+encodeURIComponent(s.slug)}><div className="market-art"><Icon name="globe"/><span>Loja parceira</span></div><div className="market-card-body"><h3>{s.name}</h3>{s.slogan && <p>{s.slogan}</p>}<p>{s.cities.join(' · ')}</p><span className="market-visit">Entrar na loja <Icon name="arrow"/></span></div></Link></article>) :
          results.slice(0,visible).map(item=><OfferCard key={item.key} item={item}/>)}
        </div>}
      {!browseShelves && visible < count && <button className="btn market-more" type="button" onClick={()=>setVisible(v=>v+PAGE_SIZE)}>Ver mais {isStores?'lojas':'ofertas'}</button>}
    </div>
  );
}
