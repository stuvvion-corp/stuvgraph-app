import { useParams } from 'react-router-dom';
import { useProject } from '@/hooks/use-project';

/**
 * Multitenant por ruta: studio.<dominio>/{tenant}/… donde {tenant} es el slug del proyecto (el "team" del CMS PHP).
 * Rutas reservadas que nunca son un tenant: login, sso, projects, forgot-password, reset-password, assets, brand.
 */
export function tenantPath(slug: string, path = '/'): string {
  return `/${encodeURIComponent(slug)}${path === '/' ? '' : path}`;
}

/** Construye rutas dentro del tenant actual (el de la URL o, si no hay, el proyecto activo). */
export function useTo(): (path: string) => string {
  const { tenant } = useParams();
  const { current } = useProject();
  const slug = tenant ?? current?.attributes.slug;
  return (path: string) => (slug ? tenantPath(slug, path) : '/projects');
}
