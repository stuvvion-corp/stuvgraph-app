import { Languages, Search, Sparkles, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { NativeSelect } from '@/components/shared/native-select';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Textarea } from '@/components/ui/textarea';
import { api, errorMessage } from '@/lib/api';
import type { AiDraft, ContentType, Doc, Entry, Res, SeoSuggestion, Values } from '@/lib/types';

const TEXT_TYPES = ['TEXT', 'RICH_TEXT', 'MARKDOWN'];
export const REWRITE_STYLES: Array<[string, string]> = [
    ['FIX_GRAMMAR', 'Corregir ortografía'], ['SHORTEN', 'Acortar'], ['EXPAND', 'Ampliar'], ['SIMPLIFY', 'Simplificar'],
    ['FORMAL', 'Más formal'], ['FRIENDLY', 'Más cercano'], ['PERSUASIVE', 'Más persuasivo'],
];

/** Menú "Reescribir con IA" junto a un campo de texto. Devuelve el texto nuevo; la persona decide si guardarlo. */
export function RewriteMenu({ text, locale, onResult }: { text: string; locale: string; onResult: (t: string) => void }) {
    const [busy, setBusy] = useState(false);
    const run = async (style: string) => {
        setBusy(true);
        try { onResult((await api.post<AiDraft<string>>('api/v1/ai/rewrite', { text, style, locale })).result); }
        catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
    };
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild><Button type="button" size="sm" variant="ghost" disabled={busy || !text.trim()} className="h-7"><Wand2 />{busy ? 'IA…' : 'IA'}</Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">{REWRITE_STYLES.map(([k, l]) => <DropdownMenuItem key={k} onClick={() => run(k)}>{l}</DropdownMenuItem>)}</DropdownMenuContent>
        </DropdownMenu>
    );
}

/**
 * Acciones de IA sobre la entrada (Amazon Bedrock vía stuvgraph-api): borrador desde un brief, traducción desde otro idioma
 * y sugerencias SEO. Nada se guarda solo: el resultado se vuelca en el formulario para revisarlo.
 */
export function AiPanel({ type, entryId, locale, locales, values, onValues, onSeo }: {
    type: ContentType; entryId?: string; locale: string; locales: string[]; values: Values;
    onValues: (v: Values) => void; onSeo: (s: SeoSuggestion) => void;
}) {
    const [brief, setBrief] = useState('');
    const [tone, setTone] = useState('');
    const [from, setFrom] = useState(locales.find((l) => l !== locale) ?? '');
    const [busy, setBusy] = useState<string | null>(null);
    const textFields = type.fields.filter((f) => TEXT_TYPES.includes(f.type) && f.localized);

    const wrap = (key: string, fn: () => Promise<void>) => async () => {
        setBusy(key);
        try { await fn(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
    };

    const generate = wrap('gen', async () => {
        const r = await api.post<AiDraft<Values>>('api/v1/ai/generate', { brief, locale, tone: tone || undefined, contentType: type.apiId });
        onValues({ ...values, ...r.result });
        toast.success('Borrador generado: revísalo y guarda.');
    });

    const translate = wrap('tr', async () => {
        if (!entryId) throw new Error('Guarda la entrada antes de traducirla.');
        const source = (await api.get<Doc<Res<Entry>>>(`api/v1/entries/${type.apiId}/${entryId}`, undefined, from)).data.attributes.values;
        const payload = Object.fromEntries(textFields.map((f) => [f.name, source[f.name]]).filter(([, v]) => typeof v === 'string' && (v as string).trim()));
        if (Object.keys(payload).length === 0) throw new Error(`No hay textos en ${from} para traducir.`);
        const r = await api.post<AiDraft<Record<string, string>>>('api/v1/ai/translate', { values: payload, from, to: locale });
        onValues({ ...values, ...r.result });
        toast.success(`Traducido de ${from} a ${locale}: revisa y guarda.`);
    });

    const seo = wrap('seo', async () => {
        const title = String(values.title ?? values.name ?? values[textFields[0]?.name ?? ''] ?? '').trim();
        const body = textFields.map((f) => values[f.name]).filter((v) => typeof v === 'string').join('\n\n').trim();
        if (!title || !body) throw new Error('Escribe primero el título y el contenido.');
        onSeo((await api.post<AiDraft<SeoSuggestion>>('api/v1/ai/seo', { title: title.slice(0, 300), body: body.slice(0, 20000), locale })).result);
        toast.success('Sugerencias SEO aplicadas al formulario.');
    });

    return (
        <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Sparkles className="size-4" />Asistente de IA</CardTitle></CardHeader>
            <CardContent className="grid gap-4">
                <div className="grid gap-2">
                    <Textarea rows={3} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="Describe lo que quieres escribir…" />
                    <div className="flex gap-2">
                        <NativeSelect value={tone} onChange={(e) => setTone(e.target.value)} className="w-40">
                            <option value="">Tono neutro</option><option value="profesional">Profesional</option><option value="cercano">Cercano</option><option value="técnico">Técnico</option><option value="persuasivo">Persuasivo</option>
                        </NativeSelect>
                        <Button type="button" variant="outline" disabled={!!busy || brief.trim().length < 5} onClick={generate}><Sparkles />{busy === 'gen' ? 'Generando…' : 'Generar borrador'}</Button>
                    </div>
                </div>
                {locales.length > 1 && (
                    <div className="flex gap-2">
                        <NativeSelect value={from} onChange={(e) => setFrom(e.target.value)} className="w-32">
                            {locales.filter((l) => l !== locale).map((l) => <option key={l} value={l}>desde {l}</option>)}
                        </NativeSelect>
                        <Button type="button" variant="outline" disabled={!!busy || !entryId} onClick={translate}><Languages />{busy === 'tr' ? 'Traduciendo…' : `Traducir a ${locale}`}</Button>
                    </div>
                )}
                <div><Button type="button" variant="outline" disabled={!!busy} onClick={seo}><Search />{busy === 'seo' ? 'Analizando…' : 'Sugerir SEO'}</Button></div>
            </CardContent>
        </Card>
    );
}
