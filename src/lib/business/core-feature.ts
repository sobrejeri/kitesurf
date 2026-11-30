export function businessCoreEnabled(): boolean {
  return process.env.NEXT_PUBLIC_VENTO_BUSINESS_CORE_ENABLED === 'true';
}

/** Exact path segments: do not accidentally hide independent lessons or affiliate features. */
export function businessRouteKind(pathname: string): 'store' | 'company' | null {
  const matches = (base: string) => pathname === base || pathname.startsWith(base + '/');
  if (['/escola', '/aluno/pedidos'].some(matches)) return 'store';
  if (['/admin/business', '/admin/empresas', '/aluno/empresa', '/instrutor/empresa', '/afiliado/empresa', '/api/business'].some(matches)) return 'company';
  return null;
}
