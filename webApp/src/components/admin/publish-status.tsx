import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export const STATUS_LABELS: Record<string, string> = { draft: 'Draft', review: 'In review', scheduled: 'Scheduled', published: 'Published', archived: 'Archived' };

/** `datetime-local` trabaja en la hora del navegador; la API guarda el instante. */
const toLocalInput = (iso?: string | null) => {
    if (!iso) return '';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

/** Estado de una entrada: borrador, en revisión, programada con fecha, publicada o archivada. */
export function PublishStatus({ status, publishAt, onChange, error }: {
    status: string;
    publishAt?: string | null;
    onChange: (patch: { status?: string; publish_at?: string | null }) => void;
    error?: string;
}) {
    return (
        <>
            <Select value={status} onValueChange={(v) => onChange({ status: v })}>
                <SelectTrigger aria-label="Status" className="w-[150px] rounded-full py-1 text-xs"><SelectValue placeholder="Select status" /></SelectTrigger>
                <SelectContent position="popper" align="end">
                    {Object.entries(STATUS_LABELS).map(([value, label]) => <SelectItem key={value} value={value} className="cursor-pointer text-xs">{label}</SelectItem>)}
                </SelectContent>
            </Select>
            {status === 'scheduled' && (
                <div className="basis-full space-y-1 pt-3">
                    <Label htmlFor="publish-at" className="text-xs">Publish on</Label>
                    <input id="publish-at" type="datetime-local" value={toLocalInput(publishAt)} min={toLocalInput(new Date().toISOString())}
                        onChange={(e) => onChange({ publish_at: e.target.value ? new Date(e.target.value).toISOString() : null })}
                        className="w-full rounded-md border border-sidebar-border/70 bg-white px-3 py-2 text-sm dark:bg-neutral-800" />
                    <p className="text-xs text-muted-foreground">Your time zone: {Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
                    {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
                </div>
            )}
        </>
    );
}
