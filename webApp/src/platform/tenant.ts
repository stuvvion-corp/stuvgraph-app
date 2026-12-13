/**
 * Multitenant por ruta: studio.<dominio>/{tenant}/… donde {tenant} es el slug del proyecto (el "team" del panel).
 * Rutas reservadas que nunca son un tenant: login, sso, settings, onboarding, forgot-password, reset-password.
 */
export function tenantPath(slug: string, path = '/'): string {
  return `/${encodeURIComponent(slug)}${path === '/' ? '' : path}`;
}
