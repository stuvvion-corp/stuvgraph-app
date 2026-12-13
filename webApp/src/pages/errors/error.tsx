import { Head, Link } from '@inertiajs/react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

/** Error al cargar una pantalla (permiso, no encontrado o servicio caído), dentro del layout del panel. */
export default function ErrorPage({ status, message, currentTeam }: { status: number; message: string; currentTeam?: { slug: string } | null }) {
    const title = status === 404 ? 'No encontrado' : status === 403 ? 'Sin permiso' : status === 401 ? 'Sesión no válida' : 'No se pudo cargar';
    return (
        <div className="p-6">
            <Head title={title} />
            <Alert variant="destructive">
                <AlertTitle>{title}</AlertTitle>
                <AlertDescription>
                    {message}{' '}
                    {currentTeam && <Link href={`/${currentTeam.slug}/dashboard`} className="underline underline-offset-4">Volver al panel</Link>}
                </AlertDescription>
            </Alert>
        </div>
    );
}
