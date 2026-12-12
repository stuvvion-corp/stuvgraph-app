import { Boxes, FileText, Image, KeyRound, LayoutDashboard, Layers, Settings2, Webhook } from 'lucide-react';
import { Link } from 'react-router-dom';
import AppLogo from '@/components/app-logo';
import { NavMain, type NavItem } from '@/components/nav-main';
import { NavUser } from '@/components/nav-user';
import { ProjectSwitcher } from '@/components/project-switcher';
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { useProject } from '@/hooks/use-project';
import { useTo } from '@/lib/tenant';

export function AppSidebar() {
    const { me, types, can } = useProject();
    const to = useTo();
    const hasProject = !!me?.projectId;
    const content: NavItem[] = hasProject
        ? types.filter((t) => t.kind !== 'COMPONENT').map((t) => ({ title: t.name, to: to(`/content/${t.apiId}`), icon: FileText }))
        : [];
    const general: NavItem[] = hasProject ? [{ title: 'Inicio', to: to('/'), icon: LayoutDashboard, exact: true }] : [];
    const build: NavItem[] = hasProject ? [
        ...(can('content-types:read') ? [{ title: 'Tipos de contenido', to: to('/content-types'), icon: Layers }] : []),
        ...(can('media:read') ? [{ title: 'Medios', to: to('/media'), icon: Image }] : []),
    ] : [];
    const settings: NavItem[] = [
        { title: 'Proyectos', to: '/projects', icon: Boxes },
        ...(hasProject && can('webhooks:manage') ? [{ title: 'Webhooks', to: to('/webhooks'), icon: Webhook }] : []),
        ...(hasProject && me?.canManage ? [{ title: 'Claves API', to: to('/api-keys'), icon: KeyRound }] : []),
        ...(hasProject && me?.canManage ? [{ title: 'Ajustes del proyecto', to: to('/settings'), icon: Settings2 }] : []),
    ];
    return (
        <Sidebar collapsible="icon" variant="sidebar">
            <SidebarHeader>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton size="lg" asChild>
                            <Link to={hasProject ? to('/') : '/projects'}><AppLogo /></Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
                <ProjectSwitcher />
            </SidebarHeader>
            <SidebarContent>
                <NavMain label="General" items={general} />
                <NavMain label="Contenido" items={content} />
                <NavMain label="Construir" items={build} />
                <NavMain label="Configuración" items={settings} />
            </SidebarContent>
            <SidebarFooter><NavUser /></SidebarFooter>
        </Sidebar>
    );
}
