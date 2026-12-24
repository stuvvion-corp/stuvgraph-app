import { Loader2, RefreshCw, Save, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';

/** Lleva al campo del editor que corresponde a `data-sg-field` del sitio: `title`, `content`… */
function focusField(field: string) {
    if (!/^[\w-]+$/.test(field)) return;
    const target = document.querySelector<HTMLElement>(`[data-sg="${field}"], [name="${field}"], [id="${field}"], [id$="-${field}"]`);
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const input = target.matches('input,textarea,select,[contenteditable="true"]') ? target : target.querySelector<HTMLElement>('input,textarea,select,[contenteditable="true"]');
    input?.focus({ preventScroll: true });
}

/**
 * El sitio del cliente al lado del editor. Si el sitio carga `visual-editing.js`, al tocar un texto marcado se enfoca su campo.
 * Solo se atienden mensajes del origen de la vista previa y de este marco.
 */
export function VisualEditor({ url, onSave, onClose }: { url: string; onSave: (done: () => void) => void; onClose: () => void }) {
    const frame = useRef<HTMLIFrameElement>(null);
    const [version, setVersion] = useState(0);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const origin = new URL(url).origin;
        const listen = (e: MessageEvent) => {
            if (e.origin !== origin || e.source !== frame.current?.contentWindow) return;
            if (e.data?.source === 'stuvgraph' && typeof e.data.field === 'string') focusField(e.data.field);
        };
        window.addEventListener('message', listen);
        // Deja la mitad derecha al sitio y esconde la columna de publicación para que el texto no quede estrecho.
        document.body.dataset.visualEditing = '';
        return () => { window.removeEventListener('message', listen); delete document.body.dataset.visualEditing; };
    }, [url]);

    function save() {
        setSaving(true);
        onSave(() => { setSaving(false); setVersion((v) => v + 1); });
        // Si la validación falla no hay respuesta correcta: el botón vuelve a estar disponible.
        setTimeout(() => setSaving(false), 15000);
    }

    return createPortal(
        <aside aria-label="Visual editing" className="fixed inset-y-0 right-0 z-50 flex w-1/2 flex-col border-l bg-background">
            <div className="flex items-center gap-2 border-b p-2">
                <Button type="button" size="sm" onClick={save} disabled={saving}>
                    {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Save draft and refresh
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setVersion((v) => v + 1)}><RefreshCw className="size-4" /> Reload</Button>
                <Button type="button" size="sm" variant="ghost" className="ml-auto" onClick={onClose} aria-label="Close visual editing"><X className="size-4" /></Button>
            </div>
            <iframe key={version} ref={frame} src={url} title="Site preview" className="min-h-0 w-full flex-1 bg-white" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" />
        </aside>,
        document.body,
    );
}
