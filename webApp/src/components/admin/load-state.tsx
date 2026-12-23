import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
    return (
        <div className="space-y-3 rounded-lg border p-4">
            <p role="alert" className="text-sm">{message}</p>
            <Button type="button" size="sm" variant="outline" onClick={onRetry}>Try again</Button>
        </div>
    );
}

export function Loading({ children = 'Loading…' }: { children?: ReactNode }) {
    return <p role="status" className="flex items-center gap-2 p-4 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> {children}</p>;
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
    return (
        <div className="rounded-lg border border-dashed px-6 py-12 text-center">
            <p className="text-sm font-medium">{title}</p>
            {children && <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{children}</p>}
        </div>
    );
}
