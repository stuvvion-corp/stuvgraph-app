import { isValidElement, useEffect, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import AppLayout from '@/layouts/app-layout';
import SettingsLayout from '@/layouts/settings/layout';
import { store, visit } from './core';

type LayoutComponent = ComponentType<any>;

/** Layout por defecto según el nombre de la página (igual que createInertiaApp del CMS). */
function defaultLayouts(name: string): LayoutComponent[] {
    if (name === 'onboarding/index') return [];
    if (name.startsWith('settings/') || name.startsWith('teams/')) return [AppLayout, SettingsLayout];
    return [AppLayout];
}

function wrap(name: string, Page: ComponentType<any> & { layout?: unknown }, props: Record<string, any>): ReactNode {
    const page = <Page {...props} />;
    const layout = Page.layout;
    if (typeof layout === 'function') {
        // Puede ser un envoltorio `(page) => <AppLayout>{page}</AppLayout>` o una función que devuelve props del layout.
        const asWrapper = (layout as (p: unknown) => unknown)(page);
        if (isValidElement(asWrapper)) return asWrapper;
        const layoutProps = (layout as (p: unknown) => Record<string, unknown>)(props) ?? {};
        return defaultLayouts(name).reduceRight<ReactNode>((child, L) => <L {...layoutProps}>{child}</L>, page);
    }
    if (Array.isArray(layout)) return (layout as LayoutComponent[]).reduceRight<ReactNode>((child, L) => <L>{child}</L>, page);
    const layoutProps = layout && typeof layout === 'object' ? (layout as Record<string, unknown>) : {};
    return defaultLayouts(name).reduceRight<ReactNode>((child, L) => <L {...layoutProps}>{child}</L>, page);
}

/** Pinta la página del CMS correspondiente a la URL actual; las visitas internas pasan por el servidor del navegador. */
export function InertiaApp() {
    const location = useLocation();
    const navigate = useNavigate();
    const resolved = useSyncExternalStore(store.subscribe, store.get, store.get);

    useEffect(() => { store.bindNavigate((url, replace) => navigate(url, { replace })); }, [navigate]);

    const url = location.pathname + location.search;
    useEffect(() => {
        if (store.get()?.page.url === url) return;
        void visit(url, { replace: true, preserveScroll: false });
    }, [url]);

    if (!resolved) {
        return <div className="flex min-h-svh items-center justify-center text-sm text-muted-foreground">Cargando…</div>;
    }
    return <>{wrap(resolved.page.component, resolved.component, resolved.page.props)}</>;
}
