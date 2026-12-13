import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Splash } from '@/platform/components/route-guards';
import { Alert } from '@/components/ui/alert';
import { useSession } from '@/platform/hooks/use-session';
import AuthLayout from '@/platform/layouts/auth-layout';
import { completeSignInWithManager, takeReturnTo } from '@/platform/session';

/**
 * studio.<dominio>/sso?code=…&state=… — vuelta desde Manager ("Abrir" StuvGraph o "Entrar con Stuvvion").
 * stuvgraph-api canjea el código en Management; la URL se limpia para que el código no quede en el historial.
 */
export default function Sso() {
    const snap = useSession();
    const [params] = useSearchParams();
    const [failure, setFailure] = useState<string | null>(null);
    const started = useRef(false);

    useEffect(() => {
        if (started.current) return;
        started.current = true;
        const code = params.get('code');
        const state = params.get('state');
        window.history.replaceState(null, '', '/sso');
        setFailure(completeSignInWithManager(code, state));
    }, [params]);

    if (failure || (started.current && snap?.status === 'SIGNED_OUT' && snap.message)) {
        return (
            <AuthLayout title="No se pudo entrar" description="Tu cuenta de Stuvvion no pudo abrir StuvGraph Studio.">
                <Alert variant="destructive" role="alert">{failure ?? snap?.message}</Alert>
                <p className="text-sm"><Link to="/login" className="underline underline-offset-4">Volver a iniciar sesión</Link></p>
            </AuthLayout>
        );
    }
    if (snap?.status === 'SIGNED_IN') return <Navigate to={takeReturnTo()} replace />;
    return <Splash />;
}
