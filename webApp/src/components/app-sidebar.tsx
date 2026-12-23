import { Link, usePage } from '@inertiajs/react';
import { NavFooter } from '@/components/nav-footer';
import { NavUser } from '@/components/nav-user';
import { TeamSwitcher } from '@/components/team-switcher';
import {
    Sidebar, SidebarContent, SidebarFooter, SidebarHeader,
    SidebarMenu, SidebarMenuButton, SidebarMenuItem,
} from '@/components/ui/sidebar';
import { hrefToString } from '@/lib/utils';
import { dashboard } from '@/routes';
import { index as analyticsIndex } from '@/routes/admin/analytics';
import { index as postsIndex } from '@/routes/admin/posts';
import { index as pagesIndex } from '@/routes/admin/pages';
import { index as legalsIndex } from '@/routes/admin/legals';
import { index as categoriesIndex } from '@/routes/admin/categories';
import { index as aiInsightsIndex } from '@/routes/admin/ai-insights';
import { index as cptIndex } from '@/routes/admin/cpt/entries';
import { index as acfIndex } from '@/routes/admin/acf';
import { index as settingsIndex } from '@/routes/admin/settings';
import { index as indexUsers } from '@/routes/admin/users';
import { index as indexRoles } from '@/routes/admin/roles';
import { index as indexPermissions } from '@/routes/admin/permissions';
import type { LinkHref, NavItem, Team } from '@/types';
import { ThemeSwitcher } from './theme-switcher';
import { IconSvgElement } from '@hugeicons/react';
import {
    AiCloudIcon,
    AiMagicIcon,
    PackageSentIcon,
    PuzzleIcon,
    TestTube01Icon,
    Analytics02Icon,
    Activity01Icon,
    SeoIcon,
    ApiIcon,
    BookOpen02Icon,
    DashboardSpeed02Icon,
    DatabaseIcon,
    File01Icon,
    File02Icon,
    GridViewIcon,
    Globe02Icon,
    Layers01Icon,
    LegalDocument01Icon,
    Settings02Icon,
    ShoppingBag01Icon,
    UserLock01Icon,
    UserMultipleIcon,
    UserShield01Icon,
} from '@hugeicons/core-free-icons';
import NavGroupItem from './sidebar/nav-group-item';
import SettingsSidebar, { isSettingsPath } from '@/components/settings/settings-sidebar';
import { useEntitlements } from '@/hooks/use-entitlements';


interface NavGroup {
    title: string;
    icon: IconSvgElement;
    href?: LinkHref;
    onClick?: () => void;
    children?: NavItem[];
}

function AppSidebarContent() {
    const page = usePage();

    const { currentTeam, standaloneModules = [] } = page.props as {
        currentTeam?: Team | null;
        standaloneModules?: Array<{
            id: number; title: string; slug: string; label: string; icon: string;
        }>;
    };

    const teamSlug = (currentTeam as Team)!.slug;
    const { auth } = page.props as any;
    const userRoles = auth?.user?.roles?.map((r: any) => (typeof r === 'string' ? r : r?.name)) || [];
    const userPermissions = auth?.user?.permissions || [];
    const isOwner = userRoles.includes('Owner');
    const hasPermission = (permission: string) => isOwner || userPermissions.includes(permission);
    const navPermissionMap: Record<string, string> = {
        Posts: 'view_any_post',
        Pages: 'view_any_page',
        'Field Groups': 'view_any_cpt',
        Legals: 'view_any_legal',
        Categories: 'view_any_category',
        Plugins: 'view_any_plugin',
        Releases: 'update_post',
        'A/B tests': 'update_post',
        'Bulk AI': 'view_any_ai_insight',
        'AI Insights': 'view_any_ai_insight',
        Analytics: 'view_any_analytics',
        'SEO tools': 'view_any_analytics',
        Observability: 'view_observability',
        Settings: 'view_any_setting',
        Users: 'view_any_user',
        Roles: 'view_any_role',
        Permissions: 'view_any_permission',
    };

    const canSeeNavItem = (title: string): boolean => {
        if (title === 'Dashboard' || title === 'Preferences') return true;

        const requiredModule = navModuleMap[title];
        if (requiredModule && !hasModule(requiredModule)) return false;

        if (userRoles.length === 0) return import.meta.env.DEV;

        const permission = navPermissionMap[title];
        if (!permission) return true;
        return hasPermission(permission);
    };

    const currentPath = new URL(
        page.url,
        typeof window !== 'undefined' ? window.location.origin : 'http://localhost'
    ).pathname;
    const dashboardUrl = currentTeam
        ? dashboard(currentTeam.slug)
        : '/';

    const { hasModule } = useEntitlements();

    const navModuleMap: Record<string, string> = {
        // CMS
        Content: 'cms', Posts: 'cms', Pages: 'cms', 'Field Groups': 'cms', Legals: 'cms', Categories: 'cms',
        Languages: 'multilanguage',
        // Otros
        'AI Insights': 'ai_insights', Analytics: 'analytics', 'SEO tools': 'analytics',
    };

    if (isSettingsPath(currentPath, teamSlug)) {
        return <SettingsSidebar teamSlug={teamSlug} dashboardUrl={dashboardUrl} />;
    }

    const isActive = (href: LinkHref) => {
        const url = hrefToString(href);
        if (!url) return false;
        return currentPath === url || currentPath.startsWith(url + '/');
    };

    const isGroupActive = (group: NavGroup) => {
        if (group.href && isActive(group.href)) return true;
        return group.children?.some(child =>
            'href' in child && child.href ? isActive(child.href) : false
        ) ?? false;
    };

    const iconMap = {
        Layers: Layers01Icon, Globe: Globe02Icon, Database: DatabaseIcon,
        FileText: File01Icon, ShoppingBag: ShoppingBag01Icon,
    };

    const dynamicModules: NavGroup[] = hasModule('cms')
        ? standaloneModules.map((module) => ({
            title: module.label,
            icon: iconMap[module.icon as keyof typeof iconMap] ?? Layers01Icon,
            href: cptIndex([teamSlug, module.slug]),
        }))
        : [];

    const navGroups: NavGroup[] = [
        { title: 'Dashboard', icon: DashboardSpeed02Icon, href: dashboardUrl },
        // Solo super admin: panel de toda la plataforma
        ...(page.props.auth?.user?.is_super_admin
            ? [{ title: 'Platform', icon: UserShield01Icon, href: '/platform' }]
            : []),
        {
            title: 'Content',
            icon: File02Icon,
            children: [
                { title: 'Posts', href: postsIndex(teamSlug), icon: BookOpen02Icon },
                { title: 'Pages', href: pagesIndex(teamSlug), icon: File01Icon },
                { title: 'Field Groups', href: acfIndex(teamSlug), icon: Layers01Icon },
                { title: 'Categories', href: categoriesIndex(teamSlug), icon: GridViewIcon },
                { title: 'Legals', href: legalsIndex(teamSlug), icon: LegalDocument01Icon },
                { title: 'Releases', href: `/${teamSlug}/releases`, icon: PackageSentIcon },
                { title: 'A/B tests', href: `/${teamSlug}/experiments`, icon: TestTube01Icon },
                { title: 'Bulk AI', href: `/${teamSlug}/ai-jobs`, icon: AiMagicIcon },
            ],
        },
        ...dynamicModules,
        { title: 'AI Insights', icon: AiCloudIcon, href: aiInsightsIndex(teamSlug) },
        { title: 'Analytics', icon: Analytics02Icon, href: analyticsIndex(teamSlug) },
        { title: 'SEO tools', icon: SeoIcon, href: `/${teamSlug}/seo` },
        { title: 'Observability', icon: Activity01Icon, href: `/${teamSlug}/observability` },
        { title: 'Plugins', icon: PuzzleIcon, href: `/${teamSlug}/plugins` },
        {
            title: 'Settings',
            icon: Settings02Icon,
            href: settingsIndex(teamSlug),
        },
        {
            title: 'Users',
            icon: UserMultipleIcon,
            href: indexUsers(teamSlug),
        },
        {
            title: 'Roles',
            icon: UserShield01Icon,
            href: indexRoles(teamSlug),
        },
        {
            title: 'Permissions',
            icon: UserLock01Icon,
            href: indexPermissions(teamSlug),
        },
    ];

    const filteredNavGroups: NavGroup[] = navGroups
        .filter((group) => canSeeNavItem(group.title))
        .map((group) => {
            if (!group.children) return group;
            const filteredChildren = group.children.filter((child) =>
                'title' in child ? canSeeNavItem(child.title) : true
            );
            return { ...group, children: filteredChildren };
        })
        .filter((group) => {
            // Si un grupo padre solo existía para agrupar children y quedó vacío, lo ocultamos
            if (group.children) return group.children.length > 0;
            return true;
        });

    const userLang = typeof window !== 'undefined' && navigator.language.startsWith('es') ? 'es' : 'en';

    const footerNavItems: NavItem[] = [
        { title: 'REST Docs', href: `https://stuvvion.com/${userLang}/docs/rest`, icon: ApiIcon },
        { title: 'GraphQL Docs', href: `https://stuvvion.com/${userLang}/docs/graphql`, icon: DatabaseIcon },
    ];

    return (
        <>
            <Sidebar collapsible="icon" variant="sidebar">
                <SidebarHeader className='border-b border-sidebar-border/50 mb-2'>
                    <SidebarMenu>
                        <SidebarMenuItem>
                            <TeamSwitcher inHeader className="max-w-auto" />
                        </SidebarMenuItem>
                    </SidebarMenu>
                </SidebarHeader>

                <SidebarContent>
                    <div className="px-2 py-0">
                        <ul className="flex w-full min-w-0 flex-col gap-0.5">
                            {filteredNavGroups.map((group) => (
                                <NavGroupItem
                                    key={group.title}
                                    group={group as any}
                                    isActive={isActive}
                                    isGroupActive={isGroupActive(group)}
                                />
                            ))}
                        </ul>
                        <ThemeSwitcher />
                    </div>
                </SidebarContent>

                <SidebarFooter className='border-t border-sidebar-border/50 mt-2'>
                    <NavFooter items={footerNavItems} className="mt-auto" />
                    <NavUser />
                </SidebarFooter>
            </Sidebar>
        </>
    );
}

/** Sin workspace activo (p. ej. cuenta recién creada, projectId nulo) solo se muestra el selector de equipo y el usuario. */
export function AppSidebar() {
    const { currentTeam } = usePage().props as { currentTeam?: Team | null };
    if (currentTeam) return <AppSidebarContent />;
    return (
        <Sidebar collapsible="icon" variant="sidebar">
            <SidebarHeader className="border-b border-sidebar-border/50 mb-2">
                <SidebarMenu>
                    <SidebarMenuItem>
                        <TeamSwitcher inHeader className="max-w-auto" />
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>
            <SidebarContent />
            <SidebarFooter className="border-t border-sidebar-border/50 mt-2">
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}
