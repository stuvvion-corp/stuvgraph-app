import { Copy, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { invalidate, me } from '@/backend/context';
import { SettingsSection } from '@/components/settings/settings-section';
import { api, errorMessage } from '@/platform/api';
import type { ContentType, Doc, Res } from '@/platform/types';

const root = (import.meta.env.VITE_STUVGRAPH_API_BASE_URL ?? '').replace(/\/$/, '');
const base = `${/\/v\d+$/.test(root) ? root : `${root}/api/v1`}/public/content`;

/** Qué tipos de contenido se pueden leer sin clave API. Solo se expone lo publicado. */
export function PublicContent() {
    const [types, setTypes] = useState<Res<ContentType>[] | null>(null);
    const [projectId, setProjectId] = useState('');
    const [saving, setSaving] = useState<string | null>(null);
    const [problem, setProblem] = useState<string | null>(null);

    async function load() {
        setProblem(null);
        try {
            const [t, session] = await Promise.all([api.get<Doc<Res<ContentType>[]>>('api/v1/content-types'), me()]);
            setProjectId(session.projectId ?? '');
            setTypes(t.data.filter((x) => x.attributes.kind !== 'COMPONENT' && x.attributes.active));
        } catch (e) { setProblem(errorMessage(e)); }
    }
    useEffect(() => { load(); }, []);

    async function toggle(t: Res<ContentType>, publicRead: boolean) {
        const { apiId, name, description, fields } = t.attributes;
        setSaving(apiId);
        try {
            await api.put(`api/v1/content-types/${apiId}`, { name, description, fields, publicRead });
            invalidate('types');
            setTypes((all) => all?.map((x) => (x.id === t.id ? { ...x, attributes: { ...x.attributes, publicRead } } : x)) ?? null);
            toast.success(publicRead ? `Published ${name} can now be read without an API key.` : `${name} needs an API key again.`);
        } catch (e) { toast.error(errorMessage(e)); } finally { setSaving(null); }
    }

    return (
        <SettingsSection title="Public content" description="Let websites and apps read published content without an API key. Responses are cached for one minute, so your site stays fast during traffic peaks.">
            {problem && <div className="space-y-2"><p role="alert" className="text-sm">{problem}</p><Button type="button" size="sm" variant="outline" onClick={load}>Try again</Button></div>}
            {!types && !problem && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading content types…</p>}
            {types?.length === 0 && <p className="text-sm text-muted-foreground">Create a content type first.</p>}
            <ul className="divide-y">
                {types?.map((t) => {
                    const url = `${base}/${projectId}/${t.attributes.apiId}`;
                    return (
                        <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                            <Switch id={`public-${t.id}`} checked={!!t.attributes.publicRead} disabled={saving !== null} onCheckedChange={(on) => toggle(t, on)} />
                            <label htmlFor={`public-${t.id}`} className="min-w-32 flex-1 text-sm font-medium">{t.attributes.name}</label>
                            {t.attributes.publicRead && (
                                <span className="flex min-w-0 basis-full items-center gap-2">
                                    <code className="min-w-0 truncate text-xs text-muted-foreground">{url}</code>
                                    <Button type="button" size="icon-sm" variant="ghost" aria-label={`Copy the ${t.attributes.name} address`}
                                        onClick={() => navigator.clipboard.writeText(url).then(() => toast.success('Address copied.'), () => toast.error('Select the address and copy it by hand.'))}>
                                        <Copy className="size-4" />
                                    </Button>
                                </span>
                            )}
                        </li>
                    );
                })}
            </ul>
        </SettingsSection>
    );
}
