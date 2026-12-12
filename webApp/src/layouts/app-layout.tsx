import { Outlet, useMatches } from 'react-router-dom';
import type { Crumb } from '@/components/app-sidebar-header';
import { ProjectProvider } from '@/hooks/use-project';
import AppSidebarLayout from '@/layouts/app/app-sidebar-layout';

/** Los breadcrumbs viven en `handle.crumbs` de cada ruta. El proyecto activo envuelve toda el área privada. */
export default function AppLayout() {
    const matches = useMatches();
    const crumbs = [...matches].reverse().find((m) => (m.handle as { crumbs?: Crumb[] } | undefined)?.crumbs)?.handle as { crumbs: Crumb[] } | undefined;
    return (
        <ProjectProvider>
            <AppSidebarLayout breadcrumbs={crumbs?.crumbs ?? []}><Outlet /></AppSidebarLayout>
        </ProjectProvider>
    );
}
