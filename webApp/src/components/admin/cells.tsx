import { CircleCheck, CircleX, LoaderCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { humanize } from '@/lib/format';
import { cn } from '@/lib/utils';

const tones = {
    green: '[&>svg]:fill-green-500 [&>svg]:text-background dark:[&>svg]:fill-green-400',
    blue: '[&>svg]:text-blue-500',
    amber: '[&>svg]:text-amber-500',
    red: '[&>svg]:text-red-500',
    gray: '',
} as const;

export type Tone = keyof typeof tones;

const statusTone: Record<string, Tone> = {
    new: 'amber', pending: 'amber', unfulfilled: 'amber',
    processing: 'blue', authorized: 'blue', shipped: 'blue', partially_shipped: 'blue', initiate: 'blue',
    completed: 'green', paid: 'green', delivered: 'green', partially_delivered: 'green', success: 'green', capture: 'green',
    cancelled: 'red', voided: 'red', failed: 'red', refunded: 'red', partially_refunded: 'red', returned: 'red', partially_returned: 'red', refund: 'red',
    archived: 'gray',
};

export function Muted({ children, className }: { children: ReactNode; className?: string }) {
    return <span className={cn('text-xs text-muted-foreground', className)}>{children}</span>;
}

export function StatusBadge({ value, tone }: { value?: string | null; tone?: Tone }) {
    if (!value) return <Muted>—</Muted>;

    const applied = tone ?? statusTone[value] ?? 'gray';
    const Icon = applied === 'green' ? CircleCheck : applied === 'red' ? CircleX : LoaderCircle;

    return (
        <Badge variant="outline" className={cn('px-1.5 text-muted-foreground', tones[applied])}>
            <Icon />
            {humanize(value)}
        </Badge>
    );
}

export function EnabledBadge({ enabled, on = 'Enabled', off = 'Disabled' }: { enabled: boolean; on?: string; off?: string }) {
    return <StatusBadge value={enabled ? on : off} tone={enabled ? 'green' : 'gray'} />;
}

export function NameCell({ title, subtitle }: { title: ReactNode; subtitle?: ReactNode }) {
    return (
        <div className="min-w-0">
            <p className="truncate font-bold text-foreground">{title}</p>
            {subtitle ? <p className="truncate text-xs text-muted-foreground">{subtitle}</p> : null}
        </div>
    );
}