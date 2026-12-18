import { Link } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

type Props = {
    title: string;
    description?: string;
    icon?: LucideIcon;
    action?: { label: string; href: string };
};

export default function PageHeader({ title, description, icon: Icon, action }: Props) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
                {Icon && (
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card shadow-sm">
                        <Icon className="h-4 w-4 text-muted-foreground" />
                    </div>
                )}
                <div>
                    <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>
                    {description && <p className="text-sm text-muted-foreground">{description}</p>}
                </div>
            </div>
            {action && (
                <Link
                    href={action.href}
                    className="shrink-0 rounded-[10px] bg-primary px-4 py-2 text-sm font-medium whitespace-nowrap text-primary-foreground hover:bg-primary/90"
                >
                    {action.label}
                </Link>
            )}
        </div>
    );
}