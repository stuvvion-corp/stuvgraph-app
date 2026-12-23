import { StatusBadge, type Tone } from './cells';
import { DateTimeField } from './date-time-field';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export const STATUS_LABELS: Record<string, string> = { draft: 'Draft', review: 'In review', scheduled: 'Scheduled', published: 'Published', archived: 'Archived' };

const TONES: Record<string, Tone> = { published: 'green', scheduled: 'blue', review: 'amber' };

export function DocStatus({ status, pending }: { status: string; pending?: boolean }) {
    return (
        <span className="flex flex-wrap items-center gap-1">
            <StatusBadge value={STATUS_LABELS[status] ?? status} tone={TONES[status] ?? 'gray'} />
            {pending && <StatusBadge value="Unpublished changes" tone="amber" />}
        </span>
    );
}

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
                    <DateTimeField id="publish-at" label="Publish on" value={publishAt ?? null} onChange={(publish_at) => onChange({ publish_at })} />
                    {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
                </div>
            )}
        </>
    );
}
