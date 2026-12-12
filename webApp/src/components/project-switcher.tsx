import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { useProject } from '@/hooks/use-project';
import { tenantPath } from '@/lib/tenant';

/** Cambia el proyecto activo (cabecera X-Project-Id de todas las llamadas). */
export function ProjectSwitcher() {
    const { projects, current, select, me } = useProject();
    const navigate = useNavigate();
    return (
        <SidebarMenu>
            <SidebarMenuItem>
                <DropdownMenu>
                    <SidebarMenuButton asChild className="data-[state=open]:bg-sidebar-accent">
                        <DropdownMenuTrigger>
                            <div className="grid flex-1 text-left text-sm leading-tight">
                                <span className="truncate text-xs text-muted-foreground">Proyecto</span>
                                <span className="truncate font-medium">{current?.attributes.name ?? 'Sin proyecto'}</span>
                            </div>
                            <ChevronsUpDown className="ml-auto size-4" />
                        </DropdownMenuTrigger>
                    </SidebarMenuButton>
                    <DropdownMenuContent className="min-w-56" align="start">
                        <DropdownMenuLabel>Proyectos de tu organización</DropdownMenuLabel>
                        {projects.map((p) => (
                            <DropdownMenuItem key={p.id} onClick={() => { select(p.id); navigate(tenantPath(p.attributes.slug)); }}>
                                {p.id === current?.id ? <Check /> : <span className="size-4" />}
                                <span className="truncate">{p.attributes.name}</span>
                            </DropdownMenuItem>
                        ))}
                        {me?.canManage && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => navigate('/projects?new=1')}><Plus />Nuevo proyecto</DropdownMenuItem>
                            </>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
            </SidebarMenuItem>
        </SidebarMenu>
    );
}
