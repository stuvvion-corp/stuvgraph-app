const base = import.meta.env.BASE_URL;

/** Logo de STUVVION + nombre del producto. `_dark` es la variante invertida. */
export default function AppLogo({ compact = false }: { compact?: boolean }) {
    return (
        <div className="flex items-center gap-2">
            <img src={`${base}brand/stuvvion_icon.svg`} alt="" className="size-8 shrink-0 dark:hidden" />
            <img src={`${base}brand/stuvvion_icon_dark.svg`} alt="" className="hidden size-8 shrink-0 dark:block" />
            {!compact && (
                <div className="grid flex-1 text-left leading-tight">
                    <span className="truncate text-sm font-semibold">StuvGraph</span>
                    <span className="truncate text-xs text-muted-foreground">Studio</span>
                </div>
            )}
        </div>
    );
}
