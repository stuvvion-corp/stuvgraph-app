/**
 * Plantillas de estructura para proyectos vacíos (onboarding). Los apiId de "Sitio (CMS anterior)" coinciden con los
 * que crea el importador del CMS PHP (post, page, legal, category), así una importación posterior encaja sin duplicar.
 */
type F = { name: string; label: string; type: string; required?: boolean; localized?: boolean; unique?: boolean; many?: boolean; references?: string[]; component?: string; components?: string[]; repeatable?: boolean };
export type TemplateType = { apiId: string; name: string; kind: 'COLLECTION' | 'SINGLE' | 'COMPONENT'; description?: string; fields: F[]; sample?: Record<string, unknown> };
export type Template = { id: string; name: string; description: string; types: TemplateType[] };

const title = (label = 'Título'): F => ({ name: 'title', label, type: 'TEXT', required: true, localized: true });
const slug: F = { name: 'slug', label: 'Slug', type: 'SLUG', unique: true };
const seo: F[] = [
  { name: 'seoTitle', label: 'Título SEO', type: 'TEXT', localized: true },
  { name: 'seoDescription', label: 'Descripción SEO', type: 'TEXT', localized: true },
  { name: 'ogImage', label: 'Imagen para redes', type: 'MEDIA' },
];

/** Bloques reutilizables (componentes) para páginas armadas por secciones. */
const blocks: TemplateType[] = [
  { apiId: 'hero', name: 'Hero', kind: 'COMPONENT', fields: [
    { name: 'headline', label: 'Titular', type: 'TEXT', required: true, localized: true },
    { name: 'subheadline', label: 'Subtítulo', type: 'TEXT', localized: true },
    { name: 'image', label: 'Imagen', type: 'MEDIA' },
    { name: 'ctaLabel', label: 'Texto del botón', type: 'TEXT', localized: true },
    { name: 'ctaUrl', label: 'Enlace del botón', type: 'URL' },
  ] },
  { apiId: 'features', name: 'Características', kind: 'COMPONENT', fields: [
    { name: 'heading', label: 'Encabezado', type: 'TEXT', localized: true },
    { name: 'items', label: 'Elementos', type: 'JSON' },
  ] },
  { apiId: 'testimonial', name: 'Testimonio', kind: 'COMPONENT', fields: [
    { name: 'quote', label: 'Cita', type: 'TEXT', required: true, localized: true },
    { name: 'author', label: 'Autor', type: 'TEXT' },
    { name: 'photo', label: 'Foto', type: 'MEDIA' },
  ] },
  { apiId: 'faq', name: 'Preguntas frecuentes', kind: 'COMPONENT', fields: [
    { name: 'question', label: 'Pregunta', type: 'TEXT', required: true, localized: true },
    { name: 'answer', label: 'Respuesta', type: 'RICH_TEXT', localized: true },
  ] },
  { apiId: 'cta', name: 'Llamada a la acción', kind: 'COMPONENT', fields: [
    { name: 'text', label: 'Texto', type: 'TEXT', localized: true },
    { name: 'buttonLabel', label: 'Botón', type: 'TEXT', localized: true },
    { name: 'buttonUrl', label: 'Enlace', type: 'URL' },
  ] },
  { apiId: 'richText', name: 'Texto enriquecido', kind: 'COMPONENT', fields: [{ name: 'body', label: 'Contenido', type: 'RICH_TEXT', localized: true }] },
];
const sections = (only?: string[]): F => ({ name: 'sections', label: 'Secciones', type: 'DYNAMIC_ZONE', localized: true, components: only ?? blocks.map((b) => b.apiId) });
const pick = (...ids: string[]) => blocks.filter((b) => ids.includes(b.apiId));

const category: TemplateType = { apiId: 'category', name: 'Categorías', kind: 'COLLECTION', fields: [
  { name: 'name', label: 'Nombre', type: 'TEXT', required: true, localized: true }, slug,
  { name: 'description', label: 'Descripción', type: 'RICH_TEXT', localized: true },
  { name: 'parent', label: 'Categoría padre', type: 'REFERENCE', references: ['category'] },
], sample: { name: 'General', slug: 'general' } };
const post: TemplateType = { apiId: 'post', name: 'Posts', kind: 'COLLECTION', fields: [
  title(), slug, { name: 'excerpt', label: 'Resumen', type: 'TEXT', localized: true },
  { name: 'cover', label: 'Portada', type: 'MEDIA' }, { name: 'content', label: 'Contenido', type: 'RICH_TEXT', localized: true },
  { name: 'categories', label: 'Categorías', type: 'REFERENCE', references: ['category'], many: true },
  { name: 'publishedOn', label: 'Fecha de publicación', type: 'DATE' }, ...seo,
], sample: { title: 'Bienvenido a tu blog', slug: 'bienvenido', excerpt: 'Primer artículo de ejemplo.', content: '<p>Edita o borra este artículo.</p>' } };
const page: TemplateType = { apiId: 'page', name: 'Páginas', kind: 'COLLECTION', fields: [title(), slug, sections(), ...seo],
  sample: { title: 'Inicio', slug: 'inicio', sections: [{ __component: 'hero', headline: 'Tu mensaje principal', subheadline: 'Explica en una línea qué ofreces.' }] } };
const legal: TemplateType = { apiId: 'legal', name: 'Legales', kind: 'COLLECTION', fields: [title(), slug, { name: 'content', label: 'Contenido', type: 'RICH_TEXT', localized: true }],
  sample: { title: 'Política de privacidad', slug: 'privacidad', content: '<p>Redacta aquí tu política.</p>' } };
const settings: TemplateType = { apiId: 'siteSettings', name: 'Ajustes del sitio', kind: 'SINGLE', fields: [
  { name: 'siteName', label: 'Nombre del sitio', type: 'TEXT', required: true, localized: true },
  { name: 'logo', label: 'Logo', type: 'MEDIA' }, { name: 'contactEmail', label: 'Correo de contacto', type: 'EMAIL' },
  { name: 'phone', label: 'Teléfono', type: 'TEXT' }, { name: 'address', label: 'Dirección', type: 'TEXT', localized: true },
  { name: 'social', label: 'Redes sociales', type: 'JSON' }, ...seo,
], sample: { siteName: 'Mi sitio' } };

export const TEMPLATES: Template[] = [
  { id: 'corporate', name: 'Sitio corporativo', description: 'Páginas por secciones, servicios, equipo, noticias, legales y ajustes del sitio.', types: [
    ...blocks, category, page, post, legal, settings,
    { apiId: 'service', name: 'Servicios', kind: 'COLLECTION', fields: [title(), slug, { name: 'summary', label: 'Resumen', type: 'TEXT', localized: true }, { name: 'icon', label: 'Icono', type: 'MEDIA' }, { name: 'content', label: 'Contenido', type: 'RICH_TEXT', localized: true }], sample: { title: 'Consultoría', slug: 'consultoria', summary: 'Describe tu servicio principal.' } },
    { apiId: 'teamMember', name: 'Equipo', kind: 'COLLECTION', fields: [{ name: 'name', label: 'Nombre', type: 'TEXT', required: true }, { name: 'role', label: 'Cargo', type: 'TEXT', localized: true }, { name: 'photo', label: 'Foto', type: 'MEDIA' }, { name: 'bio', label: 'Biografía', type: 'RICH_TEXT', localized: true }] },
  ] },
  { id: 'landing', name: 'Landing pages', description: 'Páginas de campaña armadas con bloques (hero, beneficios, testimonios, FAQ, CTA) y formulario.', types: [
    ...pick('hero', 'features', 'testimonial', 'faq', 'cta'),
    { apiId: 'landingPage', name: 'Landing pages', kind: 'COLLECTION', fields: [title(), slug, sections(['hero', 'features', 'testimonial', 'faq', 'cta']), { name: 'formUrl', label: 'URL del formulario', type: 'URL' }, ...seo],
      sample: { title: 'Lanzamiento', slug: 'lanzamiento', sections: [{ __component: 'hero', headline: 'Lanza tu producto', ctaLabel: 'Quiero saber más' }] } },
    settings,
  ] },
  { id: 'blog', name: 'Blog / noticias', description: 'Artículos con categorías y autores, listo para SEO.', types: [
    category,
    { apiId: 'author', name: 'Autores', kind: 'COLLECTION', fields: [{ name: 'name', label: 'Nombre', type: 'TEXT', required: true }, { name: 'avatar', label: 'Foto', type: 'MEDIA' }, { name: 'bio', label: 'Biografía', type: 'TEXT', localized: true }] },
    { ...post, fields: [...post.fields, { name: 'author', label: 'Autor', type: 'REFERENCE', references: ['author'] }] },
    settings,
  ] },
  { id: 'legacy', name: 'Igual que el CMS anterior', description: 'Posts, páginas, categorías y legales con los mismos identificadores que el CMS PHP: la importación encaja sobre esta estructura.', types: [
    ...pick('richText'), category, { ...post, fields: [title(), slug, { name: 'content', label: 'Contenido', type: 'RICH_TEXT', localized: true }, sections(['richText'])] },
    { ...page, fields: [title(), slug, { name: 'content', label: 'Contenido', type: 'RICH_TEXT', localized: true }, sections(['richText'])], sample: { title: 'Inicio', slug: 'inicio' } }, legal,
  ] },
];
