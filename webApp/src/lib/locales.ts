/** "en, pt-BR ; fr" → ["en", "pt-BR", "fr"]. La API valida el formato (es, es-MX). */
export function parseLocales(raw: string): string[] {
  return raw.split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean);
}

const names = typeof Intl !== 'undefined' && 'DisplayNames' in Intl ? new Intl.DisplayNames(['es'], { type: 'language' }) : null;

/** "es-MX" → "español (México)". */
export function localeName(code: string): string {
  try { return names?.of(code) ?? code; } catch { return code; }
}
