import { useState, type FormEvent, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { t } from '@/platform/i18n';

export const BackToLogin = () => (
    <p className="text-center text-sm text-muted-foreground"><Link to="/login" className="font-medium text-foreground underline underline-offset-4">{t('backToSignIn')}</Link></p>
);
export const Notice = ({ children }: { children: ReactNode }) => <Alert>{children}</Alert>;

/** Labelled input. `secret` hides the value and disables autofill leakage into logs/screenshots. */
export function FormField({ label, value, onChange, type = 'text', autoComplete, hint, disabled }: {
    label: string; value: string; onChange: (v: string) => void; type?: string; autoComplete?: string; hint?: string; disabled?: boolean;
}) {
    const [shown, setShown] = useState(false);
    const isPassword = type === 'password';
    return (
        <label className="grid gap-1.5 text-left">
            <span className="text-sm font-medium">{label}</span>
            <div className="relative">
                <Input value={value} onChange={(e) => onChange(e.target.value)} type={isPassword && shown ? 'text' : type} autoComplete={autoComplete} disabled={disabled} required className={isPassword ? 'pr-10' : undefined} />
                {isPassword && (
                    <button type="button" tabIndex={-1} aria-label={shown ? t('hidePassword') : t('showPassword')} onClick={() => setShown((v) => !v)}
                        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground">
                        {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                )}
            </div>
            {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
        </label>
    );
}

/**
 * Form with a single in-flight submit and a visible error. `onSubmit` rejects with the message to show;
 * it resolves with an optional success message.
 */
export function AuthForm({ onSubmit, submitLabel, canSubmit = true, children }: {
    onSubmit: () => Promise<string | void>; submitLabel: string; canSubmit?: boolean; children: ReactNode;
}) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);
    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (busy || !canSubmit) return;
        setBusy(true); setError(null); setOk(null);
        try { const m = await onSubmit(); if (m) setOk(m); }
        catch (err) { setError(err instanceof Error ? err.message : t('genericError')); }
        finally { setBusy(false); }
    };
    return (
        <form onSubmit={submit} className="grid gap-4" noValidate>
            {children}
            {error && <Alert variant="destructive" role="alert">{error}</Alert>}
            {ok && <Alert>{ok}</Alert>}
            <Button type="submit" className="h-11 w-full" disabled={busy || !canSubmit}>{busy ? t('loading') : submitLabel}</Button>
        </form>
    );
}
