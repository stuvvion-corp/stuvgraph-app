/** Resumen de plan y cuotas del proyecto. La fuente de verdad es STUVVION Management; aquí solo se muestra. */
export interface BillingSettings {
    portalUrl: string | null;
    entitlements: {
        modules: string[];
        limits: Record<string, number>;
        meta: {
            plan_key?: string | null;
            status?: string;
            active?: boolean;
            free?: boolean;
            hard_cap?: boolean;
            period_end?: string | null;
            trial_end?: string | null;
            cancel_at_period_end?: boolean;
        };
    };
}
