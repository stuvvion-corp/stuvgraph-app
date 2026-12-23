/** IA editorial (stuvgraph-api, Amazon Bedrock). Todo lo que devuelve es un borrador: nada se guarda sin que la persona lo acepte. */
import { api } from '@/platform/api';
import type { AiDraft, SeoSuggestion } from '@/platform/types';

export const REWRITE_STYLES = [
    { value: 'FIX_GRAMMAR', label: 'Fix spelling and grammar' },
    { value: 'SIMPLIFY', label: 'Make it easier to read' },
    { value: 'SHORTEN', label: 'Make it shorter' },
    { value: 'EXPAND', label: 'Make it longer' },
    { value: 'FORMAL', label: 'More formal' },
    { value: 'FRIENDLY', label: 'More friendly' },
    { value: 'PERSUASIVE', label: 'More persuasive' },
] as const;
export type RewriteStyle = (typeof REWRITE_STYLES)[number]['value'];

type Progress = (done: number, total: number) => void;

/** La API admite unos 2.000 tokens de salida: los textos largos van por partes de este tamaño (caracteres). */
const CHUNK = 3_000;
const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html').body;

/** Texto sin etiquetas, con cada bloque en su línea. */
export function plainText(html: string): string {
    const body = parse(html);
    body.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,tr,div,br').forEach((el) => el.after('\n'));
    return (body.textContent ?? '').replace(/[^\S\n]+/g, ' ').replace(/ ?\n[\s]*/g, '\n').trim();
}

/** Quita lo ejecutable del HTML que devuelve el modelo antes de mostrarlo o llevarlo al editor. */
export function safeHtml(html: string): string {
    const body = parse(html);
    body.querySelectorAll('script,style,iframe,object,embed,link,meta,base,form,input,button,textarea,select,svg,math,template').forEach((n) => n.remove());
    body.querySelectorAll('*').forEach((el) => {
        [...el.attributes].forEach((a) => {
            const url = ['href', 'src', 'action', 'formaction', 'xlink:href', 'srcset'].includes(a.name);
            if (a.name.startsWith('on') || (url && !/^(https?:|mailto:|tel:|\/|#|\.)/i.test(a.value.trim()))) el.removeAttribute(a.name);
        });
    });
    return body.innerHTML.trim();
}

/** Divide por bloques completos (párrafos, listas, títulos), sin cortar ninguno. */
export function splitHtml(html: string, size = CHUNK): string[] {
    const parts: string[] = [];
    let current = '';
    parse(html).childNodes.forEach((node) => {
        const piece = node instanceof Element ? node.outerHTML : (node.textContent ?? '');
        if (current && current.length + piece.length > size) { parts.push(current); current = ''; }
        current += piece;
    });
    if (current.trim()) parts.push(current);
    return parts;
}

/** Procesa las partes de dos en dos y en orden. */
async function inOrder<T, R>(items: T[], run: (item: T) => Promise<R>, onProgress?: Progress): Promise<R[]> {
    const out: R[] = new Array(items.length);
    let next = 0; let done = 0;
    onProgress?.(0, items.length);
    const worker = async () => {
        while (next < items.length) {
            const i = next++;
            out[i] = await run(items[i]);
            onProgress?.(++done, items.length);
        }
    };
    await Promise.all([worker(), worker()]);
    return out;
}

export async function generateHtml(input: { brief: string; locale: string; tone?: string; maxWords: number }): Promise<string> {
    const d = await api.post<AiDraft<string>>('api/v1/ai/generate', { ...input, format: 'HTML' });
    return safeHtml(d.result);
}

export async function rewriteHtml(html: string, style: RewriteStyle, locale: string, onProgress?: Progress): Promise<string> {
    const parts = await inOrder(splitHtml(html), async (text) =>
        plainText(text) ? (await api.post<AiDraft<string>>('api/v1/ai/rewrite', { text, style, locale })).result : text, onProgress);
    return safeHtml(parts.join(''));
}

/** Traduce varios textos (clave → texto o HTML), agrupando los cortos y partiendo los largos. */
export async function translateTexts(values: Record<string, string>, from: string, to: string, onProgress?: Progress): Promise<Record<string, string>> {
    const pieces = Object.entries(values).flatMap(([key, text]) =>
        (text.length > CHUNK && /<\w+/.test(text) ? splitHtml(text) : [text]).map((part, i) => ({ key, id: `${key}#${i}`, part })))
        .filter((p) => plainText(p.part));
    const batches: (typeof pieces)[] = [];
    let size = 0;
    pieces.forEach((p) => {
        const last = batches[batches.length - 1];
        if (!last || size + p.part.length > CHUNK || last.length >= 20) { batches.push([p]); size = p.part.length; } else { last.push(p); size += p.part.length; }
    });
    const results = await inOrder(batches, async (batch) =>
        (await api.post<AiDraft<Record<string, string>>>('api/v1/ai/translate', { values: Object.fromEntries(batch.map((p) => [p.id, p.part])), from, to })).result, onProgress);
    const translated: Record<string, string> = Object.assign({}, ...results);
    const missing = pieces.filter((p) => !translated[p.id]);
    if (missing.length) throw new Error('The translation came back incomplete. Try again.');
    const out: Record<string, string> = {};
    pieces.forEach((p) => { out[p.key] = (out[p.key] ?? '') + (/<\w+/.test(p.part) ? safeHtml(translated[p.id]) : translated[p.id]); });
    return out;
}

export async function suggestSeo(title: string, html: string, locale: string): Promise<SeoSuggestion> {
    const body = plainText(html).slice(0, 12_000);
    return (await api.post<AiDraft<SeoSuggestion>>('api/v1/ai/seo', { title: title.slice(0, 300), body: body || title, locale })).result;
}

export const suggestAltText = async (mediaId: string | number, locale: string) =>
    (await api.post<AiDraft<string>>(`api/v1/media/${mediaId}/alt-text?locale=${encodeURIComponent(locale)}`)).result;
