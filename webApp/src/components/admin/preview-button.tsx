import { Link, usePage } from '@inertiajs/react';
import { ExternalLink, Loader2, MousePointerClick } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { VisualEditor } from '@/components/admin/visual-editor';
import { Button } from '@/components/ui/button';
import { api, errorMessage } from '@/platform/api';

type Preview = { data: { token: string; url: string | null; expiresAt: string } };

/** Abre la última versión guardada en el sitio del cliente, aunque no esté publicada. El enlace dura una hora. */
export function PreviewButton({ type, id, locale, onSave }: { type: string; id: string | number; locale: string; onSave: (done: () => void) => void }) {
    const teamSlug = (usePage().props as any).currentTeam.slug as string;
    const [busy, setBusy] = useState(false);
    const [missing, setMissing] = useState(false);
    const [visual, setVisual] = useState<string | null>(null);

    async function editVisually() {
        setBusy(true);
        try {
            const { data } = await api.post<Preview>(`api/v1/entries/${type}/${id}/preview`, { locale });
            setMissing(!data.url);
            setVisual(data.url);
        } catch (e) {
            toast.error(errorMessage(e));
        } finally {
            setBusy(false);
        }
    }

    async function open() {
        // La pestaña se abre durante el clic: si se abriera tras la respuesta, el navegador la bloquearía.
        const tab = window.open('', '_blank');
        if (tab) tab.opener = null;
        setBusy(true);
        try {
            const { data } = await api.post<Preview>(`api/v1/entries/${type}/${id}/preview`, { locale });
            setMissing(!data.url);
            if (!data.url) tab?.close();
            else if (tab) tab.location.replace(data.url);
            else toast.error('Your browser blocked the preview tab. Allow pop-ups for this site and try again.');
        } catch (e) {
            tab?.close();
            toast.error(errorMessage(e));
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="space-y-1.5">
            <Button type="button" variant="outline" onClick={open} disabled={busy} className="w-full text-sm font-medium">
                {busy ? <Loader2 className="size-4 animate-spin" /> : <ExternalLink className="size-4" />} Preview on site
            </Button>
            <Button type="button" variant="outline" onClick={editVisually} disabled={busy} className="hidden w-full text-sm font-medium lg:inline-flex">
                <MousePointerClick className="size-4" /> Edit visually
            </Button>
            {visual && <VisualEditor url={visual} onSave={onSave} onClose={() => setVisual(null)} />}
            <p className="text-xs text-muted-foreground" role={missing ? 'alert' : undefined}>
                {missing ? (
                    <>
                        Add your site’s preview URL in{' '}
                        <Link href={`/${teamSlug}/settings`} className="font-medium underline underline-offset-2">Settings › General</Link> first.
                    </>
                ) : (
                    'Opens the last saved version.'
                )}
            </p>
        </div>
    );
}
