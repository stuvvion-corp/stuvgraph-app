import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** `datetime-local` trabaja en la hora del navegador; la API guarda el instante. */
export const toLocalInput = (iso?: string | null) => {
    if (!iso) return '';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export function DateTimeField({ id, label, value, onChange }: { id: string; label: string; value: string | null; onChange: (iso: string | null) => void }) {
    return (
        <div className="space-y-1">
            <Label htmlFor={id} className="text-xs">{label}</Label>
            <Input id={id} type="datetime-local" value={toLocalInput(value)} min={toLocalInput(new Date().toISOString())}
                onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : null)} />
            <p className="text-xs text-muted-foreground">Your time zone: {Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
        </div>
    );
}
