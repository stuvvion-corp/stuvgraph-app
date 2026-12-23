import { Loader2, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { sectionTexts, withSectionTexts } from '@/components/pages/i18n';
import http from '@/lib/api';
import { generateHtml, plainText, REWRITE_STYLES, rewriteHtml, safeHtml, translateTexts, type RewriteStyle } from '@/lib/ai';
import { errorMessage } from '@/platform/api';
import { LANG_LABELS } from '@/types/helpers';
import type { ContentSection, CptDef } from '@/types/page';

const TONES = ['Professional and clear', 'Friendly', 'Persuasive', 'Technical', 'Formal'];
const LENGTHS = [{ value: '250', label: 'Short (~250 words)' }, { value: '600', label: 'Medium (~600 words)' }, { value: '1000', label: 'Long (~1,000 words)' }];
const language = (l: string) => LANG_LABELS[l] ?? l.toUpperCase();

type Fields = Record<string, any>;
type Result = { html: string; title?: string; sections?: ContentSection[]; full?: boolean };

/** Genera, mejora o traduce el contenido del idioma activo. El resultado se revisa antes de pasar al editor. */
export function AiAssistant({ data, locale, locales, defaultLocale, groups, pageUrl, onApply }: {
    data: Fields;
    locale: string;
    locales: string[];
    defaultLocale: string;
    groups: CptDef[];
    /** Ruta del panel que propone la página entera: título, contenido y secciones. */
    pageUrl: string;
    onApply: (patch: Fields) => void;
}) {
    const content = String(data[`content_${locale}`] ?? '');
    const hasContent = plainText(content) !== '';
    const sources = locales.filter((l) => l !== locale && (data[`title_${l}`] || plainText(String(data[`content_${l}`] ?? ''))));

    const [open, setOpen] = useState(false);
    const [mode, setMode] = useState('generate');
    const [brief, setBrief] = useState('');
    const [tone, setTone] = useState(TONES[0]);
    const [length, setLength] = useState('600');
    // Las secciones son las mismas en todos los idiomas: se proponen en el principal y luego se traducen.
    const canBuild = locale === defaultLocale && groups.some((g) => !g.is_standalone);
    const [full, setFull] = useState(false);
    const [style, setStyle] = useState<RewriteStyle>('FIX_GRAMMAR');
    const [from, setFrom] = useState('');
    const [busy, setBusy] = useState(false);
    const [progress, setProgress] = useState<[number, number] | null>(null);
    const [result, setResult] = useState<Result | null>(null);
    const source = sources.includes(from) ? from : sources.includes(defaultLocale) ? defaultLocale : sources[0];

    function openChange(next: boolean) {
        if (busy) return;
        if (next) { setResult(null); setMode(hasContent ? 'improve' : sources.length ? 'translate' : 'generate'); }
        setOpen(next);
    }

    async function run() {
        setBusy(true); setProgress(null); setResult(null);
        const onProgress = (done: number, total: number) => setProgress([done, total]);
        try {
            if (mode === 'generate' && full && canBuild) {
                const { data: { form } } = await http.post<{ form: Fields }>(pageUrl, { brief, tone });
                const sections = ((form.sections ?? []) as ContentSection[]).map((s) => ({ ...s, locales: Object.fromEntries(locales.map((l) => [l, structuredClone(s.data)])) }));
                setResult({ html: safeHtml(String(form[`content_${locale}`] ?? '')), title: form[`title_${locale}`], sections, full: true });
            } else if (mode === 'generate') setResult({ html: await generateHtml({ brief, locale, tone, maxWords: Number(length) }) });
            else if (mode === 'improve') setResult({ html: await rewriteHtml(content, style, locale, onProgress) });
            else {
                const sections = (data.sections ?? []) as ContentSection[];
                const t = await translateTexts({
                    title: String(data[`title_${source}`] ?? ''), content: String(data[`content_${source}`] ?? ''), ...sectionTexts(sections, groups, source),
                }, source, locale, onProgress);
                setResult({ html: t.content ?? '', title: t.title, sections: withSectionTexts(sections, groups, source, locale, t) });
            }
        } catch (e) {
            toast.error(errorMessage(e));
        } finally {
            setBusy(false); setProgress(null);
        }
    }

    function apply(append = false) {
        if (!result) return;
        const patch: Fields = {};
        if (result.html || mode !== 'translate') patch[`content_${locale}`] = append ? content + result.html : result.html;
        if (result.title) patch[`title_${locale}`] = result.title;
        if (result.sections?.length) patch.sections = result.sections;
        onApply(patch);
        setOpen(false);
        toast.success('Added to the editor. Save to keep it.');
    }

    const ready = mode === 'generate' ? brief.trim() !== '' : mode === 'improve' ? hasContent : !!source;

    return (
        <Dialog open={open} onOpenChange={openChange}>
            <DialogTrigger asChild>
                <Button type="button" variant="outline" size="sm"><Sparkles className="size-4" /> Write with AI</Button>
            </DialogTrigger>
            <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Write with AI</DialogTitle>
                    <DialogDescription>Working on {language(locale)}. Review the result before it goes into the editor.</DialogDescription>
                </DialogHeader>

                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto">
                    <Tabs value={mode} onValueChange={(v) => { setMode(v); setResult(null); }}>
                        <TabsList className="w-full">
                            <TabsTrigger value="generate" disabled={busy}>Generate</TabsTrigger>
                            <TabsTrigger value="improve" disabled={busy}>Improve</TabsTrigger>
                            <TabsTrigger value="translate" disabled={busy}>Translate</TabsTrigger>
                        </TabsList>

                        <TabsContent value="generate" className="space-y-3 pt-3">
                            <div className="space-y-1.5">
                                <Label htmlFor="ai-brief">What should it say?</Label>
                                <Textarea id="ai-brief" rows={4} maxLength={5000} value={brief} disabled={busy} onChange={(e) => setBrief(e.target.value)}
                                    placeholder="Topic, audience, and the facts it must include" />
                            </div>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <Choice id="ai-tone" label="Tone" value={tone} onChange={setTone} disabled={busy} options={TONES.map((t) => ({ value: t, label: t }))} />
                                {!(full && canBuild) && <Choice id="ai-length" label="Length" value={length} onChange={setLength} disabled={busy} options={LENGTHS} />}
                            </div>
                            {canBuild && (
                                <label className="flex items-center gap-2 text-sm">
                                    <Checkbox checked={full} onCheckedChange={(v) => setFull(v === true)} disabled={busy} />
                                    Build the whole page, with its title and sections
                                </label>
                            )}
                        </TabsContent>

                        <TabsContent value="improve" className="pt-3">
                            {hasContent
                                ? <Choice id="ai-style" label="What do you want to change?" value={style} onChange={(v) => setStyle(v as RewriteStyle)} disabled={busy} options={[...REWRITE_STYLES]} />
                                : <p className="text-sm text-muted-foreground">Write some content first, or generate a draft.</p>}
                        </TabsContent>

                        <TabsContent value="translate" className="pt-3">
                            {source
                                ? <Choice id="ai-from" label="Translate the title, content and sections from" value={source} onChange={setFrom} disabled={busy} options={sources.map((l) => ({ value: l, label: language(l) }))} />
                                : <p className="text-sm text-muted-foreground">
                                    {locales.length < 2 ? 'This project has only one language. Add another in Settings.' : 'Write the content in another language first.'}
                                </p>}
                        </TabsContent>
                    </Tabs>

                    {busy && (
                        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Loader2 className="size-4 animate-spin" />
                            {progress && progress[1] > 1 ? `Working on part ${Math.min(progress[0] + 1, progress[1])} of ${progress[1]}…` : 'Working on it…'}
                        </p>
                    )}

                    {result && (
                        <div className="max-h-96 overflow-y-auto rounded-md border p-4">
                            {result.title && <p className="mb-2 text-lg font-semibold">{result.title}</p>}
                            <div className="tiptap ProseMirror text-sm" dangerouslySetInnerHTML={{ __html: result.html }} />
                            {!!result.sections?.length && (result.full
                                ? <SectionsPreview sections={result.sections} groups={groups} locale={locale} />
                                : <p className="mt-3 text-sm text-muted-foreground">The text in your sections is translated too.</p>)}
                        </div>
                    )}
                </div>

                <DialogFooter>
                    {result ? (
                        <>
                            <Button type="button" variant="outline" onClick={run} disabled={busy}>Try again</Button>
                            {mode === 'generate' && !result.full && hasContent && <Button type="button" variant="outline" onClick={() => apply(true)}>Add to the end</Button>}
                            <Button type="button" onClick={() => apply()}>{hasContent || (result.full && data.sections?.length) ? 'Replace current content' : result.full ? 'Use this page' : 'Use this text'}</Button>
                        </>
                    ) : (
                        <Button type="button" onClick={run} disabled={busy || !ready}>
                            {mode === 'generate' ? 'Generate draft' : mode === 'improve' ? 'Improve content' : `Translate to ${language(locale)}`}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function SectionsPreview({ sections, groups, locale }: { sections: ContentSection[]; groups: CptDef[]; locale: string }) {
    const texts = Object.entries(sectionTexts(sections, groups, locale));
    return (
        <ol className="mt-4 space-y-3 border-t pt-4">
            {sections.map((s, i) => (
                <li key={i}>
                    <p className="text-xs font-semibold text-muted-foreground">{s.group_title}</p>
                    {texts.filter(([key]) => key.startsWith(`section${i}/`)).map(([key, text]) => <p key={key} className="text-sm">{plainText(text)}</p>)}
                </li>
            ))}
        </ol>
    );
}

function Choice({ id, label, value, onChange, options, disabled }: {
    id: string; label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; disabled?: boolean;
}) {
    return (
        <div className="space-y-1.5">
            <Label htmlFor={id}>{label}</Label>
            <Select value={value} onValueChange={onChange} disabled={disabled}>
                <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent position="popper">
                    {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
            </Select>
        </div>
    );
}
