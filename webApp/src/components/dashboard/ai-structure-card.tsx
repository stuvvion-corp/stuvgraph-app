import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import api from '@/lib/api';

type Field = { name: string; label: string; type: string; required?: boolean };
type Proposal = { apiId: string; name: string; description?: string | null; fields: Field[] };

const IDEAS = ['A blog with categories and authors', 'A restaurant menu with dishes and prices', 'A real estate catalog with listings'];

/** Asistente de IA: describe tu proyecto y propone el tipo de contenido (campos incluidos) para crearlo con un clic. */
export function AiStructureCard({ team }: { team: string }) {
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [proposal, setProposal] = useState<Proposal | null>(null);
    const [created, setCreated] = useState<string | null>(null);

    const propose = async () => {
        setBusy(true); setError(null); setProposal(null); setCreated(null);
        try { setProposal((await api.post<{ proposal: Proposal }>(`/${team}/ai/structure`, { description: text })).data.proposal); }
        catch (e) { setError(e instanceof Error ? e.message : 'The assistant could not answer. Try again.'); }
        finally { setBusy(false); }
    };
    const apply = async () => {
        if (!proposal) return;
        setBusy(true); setError(null);
        try { await api.post(`/${team}/ai/structure/apply`, { proposal }); setCreated(proposal.name); setProposal(null); setText(''); }
        catch (e) { setError(e instanceof Error ? e.message : 'Could not create the content type.'); }
        finally { setBusy(false); }
    };

    return (
        <section className="glass p-6">
            <header className="mb-3 flex items-center gap-3">
                <span className="glass-inset grid size-9 place-items-center rounded-lg text-primary"><Sparkles className="size-4" /></span>
                <div>
                    <h2 className="text-lg font-medium tracking-tight">AI assistant</h2>
                    <p className="text-sm text-muted-foreground">Describe what you are building and it designs the content structure for you.</p>
                </div>
            </header>
            <div className="flex flex-col gap-3 md:flex-row">
                <textarea
                    value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={2000}
                    placeholder="e.g. A blog about travel with categories, authors and a featured image"
                    className="min-h-[3.25rem] flex-1 resize-none rounded-lg border bg-card px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <Button onClick={propose} disabled={busy || text.trim().length < 5}>{busy && !proposal ? 'Thinking…' : 'Suggest structure'}</Button>
            </div>
            {!proposal && !created && (
                <div className="mt-3 flex flex-wrap gap-2">
                    {IDEAS.map((i) => <button key={i} type="button" onClick={() => setText(i)} className="glass-inset rounded-full px-3 py-1 text-xs text-muted-foreground hover:text-foreground">{i}</button>)}
                </div>
            )}
            {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
            {created && <p className="mt-3 text-sm text-success">“{created}” was created. Find it under Content.</p>}
            {proposal && (
                <div className="mt-4 rounded-xl border bg-card p-4">
                    <p className="font-medium">{proposal.name} <span className="text-xs text-muted-foreground">({proposal.apiId})</span></p>
                    {proposal.description && <p className="text-sm text-muted-foreground">{proposal.description}</p>}
                    <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                        {proposal.fields.map((f) => (
                            <li key={f.name} className="flex items-center justify-between rounded-md bg-muted px-3 py-1.5 text-sm">
                                <span>{f.label}{f.required ? ' *' : ''}</span><span className="text-xs text-muted-foreground">{f.type}</span>
                            </li>
                        ))}
                    </ul>
                    <div className="mt-4 flex gap-2">
                        <Button onClick={apply} disabled={busy}>{busy ? 'Creating…' : 'Create this structure'}</Button>
                        <Button variant="outline" onClick={propose} disabled={busy}>Try another</Button>
                    </div>
                </div>
            )}
        </section>
    );
}
