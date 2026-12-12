import { ChevronsUpDown, LogOut, Moon, Sun } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from '@/components/ui/sidebar';
import { useAppearance } from '@/hooks/use-appearance';
import { useIsMobile } from '@/hooks/use-mobile';
import { useSession } from '@/hooks/use-session';
import { selectProject, session } from '@/lib/session';
import { t } from '@/i18n';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROLE: Record<string, string> = { OWNER: 'Propietario', ADMIN: 'Administrador', EDITOR: 'Editor', MEMBER: 'Miembro', VIEWER: 'Lector' };

function initials(name: string): string {
    const parts = name.split(/[\s._@-]+/).filter(Boolean);
    if (parts.length === 0) return '?';
    return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[1][0]).toUpperCase();
}

export function NavUser() {
    const snap = useSession();
    const { state } = useSidebar();
    const isMobile = useIsMobile();
    const { theme, toggle } = useAppearance();
    const raw = snap?.username ?? '';
    const name = raw && !UUID_RE.test(raw) ? raw.split('@')[0] : 'Usuario';
    const role = snap?.role ? (ROLE[snap.role.toUpperCase()] ?? snap.role) : 'Sin rol';
    return (
        <SidebarMenu>
            <SidebarMenuItem>
                <DropdownMenu>
                    <SidebarMenuButton asChild size="lg" className="data-[state=open]:bg-sidebar-accent">
                        <DropdownMenuTrigger>
                            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-[color-mix(in_oklch,var(--primary),#f472b6_55%)] text-xs font-semibold uppercase text-primary-foreground">{initials(name)}</div>
                            <div className="grid flex-1 text-left text-sm leading-tight">
                                <span className="truncate font-medium">{name}</span>
                                <span className="truncate text-xs text-muted-foreground">{role}</span>
                            </div>
                            <ChevronsUpDown className="ml-auto size-4" />
                        </DropdownMenuTrigger>
                    </SidebarMenuButton>
                    <DropdownMenuContent className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg" align="end" side={isMobile ? 'bottom' : state === 'collapsed' ? 'left' : 'bottom'}>
                        <DropdownMenuGroup>
                            <DropdownMenuLabel className="space-y-1">
                                <div className="truncate text-sm font-medium">{raw || name}</div>
                                <Badge variant="secondary">{role}</Badge>
                            </DropdownMenuLabel>
                        </DropdownMenuGroup>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={toggle}>{theme === 'dark' ? <Sun /> : <Moon />}{theme === 'dark' ? 'Tema claro' : 'Tema oscuro'}</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => { selectProject(null); session.signOut(); }}><LogOut />{t('signOut')}</DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </SidebarMenuItem>
        </SidebarMenu>
    );
}
