import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AlertTriangle } from 'lucide-react';
import type { BillingSettings } from '@/types';

const LIMIT_LABELS: Record<string, string> = {
    api_requests: 'API requests / month',
    api_rps: 'API requests / second',
    entries: 'Content entries',
    content_types: 'Content types',
    team_members: 'Team members',
    locales: 'Languages',
    webhooks: 'Webhooks',
    api_keys: 'API keys',
    storage_gb: 'Storage (GB)',
    upload_mb: 'Max upload (MB)',
};

function fmt(date?: string | null) {
    return date ? new Date(date).toLocaleDateString() : null;
}

/**
 * Plan y cuotas de este proyecto. Elegir, cambiar o pagar un plan, métodos de pago y facturas se hacen en el portal de clientes
 * de STUVVION Management; este panel no cobra ni guarda datos de pago.
 */
export default function BillingTab({ data }: { data: BillingSettings }) {
    const { entitlements: ent, portalUrl } = data;
    const meta = ent.meta ?? {};
    const limits = Object.entries(ent.limits ?? {});

    return (
        <div className="space-y-6">
            <div>
                <h2 className="text-lg font-semibold">Plan & billing</h2>
                <p className="text-sm text-muted-foreground">
                    Your plan, payments and invoices are managed in the STUVVION customer portal.
                </p>
            </div>

            {meta.active === false && (
                <Alert className="border-amber-500/40 bg-amber-500/10">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>Your subscription is not active</AlertTitle>
                    <AlertDescription>
                        Status: {String(meta.status ?? 'unknown').toLowerCase()}. Open the customer portal to renew or fix payment.
                    </AlertDescription>
                </Alert>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 p-4">
                <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">Current plan</p>
                    <p className="text-base font-semibold capitalize">{meta.plan_key ?? '—'}</p>
                    <div className="flex flex-wrap gap-2">
                        {meta.status && <Badge variant="secondary">{String(meta.status).toLowerCase()}</Badge>}
                        {meta.trial_end && <Badge variant="outline">Trial ends {fmt(meta.trial_end)}</Badge>}
                        {meta.period_end && (
                            <Badge variant="outline">
                                {meta.cancel_at_period_end ? 'Ends' : 'Renews'} {fmt(meta.period_end)}
                            </Badge>
                        )}
                    </div>
                </div>

                {portalUrl && (
                    <Button asChild>
                        <a href={portalUrl} target="_blank" rel="noreferrer">
                            Manage plan & billing
                        </a>
                    </Button>
                )}
            </div>

            {limits.length > 0 && (
                <div className="rounded-lg border border-border/60">
                    <p className="border-b border-border/60 px-4 py-3 text-sm font-medium">Included in your plan</p>
                    <dl className="divide-y divide-border/60">
                        {limits.map(([key, value]) => (
                            <div key={key} className="flex items-center justify-between px-4 py-2.5 text-sm">
                                <dt className="text-muted-foreground">{LIMIT_LABELS[key] ?? key}</dt>
                                <dd className="font-medium tabular-nums">{value.toLocaleString()}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
            )}
        </div>
    );
}
