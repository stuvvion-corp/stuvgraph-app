import { Loader2, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/platform/api';

/** Pide una sugerencia a la IA y la deja en el formulario, sin guardar. */
export function SuggestButton({ label, onSuggest, disabled }: { label: string; onSuggest: () => Promise<void>; disabled?: boolean }) {
    const [busy, setBusy] = useState(false);
    async function run() {
        setBusy(true);
        try { await onSuggest(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
    }
    return (
        <Button type="button" variant="outline" size="sm" onClick={run} disabled={busy || disabled}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} {label}
        </Button>
    );
}
