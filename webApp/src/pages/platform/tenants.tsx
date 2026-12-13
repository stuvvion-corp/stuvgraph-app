import { Head, router } from '@inertiajs/react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Tenant = {
    id: string;
    name: string;
    owner_email: string;
    status: string;
    domain: string | null;
    created_at: string | null;
};

type Props = {
    tenants: { data: Tenant[] };
    search: string;
};

export default function PlatformTenants({ tenants, search }: Props) {
    const [reason, setReason] = useState<Record<string, string>>({});
    const [q, setQ] = useState(search);

    const startSupport = (id: string) => {
        router.post(`/platform/tenants/${id}/support`, { reason: reason[id] ?? '' });
    };

    return (
        <>
            <Head title="Tenants" />
            <div className="space-y-4 p-6">
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        router.get('/platform/tenants', { q }, { preserveState: true });
                    }}
                >
                    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or owner email" />
                </form>

                <table className="w-full text-sm">
                    <thead>
                        <tr className="text-left text-muted-foreground">
                            <th>Tenant</th>
                            <th>Owner</th>
                            <th>Status</th>
                            <th>Support (reason required)</th>
                        </tr>
                    </thead>
                    <tbody>
                        {tenants.data.map((t) => (
                            <tr key={t.id} className="border-t">
                                <td className="py-2">
                                    {t.name}
                                    <div className="text-xs text-muted-foreground">{t.domain}</div>
                                </td>
                                <td>{t.owner_email}</td>
                                <td>{t.status}</td>
                                <td className="flex gap-2 py-2">
                                    <Input
                                        value={reason[t.id] ?? ''}
                                        onChange={(e) => setReason({ ...reason, [t.id]: e.target.value })}
                                        placeholder="Why do you need access? (min 10 chars)"
                                    />
                                    <Button
                                        disabled={t.status !== 'ready' || (reason[t.id] ?? '').trim().length < 10}
                                        onClick={() => startSupport(t.id)}
                                    >
                                        Support
                                    </Button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </>
    );
}
