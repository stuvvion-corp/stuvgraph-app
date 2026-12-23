import type { ContentSection, CptDef, CptDefinition, SectionData } from '@/types/page';

const TEXT_TYPES = ['text', 'textarea', 'wysiwyg'];
const isTranslatable = (f: CptDefinition) => f.translatable ?? TEXT_TYPES.includes(f.type);
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

const blankRow = (subs: CptDefinition[]): SectionData => {
    const row: SectionData = {};
    subs.forEach((s) => (row[s.name] = s.default_value ?? ''));
    return row;
};

export function emptyData(fields: CptDefinition[]): SectionData {
    const d: SectionData = {};
    fields.forEach((f) => {
        d[f.name] = f.type === 'repeater' ? [] : (f.default_value ?? '');
    });
    return d;
}

export function newSection(group: CptDef, locales: string[], defaultLocale: string, order: number): ContentSection {
    const base = group.is_standalone ? {} : emptyData(group.fields);
    const map: Record<string, SectionData> = {};
    locales.forEach((l) => (map[l] = clone(base)));

    return {
        section_id: undefined,
        cpt_id: group.id,
        cpt_entry_id: null,
        order,
        group_title: group.title,
        group_slug: group.slug,
        data: map[defaultLocale] ?? {},
        locales: map,
    };
}

/** Vista de la sección en el idioma activo (campos vacíos si falta la traducción). */
export function localizeSection(sec: ContentSection, locale: string): ContentSection {
    return { ...sec, data: sec.locales?.[locale] ?? sec.data ?? {} };
}

export function localizeGroup(group: CptDef | undefined, locale: string): CptDef | undefined {
    if (!group) return group;
    return {
        ...group,
        entries: group.entries.map((e) => ({ ...e, data: e.locales?.[locale] ?? e.data })),
    };
}

function firstDiff(prev: any[], cur: any[]): number {
    for (let i = 0; i < cur.length; i++) {
        if (JSON.stringify(prev[i]) !== JSON.stringify(cur[i])) return i;
    }
    return cur.length;
}

/** Copia a otro idioma lo compartido (no traducible) y mantiene alineadas las filas de los repeaters. */
function syncShared(fields: CptDefinition[], prev: SectionData, cur: SectionData, target: SectionData): SectionData {
    const out: SectionData = { ...target };

    for (const f of fields) {
        if (f.type === 'repeater') {
            const subs = f.sub_fields ?? [];
            const prevRows: any[] = prev[f.name] ?? [];
            const curRows: any[] = cur[f.name] ?? [];
            let rows: SectionData[] = [...(target[f.name] ?? [])];

            if (curRows.length < prevRows.length) {
                const removed = firstDiff(prevRows, curRows);
                rows = rows.filter((_, i) => i !== removed);
            }
            while (rows.length < curRows.length) rows.push(blankRow(subs));

            out[f.name] = rows.slice(0, curRows.length).map((row, i) => {
                const r = { ...row };
                subs.forEach((s) => {
                    if (!isTranslatable(s)) r[s.name] = curRows[i]?.[s.name];
                });
                return r;
            });
        } else if (!isTranslatable(f)) {
            out[f.name] = cur[f.name];
        }
    }

    return out;
}

export function applyUpdate(
    sec: ContentSection,
    group: CptDef | undefined,
    active: string,
    data: SectionData,
    locales: string[],
    defaultLocale: string,
): ContentSection {
    const prev = sec.locales?.[active] ?? sec.data ?? {};
    const next: Record<string, SectionData> = { ...(sec.locales ?? {}), [active]: data };

    if (group?.is_standalone && data.cpt_entry_id !== prev.cpt_entry_id) {
        const entry = group.entries.find((e) => e.id === data.cpt_entry_id);
        if (entry?.locales) {
            locales.forEach((l) => {
                next[l] = { ...(entry.locales![l] ?? {}), cpt_entry_id: entry.id };
            });
        }
    } else if (group) {
        locales.forEach((l) => {
            if (l !== active) next[l] = syncShared(group.fields, prev, data, next[l] ?? {});
        });
    }

    return { ...sec, cpt_entry_id: data.cpt_entry_id ?? null, data: next[defaultLocale] ?? data, locales: next };
}

/** Recorre los textos traducibles de las secciones. La clave indica dónde está cada uno: `sección/campo` o `sección/campo/fila/subcampo`. */
function eachText(fields: CptDefinition[], data: SectionData, path: string, visit: (key: string, holder: SectionData, name: string) => void) {
    fields.forEach((f) => {
        if (f.type === 'repeater') (Array.isArray(data[f.name]) ? data[f.name] : []).forEach((row: SectionData, i: number) => eachText(f.sub_fields ?? [], row, `${path}/${f.name}/${i}`, visit));
        else if (TEXT_TYPES.includes(f.type) && isTranslatable(f)) visit(`${path}/${f.name}`, data, f.name);
    });
}

/** Textos de las secciones en un idioma, para traducirlos. Los módulos enlazados se traducen en su propia entrada. */
export function sectionTexts(sections: ContentSection[], groups: CptDef[], locale: string): Record<string, string> {
    const out: Record<string, string> = {};
    sections.forEach((s, i) => {
        const group = groups.find((g) => g.id === s.cpt_id);
        if (!group || group.is_standalone) return;
        eachText(group.fields, s.locales?.[locale] ?? s.data ?? {}, `section${i}`, (key, holder, name) => {
            if (typeof holder[name] === 'string' && holder[name].trim()) out[key] = holder[name];
        });
    });
    return out;
}

/** Secciones con los textos traducidos puestos en `to`. Lo que no es texto se copia del idioma de origen. */
export function withSectionTexts(sections: ContentSection[], groups: CptDef[], from: string, to: string, texts: Record<string, string>): ContentSection[] {
    return sections.map((s, i) => {
        const group = groups.find((g) => g.id === s.cpt_id);
        if (!group || group.is_standalone) return s;
        const next = clone(s.locales?.[from] ?? s.data ?? {});
        eachText(group.fields, next, `section${i}`, (key, holder, name) => { if (texts[key]) holder[name] = texts[key]; });
        return { ...s, locales: { ...(s.locales ?? {}), [to]: next } };
    });
}
