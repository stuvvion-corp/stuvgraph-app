import { Head, router, useForm } from '@inertiajs/react';
import { Puzzle, Trash2 } from 'lucide-react';
import { useState } from 'react';
import pluginRoutes from '@/actions/App/Http/Controllers/Admin/PluginController';
import { Muted, StatusBadge } from '@/components/admin/cells';
import { ResourceHeader } from '@/components/admin/resource-header';
import { ConfirmDelete } from '@/components/admin/confirm-delete';
import { EmptyState } from '@/components/admin/load-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useCan } from '@/hooks/use-can';
import { useTeamSlug } from '@/hooks/use-team-slug';

type Plugin = {
    id: number;
    name: string;
    slug: string;
    version: string | null;
    author: string | null;
    description: string | null;
    is_active: boolean;
    url?: string | null;
};

export default function Index({ plugins }: { plugins: Plugin[] }) {
    const team = useTeamSlug();
    const canManage = useCan()('view_any_role');
    const [installing, setInstalling] = useState(false);
    const [removing, setRemoving] = useState<Plugin | null>(null);
    const form = useForm({ name: '', url: '', description: '' });
    const install = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(`/${team}/plugins`, { onSuccess: () => { form.reset(); setInstalling(false); } });
    };

    const toggle = (p: Plugin, active: boolean) =>
        router.post(pluginRoutes.toggle.url({ current_team: team, slug: p.slug }), { is_active: active }, { preserveScroll: true });

    return (
        <>
            <Head title="Plugins" />
            <div className="space-y-6 p-6">
                <ResourceHeader title="Plugins" description="Tools from other people, next to the post and page editor." icon={Puzzle} onCreate={canManage ? () => setInstalling(true) : undefined} createLabel="Install plugin" />

                {plugins.length === 0 ? (
                    <EmptyState title="No plugins installed">A plugin is a web page that opens beside the editor. It can read what you are writing and suggest changes, but it cannot see your session or save anything.</EmptyState>
                ) : (
                    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {plugins.map((p) => (
                            <Card key={p.id}>
                                <CardHeader>
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <CardTitle className="truncate">{p.name}</CardTitle>
                                            <CardDescription>{p.slug}{p.version ? ` · v${p.version}` : ''}</CardDescription>
                                        </div>
                                        <Switch
                                            checked={p.is_active}
                                            disabled={!canManage}
                                            onCheckedChange={(v) => toggle(p, v)}
                                            aria-label={`Toggle ${p.name}`}
                                        />
                                    </div>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                    <p className="text-sm text-muted-foreground">{p.description ?? 'No description.'}</p>
                                    <div className="flex items-center justify-between gap-2">
                                        <Muted className="min-w-0 truncate">{p.url ?? 'From your previous CMS. It does not run here.'}</Muted>
                                        <span className="flex shrink-0 items-center gap-1">
                                            <StatusBadge value={p.is_active ? 'Active' : 'Inactive'} tone={p.is_active ? 'green' : 'gray'} />
                                            {canManage && <Button size="icon" variant="ghost" aria-label={`Remove ${p.name}`} onClick={() => setRemoving(p)}><Trash2 className="size-4" /></Button>}
                                        </span>
                                    </div>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                )}
            </div>
            <Dialog open={installing} onOpenChange={setInstalling}>
                <DialogContent>
                    <form onSubmit={install} className="space-y-4">
                        <DialogHeader>
                            <DialogTitle>Install a plugin</DialogTitle>
                            <DialogDescription>It will receive the title, content and SEO of whatever is open in the editor. Only install plugins you trust.</DialogDescription>
                        </DialogHeader>
                        {([['name', 'Name', 'Readability checker', 80], ['url', 'Address', 'https://plugins.example.com/readability', 2048], ['description', 'What it does (optional)', '', 300]] as const).map(([field, label, placeholder, max]) => (
                            <div key={field} className="space-y-1.5">
                                <Label htmlFor={`plugin-${field}`}>{label}</Label>
                                <Input id={`plugin-${field}`} value={form.data[field]} maxLength={max} placeholder={placeholder} onChange={(e) => form.setData(field, e.target.value)} />
                                {form.errors[field] && <p role="alert" className="text-xs text-destructive">{form.errors[field]}</p>}
                            </div>
                        ))}
                        <DialogFooter><Button type="submit" disabled={form.processing}>Install</Button></DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
            <ConfirmDelete open={!!removing} title={`Remove ${removing?.name}?`} description="Your content does not change." confirmLabel="Remove" onCancel={() => setRemoving(null)}
                onConfirm={() => { router.delete(`/${team}/plugins/${removing!.slug}`); setRemoving(null); }} />
        </>
    );
}

Index.layout = { breadcrumbs: [{ title: 'Plugins', href: pluginRoutes.index.url() }] };