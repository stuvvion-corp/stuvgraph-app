import { Button } from '@/components/ui/button';

const LABELS: Record<string, string> = { draft: 'Save draft', review: 'Send for review', scheduled: 'Schedule', archived: 'Save and archive' };

/** Guardar según el estado elegido y, en lo que ya está publicado, guardar sin que salga al sitio. */
export function SaveActions({ status, live, processing, onSave }: { status: string; live: boolean; processing: boolean; onSave: (intent: 'save' | 'pending') => void }) {
    const label = LABELS[status] ?? (live ? 'Save and publish changes' : 'Publish');
    return (
        <>
            <Button type="button" onClick={() => onSave('save')} disabled={processing} className="w-full font-medium">{processing ? 'Saving…' : label}</Button>
            {live && status === 'published' && (
                <Button type="button" variant="outline" onClick={() => onSave('pending')} disabled={processing} className="w-full text-sm font-medium">Save without publishing</Button>
            )}
        </>
    );
}
