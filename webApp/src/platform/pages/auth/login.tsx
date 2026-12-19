import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AuthForm, FormField } from '@/platform/components/auth-parts';
import { Splash } from '@/platform/components/route-guards';
import { Alert } from '@/components/ui/alert';
import { useSession } from '@/platform/hooks/use-session';
import { t } from '@/platform/i18n';
import AuthLayout from '@/platform/layouts/auth-layout';
import { Button } from '@/components/ui/button';
import { managerUrl, session, signInWithManager, takeReturnTo } from '@/platform/session';

/**
 * Acceso con la cuenta de cliente de STUVVION (Management): con el formulario o pasando por Manager. Cualquiera de las dos
 * deja ver ambos paneles con el mismo correo y contraseña. El rol de la organización decide qué puede hacer cada persona.
 */
export default function Login() {
    const snap = useSession();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');

    if (!snap || snap.status === 'UNKNOWN') return <Splash />;
    if (snap.status === 'SIGNED_IN') return <Navigate to={takeReturnTo()} replace />;
    const busy = snap.status === 'SIGNING_IN';

    return (
        <AuthLayout title={t('signInTitle')} description={t('signInHint')} tabs>
            {snap.message && <Alert variant="destructive" role="alert">{snap.message}</Alert>}
            <AuthForm
                submitLabel={busy ? t('loading') : t('signIn')}
                canSubmit={!busy && email.trim() !== '' && password !== ''}
                onSubmit={async () => { session.signIn(email, password); setPassword(''); }}
            >
                <FormField label={t('email')} value={email} onChange={setEmail} type="email" autoComplete="username" />
                <FormField label={t('password')} value={password} onChange={setPassword} type="password" autoComplete="current-password" />
            </AuthForm>
            {managerUrl && (
                <>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />{t('or')}<span className="h-px flex-1 bg-border" /></div>
                    <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={signInWithManager}>{t('signInWithManager')}</Button>
                </>
            )}
            <p className="text-sm text-muted-foreground">
                <Link to="/forgot-password" className="underline underline-offset-4">{t('forgotPassword')}</Link>
            </p>
        </AuthLayout>
    );
}
