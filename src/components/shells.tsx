'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { Icon, type IconName } from './icon';
import { OfficialLogo } from './official-logo';
import { MenuButton, MobileHeader, SheetAccount, TabBar, isActive, type SheetGroup, type SheetLink, type TabItem } from './mobile';
import { StudentBrand } from './student/sunset';
import { StudentProfileAvatar } from './student/profile-avatar';
import { StudentSwipePager } from './student/swipe-pager';
import { areaFromPath } from '@/lib/app-areas';
import { AREAS } from '@/lib/areas';

import { Avatar } from './ui';
import { studentSafeBackHref } from '@/lib/student-safe-back';

/**
 * Page frames for the four areas of the prototype.
 *
 * The student area is a mobile-first site with a header (and a bottom bar on
 * phones); the instructor, admin and affiliate areas are a workspace with a
 * sidebar. Showing a link here is presentation only — when the prototype gets
 * a backend, each route still has to be authorised on the server.
 */

export function Logo({ size = 'md' }: { size?: 'md' | 'sm' }) {
  return (
    <Link href="/" className="inline-flex min-h-11 min-w-0 items-center" aria-label="VentoKite — início">
      <OfficialLogo compact={size === 'sm'} />
    </Link>
  );
}

export interface TopBarViewer {
  name: string;
  role: 'student' | 'instructor' | 'admin' | 'partner';
}

/**
 * Desktop account bar. An admin can open every area; everyone else sees their
 * own. On phones the same choices live in each shell's "Mais" sheet. Showing a
 * link is presentation only — each page checks the role again.
 */
export function TopBar({ viewer, signOut }: { viewer: TopBarViewer | null; signOut: () => Promise<void> }) {
  const pathname = usePathname();
  const areas = viewer ? AREAS.filter((area) => viewer.role === 'admin' || area.role === viewer.role) : [];
  const app = areaFromPath(pathname);
  // The login screens are full-screen app screens of their own.
  if (pathname === '/entrar' || /^\/[a-z]+\/(entrar|criar-conta|recuperar|redefinir|verificacao)/.test(pathname)) return null;
  // Every app has its own shell with the account and the sign-out, so a second
  // bar would only repeat them.
  if (/^\/(aluno|instrutor|admin|afiliado)(\/|$)/.test(pathname)) return null;
  return (
    <div className="sticky top-0 z-40 hidden h-14 items-center justify-between gap-3 border-b border-line bg-chrome px-6 text-[12px] text-label lg:flex">
      {areas.length > 1 ? (
        <nav aria-label="Áreas" className="flex rounded-[13px] bg-sand p-1">
          {areas.map((area) => {
            const active = pathname.startsWith(area.prefix);
            return (
              <Link
                key={area.href}
                href={area.href}
                aria-current={active ? 'page' : undefined}
                className={`rounded-[10px] px-3 py-1.5 sm:px-4 ${active ? 'bg-brand font-[550] text-on-brand' : 'text-muted hover:text-brand'}`}
              >
                {area.label}
              </Link>
            );
          })}
        </nav>
      ) : (
        <Link href={areas[0]?.href ?? '/aluno/inicio'} className="flex items-center gap-2 font-[550]">
          <span className="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden="true" />
          Vento · aulas de kitesurf
        </Link>
      )}
      {viewer ? (
        <div className="flex items-center gap-3">
          <span className="hidden text-subtle sm:inline">{viewer.name}</span>
          <form action={signOut}>
            <button type="submit" className="rounded-full border border-line px-3 py-1.5 font-[550] text-brand hover:bg-brand-wash">
              Sair
            </button>
          </form>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <Link href={`/${app}/entrar`} className="rounded-full px-3 py-1.5 font-[550] text-brand">
            Entrar
          </Link>
          <Link href={app === 'admin' ? '/entrar' : `/${app}/criar-conta`} className="rounded-full bg-brand px-3 py-1.5 font-[550] text-white">
            Criar conta
          </Link>
        </div>
      )}
    </div>
  );
}

const STUDENT_TABS: readonly TabItem[] = [
  { label: 'Início', href: '/aluno/inicio', icon: 'home', match: ['/aluno/reservar'] },
  { label: 'Minhas aulas', href: '/aluno/aulas', icon: 'book', match: ['/aluno/reserva', '/aluno/solicitacao', '/aluno/atendimento', '/aluno/ocorrencias'] },
  { label: 'Evolução', href: '/aluno/evolucao', icon: 'chart' },
  { label: 'Perfil', href: '/aluno/conta', icon: 'user', match: ['/aluno/central', '/aluno/avisos', '/aluno/politicas'] },
];

/** Pages reached from inside another tab: they get a back arrow on phones. */
const STUDENT_SUBPAGES = [
  '/aluno/reservar',
  '/aluno/reserva',
  '/aluno/central',
  '/aluno/avisos',
  '/aluno/politicas',
  '/aluno/atendimento',
  '/aluno/ocorrencias',
  '/aluno/solicitacao',
];

const STUDENT_MENU: readonly SheetLink[] = [
  { label: 'Conversas', href: '/aluno/atendimento', icon: 'chat' },
  { label: 'Avisos', href: '/aluno/avisos', icon: 'bell' },
  { label: 'Central de aulas', href: '/aluno/central', icon: 'grid' },
  { label: 'Imprevistos', href: '/aluno/ocorrencias', icon: 'wind' },
  { label: 'Regras das aulas', href: '/aluno/politicas', icon: 'shield' },
  { label: 'Laboratório 3D do kite', href: '/laboratorio-kite.html', icon: 'kite' },
];

const STUDENT_DESKTOP_LINKS: readonly { href: string; label: string; icon: IconName; match?: readonly string[] }[] = [
  {href:'/aluno/inicio',label:'Início',icon:'home'},
  {href:'/aluno/aulas',label:'Minhas aulas',icon:'calendar',match:['/aluno/reserva','/aluno/solicitacao']},
  {href:'/aluno/evolucao',label:'Evolução',icon:'chart'},
  {href:'/aluno/atendimento',label:'Conversas',icon:'chat'},
  {href:'/aluno/avisos',label:'Avisos',icon:'bell'},
];

const STUDENT_DESKTOP_HELP: readonly { href: string; label: string; icon: IconName }[] = [
  {href:'/aluno/central',label:'Central de aulas',icon:'grid'},
  {href:'/aluno/ocorrencias',label:'Imprevistos',icon:'wind'},
  {href:'/aluno/politicas',label:'Regras das aulas',icon:'shield'},
  {href:'/laboratorio-kite.html',label:'Laboratório 3D',icon:'kite'},
];

/**
 * Student area. One frame for every page: on phones and tablets, a solid app
 * bar with the logo and a tab bar; from 1024px, a sidebar. The logo artwork is
 * white and lime, so it only ever sits on the dark bar.
 */
export function StudentShell({
  children,
  name,
  initials,
  photoUrl,
  signedIn,
  signOut,
  marketplaceEnabled = false,
}: {
  children: React.ReactNode;
  name: string;
  initials: string;
  photoUrl?: string | null;
  signedIn: boolean;
  signOut: () => Promise<void>;
  marketplaceEnabled?: boolean;
}) {
  const pathname = usePathname();
  const subpage = STUDENT_SUBPAGES.some((route) => pathname.startsWith(route));
  const tabs = signedIn
    ? STUDENT_TABS
    : STUDENT_TABS.map((tab) => (tab.href === '/aluno/conta' ? { ...tab, label: 'Entrar', href: '/aluno/entrar' } : tab));
  const menu = marketplaceEnabled ? [{ label: 'Marketplace', href: '/escola', icon: 'link' as const }, ...STUDENT_MENU] : STUDENT_MENU;
  const desktopLinks = marketplaceEnabled ? [...STUDENT_DESKTOP_LINKS, {href:'/escola',label:'Marketplace',icon:'link' as const}] : STUDENT_DESKTOP_LINKS;

  const sideLink = (item: { href: string; label: string; icon: IconName; match?: readonly string[] }) => {
    const active = isActive(pathname, item);
    return (
      <li key={item.href}>
        <Link href={item.href} aria-current={active ? 'page' : undefined}
          className={`flex min-h-11 items-center gap-3 rounded-[12px] px-3 text-[15px] focus-visible:outline-2 focus-visible:outline-aluno-lime ${active ? 'bg-white/12 font-semibold text-white' : 'font-medium text-[#b9d3da] hover:bg-white/6 hover:text-white'}`}>
          <Icon name={item.icon} className={active ? 'text-aluno-lime' : ''} />
          {item.label}
        </Link>
      </li>
    );
  };

  return (
    <div data-app="aluno" className="theme-aluno min-h-dvh w-full min-w-0 max-w-full overflow-x-clip bg-canvas text-ink">
      <aside aria-label="Menu lateral do aluno" className="fixed inset-y-0 left-0 z-40 hidden w-[248px] flex-col bg-aluno-bar px-4 pb-4 pt-6 lg:flex">
        <Link href="/aluno/inicio" aria-label="VentoKite — Início" className="block rounded-[8px] px-2"><OfficialLogo compact /></Link>
        <Link href="/aluno/reservar" aria-current={isActive(pathname, { href: '/aluno/reservar' }) ? 'page' : undefined}
          className="btn-primary mt-7 flex min-h-12 items-center justify-center gap-2 rounded-full focus-visible:outline-2 focus-visible:outline-white">
          <Icon name="plus" /> Agendar aula
        </Link>
        <nav aria-label="Páginas do aluno" className="mt-6 min-h-0 flex-1 overflow-y-auto">
          <ul className="grid gap-1">{desktopLinks.map(sideLink)}</ul>
          <ul className="mt-5 grid gap-1 border-t border-white/12 pt-5">{STUDENT_DESKTOP_HELP.map(sideLink)}</ul>
        </nav>
        <div className="mt-4 border-t border-white/12 pt-4">
          {signedIn ? (
            <div className="flex items-center gap-2">
              <Link href="/aluno/conta" aria-current={pathname === '/aluno/conta' ? 'page' : undefined}
                className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-[12px] px-2 text-white hover:bg-white/6 focus-visible:outline-2 focus-visible:outline-aluno-lime">
                <StudentProfileAvatar name={name} initials={initials} photoUrl={photoUrl} />
                <span className="min-w-0 leading-tight">
                  <strong className="block truncate text-[15px] font-semibold">{name}</strong>
                  <span className="text-[13px] text-[#b9d3da]">Meu perfil</span>
                </span>
              </Link>
              <form action={signOut}>
                <button type="submit" aria-label="Sair da conta" title="Sair da conta"
                  className="grid h-11 w-11 place-items-center rounded-[12px] text-[#b9d3da] hover:bg-white/6 hover:text-white focus-visible:outline-2 focus-visible:outline-aluno-lime">
                  <Icon name="logout" />
                </button>
              </form>
            </div>
          ) : (
            <Link href="/aluno/entrar" className="flex min-h-11 items-center gap-3 rounded-[12px] px-3 text-[15px] font-semibold text-white hover:bg-white/6">
              <Icon name="user" /> Entrar
            </Link>
          )}
        </div>
      </aside>

      {/* Phone app bar: in the page flow and solid, so no page has to clear it. */}
      <header className="pt-safe sticky top-0 z-30 bg-aluno-bar text-white lg:hidden">
        <div className="flex h-16 items-center gap-1 px-3">
          {subpage ? (
            <Link href={studentSafeBackHref(pathname)} aria-label="Voltar para uma área do aluno"
              className="press grid h-11 w-11 shrink-0 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-aluno-lime">
              <Icon name="back" className="!h-6 !w-6" />
            </Link>
          ) : null}
          <Link href="/aluno/inicio" aria-label="VentoKite — início" className="flex min-h-11 w-[140px] items-center rounded-[8px] pl-1">
            <OfficialLogo compact />
          </Link>
          <span className="flex-1" />
          <Link href="/aluno/avisos" aria-label="Consultar avisos"
            className="press grid h-11 w-11 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-aluno-lime">
            <Icon name="bell" className="!h-6 !w-6" />
          </Link>
          <MenuButton
            className="!text-white"
            studentStyle
            title="Menu"
            links={menu}
            groups={[{ title: 'Suas aulas e ajuda', links: menu }]}
            footer={
              signedIn ? (
                <SheetAccount name={name} subtitle="Aluno" initials={initials} photoUrl={photoUrl} signOut={signOut} />
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link href="/aluno/entrar" className="press rounded-full border border-line-ghost py-3 text-center text-[15px] font-semibold text-ink">Entrar</Link>
                  <Link href="/aluno/criar-conta" className="btn-primary press rounded-full py-3 text-center">Criar conta</Link>
                </div>
              )
            }
          />
        </div>
      </header>

      <div className="lg:pl-[248px]">
        <StudentSwipePager pathname={pathname} signedIn={signedIn}>
          {children}
        </StudentSwipePager>
        <footer className="mx-auto hidden w-full max-w-[1120px] px-8 pb-10 lg:block">
          <Link href="/afiliado/criar-conta" className="inline-flex min-h-11 items-center text-[15px] font-medium text-muted hover:text-brand hover:underline">
            Indique aulas e ganhe: seja afiliado
          </Link>
        </footer>
      </div>
      <TabBar
        items={tabs}
        label="Navegação do aluno"
        breakpoint="lg"
        center={{ label: 'Agendar', href: '/aluno/reservar', icon: 'plus' }}
      />
    </div>
  );
}

export interface WorkspaceNavItem {
  label: string;
  href: string;
  icon: IconName;
  /** Section title in the sidebar and in the phone's "Mais" sheet. */
  group: string;
  /** One of the four tabs of the phone tab bar. */
  tab?: boolean;
}

function WorkspaceProfileAvatar({ person, size }: { person: { name: string; initials: string; photoUrl?: string | null; profileHref?: string }; size: number }) {
  const avatar = person.photoUrl ? (
    <span className="inline-block shrink-0 overflow-hidden rounded-full border border-line-ghost bg-sand" style={{ width: size, height: size }}>
      <img src={person.photoUrl} alt="" className="h-full w-full object-cover" />
    </span>
  ) : (
    <span className="inline-block shrink-0">
      <Avatar initials={person.initials} size={size} />
    </span>
  );

  return person.profileHref ? (
    <Link
      href={person.profileHref}
      aria-label="Abrir meu perfil"
      title="Meu perfil"
      className="press inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      {avatar}
    </Link>
  ) : avatar;
}

function UnreadDot({ count, ring }: { count: number; ring: string }) {
  if (count <= 0) return null;
  return (
    <span className={`tabular absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brand px-1 text-[10px] font-bold text-white ring-2 ${ring}`}>
      {count > 9 ? '9+' : count}
    </span>
  );
}

/**
 * Instrutor and Admin workspace ("Vento Pro").
 *
 * Computer: a navy sidebar with every page grouped by subject, and a white
 * top bar with where you are, the area switcher (admins) and notifications.
 * Phone / installed app: a navy app bar with the logo, four tabs for the daily
 * pages and a "Mais" sheet that lists the rest under the same group titles.
 */
export function WorkspaceShell({
  children,
  workspace,
  nav,
  person,
  signOut,
  areas,
  brandSubtitle,
  chatHref,
}: {
  children: React.ReactNode;
  workspace: string;
  nav: readonly WorkspaceNavItem[];
  person: { name: string; initials: string; role: string; photoUrl?: string | null; profileHref?: string; unreadCount?: number };
  signOut: () => Promise<void>;
  areas?: readonly { label: string; href: string }[];
  /** Word under the logo, e.g. "Admin". */
  brandSubtitle?: string;
  /** Atalho de conversas no cabeçalho (ao lado do sino), para quem conversa o dia todo, como o Instrutor. */
  chatHref?: string;
}) {
  const pathname = usePathname();
  const current = nav.find((item) => isActive(pathname, item));
  const alertsHref = nav.find((item) => item.href.endsWith('/avisos'))?.href;
  const homeHref = nav.find((item) => item.tab)?.href ?? nav[0]?.href ?? '/';
  const unread = person.unreadCount ?? 0;
  const workspaceTitle = workspace.charAt(0) + workspace.slice(1).toLowerCase();
  const groupTitles = [...new Set(nav.map((item) => item.group))];
  const tabs = nav.filter((item) => item.tab).map(({ label, href, icon }) => ({ label: shortLabel(label), href, icon }));
  const sheetLinks: SheetLink[] = nav.filter((item) => !item.tab).map(({ label, href, icon }) => ({
    label, href, icon, count: href === alertsHref ? unread : undefined,
  }));
  const sheetGroups: SheetGroup[] = groupTitles
    .map((title) => ({ title, links: sheetLinks.filter((link) => nav.find((item) => item.href === link.href)?.group === title) }))
    .filter((group) => group.links.length > 0);
  const alertsLabel = unread > 0 ? `Abrir notificações (${unread} não lidas)` : 'Abrir notificações';

  return (
    <div className="theme-pro vk-desktop-workspace flex min-h-dvh flex-col bg-canvas text-ink lg:flex-row">
      <aside className="vk-chrome vk-sidebar hidden shrink-0 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-[264px] lg:flex-col">
        <div className="px-5 pb-3.5 pt-5">
          <Link href={homeHref} aria-label="VentoKite — início do painel" className="inline-flex rounded-[8px]">
            <OfficialLogo compact />
          </Link>
          <p className="mt-2 flex w-fit items-center gap-1.5 rounded-full border border-line-ghost px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[.12em] text-label">
            <span className="h-1.5 w-1.5 rounded-full bg-[#baff06]" aria-hidden="true" />
            {brandSubtitle ?? workspaceTitle}
          </p>
        </div>
        <nav aria-label={workspace} className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          {groupTitles.map((title) => (
            <div key={title} className="mt-4 first:mt-0.5">
              <p className="px-3 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[.1em] text-faint">{title}</p>
              <ul className="grid gap-0.5">
                {nav.filter((item) => item.group === title).map((item) => {
                  const active = isActive(pathname, item);
                  return (
                    <li key={item.href}>
                      <Link href={item.href} aria-current={active ? 'page' : undefined} className="vk-nav-link">
                        <Icon name={item.icon} />
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        {item.href === alertsHref && unread > 0 ? <span className="vk-nav-count tabular">{unread > 9 ? '9+' : unread}</span> : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="flex items-center gap-2.5 border-t border-line px-4 py-3.5">
          <WorkspaceProfileAvatar person={person} size={36} />
          <span className="min-w-0 flex-1 leading-tight">
            <strong className="block truncate text-[13px] font-semibold text-ink">{person.name}</strong>
            <span className="block truncate text-[11.5px] text-muted">{person.role}</span>
          </span>
          <form action={signOut}>
            <button type="submit" aria-label="Sair da conta" title="Sair da conta"
              className="press grid h-9 w-9 place-items-center rounded-[10px] text-muted hover:bg-[#ffffff12] hover:text-white focus-visible:outline-2 focus-visible:outline-[#7da6f7]">
              <Icon name="logout" className="!h-[18px] !w-[18px]" />
            </button>
          </form>
        </div>
      </aside>

      <MobileHeader
        breakpoint="lg"
        leading={<StudentBrand subtitle={brandSubtitle} />}
        tone="navy"
        trailing={
          <span className="flex items-center gap-1.5">
            {chatHref ? (
              <Link href={chatHref} aria-label="Abrir conversas" className="press grid h-11 w-11 place-items-center rounded-full text-white">
                <Icon name="chat" className="!h-[22px] !w-[22px]" />
              </Link>
            ) : null}
            {alertsHref ? (
              <Link href={alertsHref} aria-label={alertsLabel}
                className="press relative grid h-11 w-11 place-items-center rounded-full text-white">
                <Icon name="bell" className="!h-[22px] !w-[22px]" />
                <UnreadDot count={unread} ring="ring-[#0b1220]" />
              </Link>
            ) : null}
            <WorkspaceProfileAvatar person={person} size={38} />
          </span>
        }
      />

      <div className="min-w-0 flex-1">
        <div className="vk-workspace-header sticky top-0 z-30 hidden h-16 items-center justify-between gap-4 border-b border-line bg-surface/95 px-8 backdrop-blur lg:flex">
          <p className="flex min-w-0 items-center gap-2 text-[13px] text-muted">
            <span className="shrink-0">{workspaceTitle}</span>
            {current ? (
              <>
                <Icon name="chevron" className="!h-3.5 !w-3.5 shrink-0 text-faint" />
                <span className="shrink-0">{current.group}</span>
                <Icon name="chevron" className="!h-3.5 !w-3.5 shrink-0 text-faint" />
                <strong className="truncate font-semibold text-ink">{current.label}</strong>
              </>
            ) : null}
          </p>
          <div className="flex shrink-0 items-center gap-3">
            {chatHref ? (
              <Link href={chatHref} aria-label="Abrir conversas"
                className="press grid h-10 w-10 place-items-center rounded-full border border-line bg-surface text-label hover:bg-sand">
                <Icon name="chat" className="!h-[19px] !w-[19px]" />
              </Link>
            ) : null}
            {areas && areas.length > 1 ? (
              <nav aria-label="Áreas" className="flex rounded-[10px] bg-sand p-1 text-[12px]">
                {areas.map((area) => {
                  const here = pathname.startsWith(`/${area.href.split('/')[1]}/`);
                  return (
                    <Link key={area.href} href={area.href} aria-current={here ? 'true' : undefined}
                      className={`rounded-[7px] px-3 py-1.5 font-medium ${here ? 'bg-surface text-brand shadow-card' : 'text-muted hover:text-ink'}`}>
                      {area.label}
                    </Link>
                  );
                })}
              </nav>
            ) : null}
            {alertsHref ? (
              <Link href={alertsHref} aria-label={alertsLabel}
                className="press relative grid h-10 w-10 place-items-center rounded-full border border-line bg-surface text-label hover:bg-sand">
                <Icon name="bell" className="!h-[19px] !w-[19px]" />
                <UnreadDot count={unread} ring="ring-white" />
              </Link>
            ) : null}
            <WorkspaceProfileAvatar person={person} size={38} />
          </div>
        </div>
        <main className="vk-workspace-main mx-auto w-full max-w-[1180px] px-4 pb-tabbar pt-5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-7">{children}</main>
      </div>

      <TabBar
        breakpoint="lg"
        label={workspace}
        items={tabs}
        more={{
          title: workspaceTitle,
          links: sheetLinks,
          groups: sheetGroups,
          footer: <SheetAccount name={person.name} subtitle={person.role} initials={person.initials} signOut={signOut} areas={areas} />,
        }}
      />
    </div>
  );
}

/** Tab labels have room for one or two short words. */
function shortLabel(label: string): string {
  const SHORT: Readonly<Record<string, string>> = {
    'Realizar e registrar aula': 'Aula',
    'Minha prioridade': 'Fila',
    'Meu financeiro': 'Financeiro',
    'Fila e distribuição': 'Fila',
    'Visão geral': 'Visão geral',
    'Minhas indicações': 'Indicações',
    'Meu perfil': 'Perfil',
  };
  return SHORT[label] ?? label;
}
