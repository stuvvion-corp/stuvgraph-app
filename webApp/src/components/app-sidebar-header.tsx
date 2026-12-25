import { Link, router, usePage } from '@inertiajs/react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { usePageHeaderSlot } from '@/components/page-header-slot';
import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import type { BreadcrumbItem as BreadcrumbItemType } from '@/types';

/**
 * Header fijo del contenido (comportamiento Nightwatch):
 *  - Siempre pegado arriba (`sticky`).
 *  - Sin scroll: transparente. Con scroll: fondo translúcido + backdrop blur + borde.
 *  - `title`: el último breadcrumb se muestra como título de página y los
 *    anteriores como rastro pequeño. Sin `title` se conserva el breadcrumb clásico.
 *  - A la derecha queda un hueco para las acciones de la página (<HeaderActions>).
 */
export function AppSidebarHeader({
    breadcrumbs = [],
    title = false,
}: {
    breadcrumbs?: BreadcrumbItemType[];
    title?: boolean;
}) {
    const { setActionsEl } = usePageHeaderSlot();
    const support = usePage<{ support?: { team_name: string } | null }>().props.support;
    const sentinelRef = useRef<HTMLDivElement>(null);
    const [stuck, setStuck] = useState(false);

    useEffect(() => {
        const el = sentinelRef.current;

        if (!el) {
            return;
        }

        const observer = new IntersectionObserver(
            ([entry]) => setStuck(!entry.isIntersecting),
            { threshold: 0 },
        );
        observer.observe(el);

        return () => observer.disconnect();
    }, []);

    const current = breadcrumbs[breadcrumbs.length - 1];
    const trail = breadcrumbs.slice(0, -1);
    const showTitle = title && current;

    return (
        <>
            <div
                ref={sentinelRef}
                aria-hidden
                className="pointer-events-none absolute inset-x-0 top-0 h-px"
            />
            <div className="sticky top-0 z-30 shrink-0">
                {support && (
                    <div role="status" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-b border-amber-500/30 bg-amber-500/15 px-4 py-2 text-sm backdrop-blur-xl">
                        <span>
                            <strong className="font-semibold">Support mode</strong> — you are managing <strong className="font-semibold">{support.team_name}</strong>. Every change is logged.
                        </span>
                        <button
                            type="button"
                            onClick={() => router.post('/platform/support/exit')}
                            className="rounded-md bg-amber-500/25 px-2.5 py-1 text-xs font-medium transition-colors hover:bg-amber-500/40"
                        >
                            Exit support mode
                        </button>
                    </div>
                )}
                <header
                    data-stuck={stuck}
                    className={cn(
                        'relative shrink-0 border-b transition-[background-color,border-color,backdrop-filter] duration-300 motion-reduce:transition-none',
                        showTitle ? 'min-h-14 md:h-[76px]' : 'min-h-14 md:group-has-data-[collapsible=icon]/sidebar-wrapper:min-h-12',
                        stuck
                            ? 'glass-float border-transparent'
                            : 'border-transparent bg-transparent',
                    )}
                >
                    {/* Escritorio: pliega el menú. Va pegado al menú, fuera del contenedor centrado, para no flotar en pantallas anchas */}
                    <SidebarTrigger className="absolute left-2 top-3.5 z-10 hidden md:inline-flex" />
                    <div
                        className={cn(
                            // El padding izquierdo reserva sitio al botón solo cuando el margen lateral no alcanza
                            'mx-auto flex h-full min-h-14 max-w-[1400px] flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2.5 transition-transform duration-300 ease-out motion-reduce:transition-none sm:px-6 md:flex-nowrap md:gap-4 md:py-0 md:pl-[clamp(2rem,calc(3rem-(100%-1400px)/2),3rem)] lg:pr-8',
                            showTitle && !stuck && 'md:translate-y-6',
                        )}
                    >
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                        {/* Único acceso a la navegación en móvil (hoja lateral) */}
                        <SidebarTrigger className="-ml-1 shrink-0 md:hidden" />
                        {showTitle ? (
                            <div className="min-w-0">
                                {trail.length > 0 && (
                                    <Breadcrumb>
                                        <BreadcrumbList className="gap-1.5 text-[13px] sm:gap-1.5">
                                            {trail.map((item, index) => (
                                                <Fragment key={`${item.title}-${index}`}>
                                                    <BreadcrumbItem>
                                                        <BreadcrumbLink asChild>
                                                            <Link
                                                                href={item.href}
                                                                className="rounded-md px-1.5 py-0.5 text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
                                                            >
                                                                {item.title}
                                                            </Link>
                                                        </BreadcrumbLink>
                                                    </BreadcrumbItem>
                                                    {index < trail.length - 1 && <BreadcrumbSeparator />}
                                                </Fragment>
                                            ))}
                                        </BreadcrumbList>
                                    </Breadcrumb>
                                )}
                                <h1 className="truncate text-[22px] font-semibold leading-tight tracking-tight sm:text-[26px]">
                                    {current.title}
                                </h1>
                            </div>
                        ) : (
                            <div className="flex min-w-0 items-center gap-2">
                                <Breadcrumbs breadcrumbs={breadcrumbs} />
                            </div>
                        )}
                        </div>

                        {/* En móvil las acciones bajan a su propia fila (scroll horizontal si no caben); vacío no ocupa espacio */}
                        <div ref={setActionsEl} className="no-scrollbar flex w-full min-w-0 items-center gap-3 overflow-x-auto empty:hidden *:shrink-0 md:w-auto md:shrink md:justify-end" />
                    </div>
                </header>
            </div>
        </>
    );
}