import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { LoadError, Loading } from '@/components/admin/load-state';
import { SettingsSection } from '@/components/settings/settings-section';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useAction, useResource } from '@/hooks/use-resource';
import { slugify } from '@/lib/format';
import { api } from '@/platform/api';
import type { ApproverRole, Workflow } from '@/platform/types';

const ROLES: { value: ApproverRole; label: string }[] = [
    { value: 'EDITOR', label: 'Editors and above' },
    { value: 'ADMIN', label: 'Admins and owners' },
    { value: 'OWNER', label: 'Owners only' },
];
const MAX_STAGES = 5;

/** Clave estable por etapa: las aprobaciones ya hechas se guardan con ella, así que renombrar no la cambia. */
function withKeys(stages: Workflow['stages']): Workflow['stages'] {
    const used = new Set(stages.map((s) => s.key).filter(Boolean));
    return stages.map((s) => {
        if (s.key) return s;
        const base = slugify(s.name).slice(0, 40) || 'stage';
        let key = base;
        for (let n = 2; used.has(key); n++) key = `${base}-${n}`;
        used.add(key);
        return { ...s, key };
    });
}

export default function ApprovalsTab() {
    const { data, error, reload } = useResource<Workflow>('api/v1/workflow');
    const { busy, run } = useAction();
    const [form, setForm] = useState<Workflow | null>(null);
    useEffect(() => { if (data) setForm(data); }, [data]);

    if (error) return <LoadError message={error} onRetry={reload} />;
    if (!form) return <Loading />;

    const { stages } = form;
    const set = (i: number, patch: Partial<Workflow['stages'][number]>) => setForm({ ...form, stages: stages.map((s, n) => (n === i ? { ...s, ...patch } : s)) });
    const move = (i: number, by: number) => {
        const next = [...stages];
        [next[i], next[i + by]] = [next[i + by], next[i]];
        setForm({ ...form, stages: next });
    };
    const save = () => run(async () => {
        await api.put('api/v1/workflow', { ...form, stages: withKeys(stages) });
        await reload();
    }, stages.length ? 'Approval stages saved.' : 'Content can be published without approval.');

    return (
        <SettingsSection title="Approval stages" description="Content goes through these stages, in order, before anyone can publish it.">
            <div className="space-y-6">
                {stages.length === 0 && <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">No stages. Anyone who can publish does it directly.</p>}
                <ol className="space-y-2">
                    {stages.map((s, i) => (
                        <li key={i} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center">
                            <span className="w-5 shrink-0 text-sm text-muted-foreground">{i + 1}</span>
                            <Input aria-label={`Name of stage ${i + 1}`} value={s.name} maxLength={60} placeholder="Legal review" onChange={(e) => set(i, { name: e.target.value })} />
                            <Select value={s.role} onValueChange={(v) => set(i, { role: v as ApproverRole })}>
                                <SelectTrigger aria-label={`Who approves stage ${i + 1}`} className="sm:w-52"><SelectValue /></SelectTrigger>
                                <SelectContent position="popper">{ROLES.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent>
                            </Select>
                            <div className="flex shrink-0">
                                <Button type="button" size="icon" variant="ghost" aria-label={`Move stage ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-4" /></Button>
                                <Button type="button" size="icon" variant="ghost" aria-label={`Move stage ${i + 1} down`} disabled={i === stages.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-4" /></Button>
                                <Button type="button" size="icon" variant="ghost" aria-label={`Remove stage ${i + 1}`} onClick={() => setForm({ ...form, stages: stages.filter((_, n) => n !== i) })}><Trash2 className="size-4" /></Button>
                            </div>
                        </li>
                    ))}
                </ol>
                <Button type="button" variant="outline" size="sm" disabled={stages.length >= MAX_STAGES} onClick={() => setForm({ ...form, stages: [...stages, { key: '', name: '', role: 'ADMIN' }] })}>
                    <Plus className="size-4" /> Add stage
                </Button>
                {stages.length > 0 && (
                    <label className="flex items-center justify-between gap-4 rounded-lg border p-4">
                        <span>
                            <span className="block text-sm font-medium">People can approve their own changes</span>
                            <span className="block text-sm text-muted-foreground">Turn it off so someone else always has to look.</span>
                        </span>
                        <Switch checked={form.selfApproval} onCheckedChange={(v) => setForm({ ...form, selfApproval: v })} />
                    </label>
                )}
                <p className="text-sm text-muted-foreground">Saving content again after an approval asks for it again. The stages also apply to API keys, scheduled content and releases.</p>
                <Button type="button" onClick={save} disabled={busy || stages.some((s) => !s.name.trim())}>{busy ? 'Saving…' : 'Save stages'}</Button>
            </div>
        </SettingsSection>
    );
}
