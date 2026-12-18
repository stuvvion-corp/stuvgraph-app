import { usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { SidebarProvider } from '@/components/ui/sidebar';
import type { AppVariant } from '@/types';

type Props = {
    children: ReactNode;
    variant?: AppVariant;
};

export function AppShell({ children, variant = 'sidebar' }: Props) {
    const isOpen = usePage().props.sidebarOpen;

    if (variant === 'header') {
        return (
            <div className="flex min-h-screen w-full flex-col">{children}</div>
        );
    }

    // En tablet (768–1023px) arranca en modo icono para dejar sitio al contenido.
    const wide = typeof window === 'undefined' || window.innerWidth >= 1024;
    return <SidebarProvider defaultOpen={isOpen !== false && wide}>{children}</SidebarProvider>;
}
