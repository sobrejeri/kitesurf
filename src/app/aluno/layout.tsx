import type { Metadata, Viewport } from 'next';
import { Archivo, Figtree } from 'next/font/google';

import './aluno.css';

/** Títulos: Archivo com o eixo de largura, usada levemente expandida. Texto: Figtree. Só o app do aluno as carrega. */
const title = Archivo({ subsets: ['latin'], axes: ['wdth'], display: 'swap' });
const text = Figtree({ subsets: ['latin'], display: 'swap' });

/** No :root, porque folhas e calendários são portais no body, fora do layout. */
const FONTS = `:root{--font-aluno-title:${title.style.fontFamily};--font-aluno-text:${text.style.fontFamily}}`;

/**
 * Vento as its own installable app: its own manifest (scope /aluno/), icon
 * and home-screen name. Pages that need a signed-in user live in (app).
 */
export const metadata: Metadata = {
  manifest: '/apps/aluno.webmanifest',
  applicationName: 'Vento',
  appleWebApp: { capable: true, title: 'Vento', statusBarStyle: 'black-translucent' },
  icons: { icon: '/apps/aluno-192.png', apple: '/apps/aluno-192.png' },
};

export const viewport: Viewport = { themeColor: '#06303d' };

export default function AlunoAppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: FONTS }} />
      {children}
    </>
  );
}
