import { useState } from 'react';
import { AuthForm, BackToLogin, FormField } from '@/platform/components/auth-parts';
import { t } from '@/platform/i18n';
import AuthLayout from '@/platform/layouts/auth-layout';
import { publicCall, session } from '@/platform/session';

export default function ForgotPassword() {
    const [email, setEmail] = useState('');
    return (
        <AuthLayout title={t('forgotTitle')} description={t('forgotHint')}>
            <AuthForm submitLabel={t('sendLink')} canSubmit={email.trim() !== ''} onSubmit={async () => {
                await publicCall((done) => session.forgotPassword(email, done)).catch(() => undefined);
                return t('forgotSent'); // genérico a propósito: nunca revela si la cuenta existe
            }}>
                <FormField label={t('email')} value={email} onChange={setEmail} type="email" autoComplete="username" />
            </AuthForm>
            <BackToLogin />
        </AuthLayout>
    );
}
