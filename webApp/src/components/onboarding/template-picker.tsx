import { Check, LayoutTemplate, Loader2, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { useProject } from '@/hooks/use-project';
import { api, errorMessage } from '@/lib/api';
import { TEMPLATES, type Template } from '@/lib/templates';
import { cn } from '@/lib/utils';

/**
 * Onboarding de un proyecto vacío: propone una estructura (corporativa, landing, blog o la del CMS
 * anterior) y la crea en orden (componentes y tipos referenciados primero). Los tipos que ya existen
 * se respetan; el contenido de ejemplo es opcional.
 */
export function TemplatePicker({ onDone }: { onDone?: () => void }) {
    const { types, reloadTypes, can } = useProject();
    const [selected, setSelected] = useState<Template>(TEMPLATES[0]);
    const [withSamples, setWithSamples] = useState(true);
    const [progress, setProgress] = useState<number | null>(null);
    const allowed = can('content-types:create');

    const apply = async () => {
        const existing = new Set(types.map((t) => t.apiId));
        const todo = selected.types.filter((t) => !existing.has(t.apiId));
        const samples = withSamples ? selected.types.filter((t) => t.sample) : [];
        const steps = todo.length + samples.length || 1;
        let done = 0;
        const errors: string[] = [];
        setProgress(0);
        for (const t of todo) {
            try {
                await api.post('api/v1/content-types', { apiId: t.apiId, name: t.name, description: t.description, kind: t.kind, fields: t.fields });
            } catch (e) { errors.push(`${t.name}: ${errorMessage(e)}`); }
            setProgress((++done / steps) * 100);
        }
        for (const t of samples) {
            const { slug, ...values } = t.sample as Record<string, unknown>;
            try {
                await api.post(`api/v1/entries/${encodeURIComponent(t.apiId)}`, { slug, values: t.kind === 'SINGLE' ? t.sample : values });
            } catch (e) { errors.push(`Ejemplo de ${t.name}: ${errorMessage(e)}`); }
            setProgress((++done / steps) * 100);
        }
        await reloadTypes();
        setProgress(null);
        if (errors.length) toast.warning(`Estructura creada con avisos: ${errors.slice(0, 3).join(' · ')}`);
        else toast.success(`Estructura "${selected.name}" lista.`);
        onDone?.();
    };

    return (
        <div className="grid gap-5 rounded-xl border border-sidebar-border/70 bg-card p-5">
            <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Sparkles className="size-4" /></span>
                <div>
                    <h2 className="text-base font-semibold">Empieza con una estructura recomendada</h2>
                    <p className="text-sm text-muted-foreground">Elige el tipo de sitio y crearemos los tipos de contenido, bloques y campos SEO por ti. Podrás editarlos después.</p>
                </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {TEMPLATES.map((t) => {
                    const active = t.id === selected.id;
                    return (
                        <button key={t.id} type="button" onClick={() => setSelected(t)} disabled={progress !== null}
                            className={cn('relative flex flex-col gap-1 rounded-lg border p-4 text-left text-sm transition-colors hover:bg-sidebar-accent',
                                active ? 'border-primary bg-sidebar-accent ring-1 ring-primary' : 'border-sidebar-border')}>
                            {active && <Check className="absolute right-3 top-3 size-4 text-primary" />}
                            <LayoutTemplate className={cn('mb-1 size-4', active ? 'text-primary' : 'text-muted-foreground')} />
                            <span className="font-medium">{t.name}</span>
                            <span className="text-xs text-muted-foreground">{t.description}</span>
                        </button>
                    );
                })}
            </div>
            <div className="grid gap-2 rounded-lg bg-muted/40 p-3 text-xs">
                <span className="font-medium text-foreground">Se creará:</span>
                <div className="flex flex-wrap gap-1.5">
                    {selected.types.map((t) => (
                        <span key={t.apiId} className={cn('rounded-md border px-2 py-0.5', types.some((x) => x.apiId === t.apiId) ? 'opacity-50 line-through' : '')}>
                            {t.name}<span className="ml-1 text-muted-foreground">{t.kind === 'COMPONENT' ? 'bloque' : t.kind === 'SINGLE' ? 'único' : `${t.fields.length} campos`}</span>
                        </span>
                    ))}
                </div>
            </div>
            {progress !== null && <Progress value={progress} />}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <Checkbox id="samples" checked={withSamples} onCheckedChange={(v) => setWithSamples(v === true)} />
                    <Label htmlFor="samples" className="text-sm font-normal">Añadir contenido de ejemplo</Label>
                </div>
                <Button onClick={apply} disabled={!allowed || progress !== null}>
                    {progress !== null ? <Loader2 className="animate-spin" /> : <Sparkles />}Crear estructura
                </Button>
            </div>
        </div>
    );
}
