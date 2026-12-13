import { ChevronRight, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useSidebar } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';

export type NavItem = { title: string; to: string; icon: LucideIcon; exact?: boolean; children?: NavItem[] };

const isActive = (pathname: string, item: NavItem) =>
    item.exact ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`);

const ITEM = 'group/nav-item flex w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left text-sm transition-colors text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:p-2';
const ACTIVE = 'bg-sidebar-accent font-medium text-sidebar-accent-foreground';

/** Navegación plana con grupos plegables, con el mismo estilo del CMS original. */
export function NavMain({ items }: { items: NavItem[] }) {
    return (
        <ul className="flex w-full min-w-0 flex-col gap-0.5 px-2">
            {items.map((item) => <NavGroupItem key={item.title} item={item} />)}
        </ul>
    );
}

function NavGroupItem({ item }: { item: NavItem }) {
    const { pathname } = useLocation();
    const { state, isMobile } = useSidebar();
    const children = item.children ?? [];
    const childActive = children.some((c) => isActive(pathname, c));
    const [open, setOpen] = useState(true);

    if (children.length === 0) {
        const active = isActive(pathname, item);
        return (
            <li>
                <Link to={item.to} title={item.title} className={cn(ITEM, active && ACTIVE)}>
                    <item.icon className={cn('size-4 shrink-0', active && 'text-primary')} />
                    <span className="truncate group-data-[collapsible=icon]:hidden">{item.title}</span>
                </Link>
            </li>
        );
    }

    if (state === 'collapsed' && !isMobile) {
        return (
            <li>
                <DropdownMenu>
                    <DropdownMenuTrigger title={item.title} className={cn(ITEM, childActive && ACTIVE)}>
                        <item.icon className={cn('size-4 shrink-0', childActive && 'text-primary')} />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent side="right" align="start" className="min-w-48">
                        <DropdownMenuLabel>{item.title}</DropdownMenuLabel>
                        {children.map((c) => (
                            <DropdownMenuItem key={c.to} asChild><Link to={c.to}><c.icon className="size-3.5" />{c.title}</Link></DropdownMenuItem>
                        ))}
                    </DropdownMenuContent>
                </DropdownMenu>
            </li>
        );
    }

    return (
        <Collapsible asChild open={open} onOpenChange={setOpen}>
            <li>
                <CollapsibleTrigger className={cn(ITEM, childActive && 'font-medium')}>
                    <item.icon className={cn('size-4 shrink-0', childActive && 'text-primary')} />
                    <span className="flex-1 truncate">{item.title}</span>
                    <ChevronRight className={cn('size-3.5 shrink-0 transition-transform', open && 'rotate-90')} />
                </CollapsibleTrigger>
                <CollapsibleContent>
                    <ul className="ml-4 mt-0.5 flex flex-col gap-0.5 border-l border-sidebar-border pl-3">
                        {children.map((c) => {
                            const active = isActive(pathname, c);
                            return (
                                <li key={c.to}>
                                    <Link to={c.to} className={cn('group/nav-link flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground', active ? ACTIVE : 'text-sidebar-foreground/80')}>
                                        <c.icon className={cn('size-3.5 shrink-0', active && 'text-primary')} />
                                        <span className="truncate">{c.title}</span>
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                </CollapsibleContent>
            </li>
        </Collapsible>
    );
}
