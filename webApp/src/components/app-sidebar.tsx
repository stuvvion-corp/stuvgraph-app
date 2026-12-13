import { BookOpen, Boxes, Code2, FileText, FolderOpen, Image, KeyRound, LayoutDashboard, Layers, Settings2, Webhook } from 'lucide-react';
import { Link } from 'react-router-dom';
import AppLogo from '@/components/app-logo';
import { NavMain, type NavItem } from '@/components/nav-main';
import { NavUser } from '@/components/nav-user';
import { ProjectSwitcher } from '@/components/project-switcher';
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { useProject } from '@/hooks/use-project';
import { useTo } from '@/lib/tenant';

const DOCS = 'https://stuvvion.com/es/docs';

/** Barra lateral con la misma disposición del CMS original (cabecera, grupos plegables y pie con documentación). */
export function AppSidebar() {
    const { me, types, can } = useProject();
    const to = useTo();
    const hasProject = !!me?.projectId;
    const settingsChildren: NavItem[] = [
        ...(hasProject && me?.canManage ? [{ title: 'Ajustes del proyecto', to: to('/settings'), icon: Settings2 }] : []),
        ...(hasProject && can('webhooks:manage') ? [{ title: 'Webhooks', to: to('/webhooks'), icon: Webhook }] : []),
        ...(hasProject && me?.canManage ? [{ title: 'Claves API', to: to('/api-keys'), icon: KeyRound }] : []),
        { title: 'Proyectos', to: '/projects', icon: Boxes },
    ];
    const items: NavItem[] = hasProject ? [
        { title: 'Inicio', to: to('/'), icon: LayoutDashboard, exact: true },
        {
            title: 'Contenido', to: to('/content'), icon: FolderOpen, children: [
                ...types.filter((t) => t.kind !== 'COMPONENT').map((t) => ({ title: t.name, to: to(`/content/${t.apiId}`), icon: FileText })),
                ...(can('content-types:read') ? [{ title: 'Tipos de contenido', to: to('/content-types'), icon: Layers }] : []),
            ],
        },
        ...(can('media:read') ? [{ title: 'Medios', to: to('/media'), icon: Image }] : []),
        { title: 'Ajustes', to: to('/settings'), icon: Settings2, children: settingsChildren },
    ] : [{ title: 'Proyectos', to: '/projects', icon: Boxes }];
    const docs = [{ title: 'REST Docs', href: `${DOCS}/rest`, icon: BookOpen }, { title: 'GraphQL Docs', href: `${DOCS}/graphql`, icon: Code2 }];
    return (
        <Sidebar collapsible="icon" variant="sidebar">
            <SidebarHeader className="mb-2 border-b border-sidebar-border/50">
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
                <NavMain items={items} />
            </SidebarContent>
            <SidebarFooter className="mt-2 border-t border-sidebar-border/50">
                <ul className="flex flex-col gap-0.5">
                    {docs.map((d) => (
                        <li key={d.href}>
                            <a href={d.href} target="_blank" rel="noreferrer" title={d.title}
                                className="flex items-center gap-2 rounded-md p-2 text-sm text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground group-data-[collapsible=icon]:size-8">
                                <d.icon className="size-4 shrink-0" /><span className="truncate group-data-[collapsible=icon]:hidden">{d.title}</span>
                            </a>
                        </li>
                    ))}
                </ul>
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}
