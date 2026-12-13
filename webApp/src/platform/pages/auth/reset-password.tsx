import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AuthForm, BackToLogin, FormField } from '@/platform/components/auth-parts';
import { t } from '@/platform/i18n';
import AuthLayout from '@/platform/layouts/auth-layout';
import { publicCall, session } from '@/platform/session';

/** El enlace del correo trae `?token=…`; el token es de un solo uso y no se guarda. */
export default function ResetPassword() {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const [token, setToken] = useState(params.get('token') ?? '');
    const [password, setPassword] = useState('');
    return (
        <AuthLayout title={t('resetTitle')} description={t('resetHint')}>
            <AuthForm submitLabel={t('resetAction')} canSubmit={token.trim() !== '' && password.length >= 12} onSubmit={async () => {
                await publicCall((done) => session.resetPassword(token, password, done));
                setPassword('');
                navigate('/login', { replace: true });
                return t('resetDone');
            }}>
                <FormField label={t('resetToken')} value={token} onChange={setToken} autoComplete="off" />
                <FormField label={t('newPassword')} value={password} onChange={setPassword} type="password" autoComplete="new-password" hint={t('passwordRules')} />
            </AuthForm>
            <BackToLogin />
        </AuthLayout>
    );
}
