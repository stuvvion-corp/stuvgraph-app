import { Head, router } from '@inertiajs/react';
import { WebAnalytics } from '@/pages/observability/web';
import { useCall } from '@/pages/observability/shared';

/** Visitas y Web Vitals de los sitios conectados del proyecto. */
export default function Index({ base }: { base: string }) {
    const call = useCall(`${base}/data`);

    return (
        <>
            <Head title="Analytics" />
            <div className="w-full space-y-6 p-4 sm:p-6">
                <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
                    <h1 className="text-3xl font-semibold tracking-tight">Analytics</h1>
                    <p className="text-sm text-muted-foreground">Visits to your connected sites</p>
                </div>
                <WebAnalytics call={call} onConnect={() => router.visit(`${base}?tab=sites`)} />
            </div>
        </>
    );
}

Index.layout = { breadcrumbs: [{ title: 'Analytics', href: '/analytics' }] };
