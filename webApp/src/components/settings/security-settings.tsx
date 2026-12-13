import { usePage } from '@inertiajs/react';

import SessionsSection from './sessions-section';

type ManagementProps = {
    management?: { portalUrl: string | null };
};

/**
 * La contraseña, la verificación en dos pasos y los passkeys son de la cuenta de STUVVION Management (este panel no tiene login propio).
 * Aquí solo se gestionan las sesiones abiertas en este panel.
 */
export default function SecuritySettings() {
    const { management } = usePage<ManagementProps>().props;

    return (
        <div className="space-y-3">
            <div>
                <h2 className="text-xl font-semibold">Security & sign in</h2>

                <p className="text-sm text-muted-foreground">
                    Your password and sign-in methods are managed in your
                    STUVVION account.
                    {management?.portalUrl && (
                        <>
                            {' '}
                            <a
                                href={management.portalUrl}
                                className="underline underline-offset-4"
                                target="_blank"
                                rel="noreferrer"
                            >
                                Open account portal
                            </a>
                            .
                        </>
                    )}
                </p>
            </div>

            <SessionsSection />
        </div>
    );
}
