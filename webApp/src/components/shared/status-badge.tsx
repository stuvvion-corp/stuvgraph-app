import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type Tone = 'success' | 'warning' | 'danger' | 'muted' | 'neutral';
const TONE: Record<Tone, string> = {
    success: 'border-transparent bg-success/15 text-success',
    warning: 'border-transparent bg-warning/20 text-foreground',
    danger: 'border-transparent bg-destructive/10 text-destructive',
    muted: 'border-transparent bg-muted text-muted-foreground',
    neutral: 'border-border text-foreground',
};
const MAP: Record<string, [string, Tone]> = {
    DRAFT: ['Borrador', 'muted'], IN_REVIEW: ['En revisión', 'warning'], SCHEDULED: ['Programada', 'warning'],
    PUBLISHED: ['Publicada', 'success'], ARCHIVED: ['Archivada', 'muted'],
    ready: ['Lista', 'success'], pending: ['Subiendo', 'warning'],
    live: ['Producción', 'neutral'], test: ['Pruebas (solo lectura)', 'warning'],
    ACTIVE: ['Activa', 'success'], INACTIVE: ['Inactiva', 'muted'], REVOKED: ['Revocada', 'danger'], EXPIRED: ['Vencida', 'muted'],
    DELIVERED: ['Entregado', 'success'], RETRYING: ['Reintentando', 'warning'], FAILED: ['Fallido', 'danger'],
    COLLECTION: ['Colección', 'neutral'], SINGLE: ['Única', 'neutral'], COMPONENT: ['Componente', 'muted'],
};

/** Valores desconocidos se muestran tal cual (el backend puede añadir estados). */
export function StatusBadge({ value }: { value: string }) {
    const [label, tone] = MAP[value] ?? [value, 'neutral' as Tone];
    return <Badge variant="outline" className={cn(TONE[tone])}>{label}</Badge>;
}