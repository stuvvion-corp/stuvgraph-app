import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Field } from '@/components/shared/form-dialog';
import { PageHeader } from '@/components/shared/page-header';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useProject } from '@/hooks/use-project';
import { api, errorMessage } from '@/lib/api';
import { localeName, parseLocales } from '@/lib/locales';

/** Nombre e idiomas del proyecto activo (OWNER/ADMIN). El slug no cambia para no romper integraciones. */
export default function ProjectSettings() {
    const { current, me, reload } = useProject();
    const [name, setName] = useState('');
    const [defaultLocale, setDefaultLocale] = useState('');
    const [locales, setLocales] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        if (!current) return;
        setName(current.attributes.name); setDefaultLocale(current.attributes.defaultLocale);
        setLocales(current.attributes.locales.filter((l) => l !== current.attributes.defaultLocale).join(', '));
    }, [current]);
    if (!current) return null;
    if (!me?.canManage) return <Alert variant="destructive">Solo propietarios y administradores cambian los ajustes del proyecto.</Alert>;

    const save = async () => {
        setBusy(true); setError(null);
        try {
            await api.patch(`api/v1/projects/${current.id}`, { name, defaultLocale: defaultLocale.trim(), locales: parseLocales(locales) });
            toast.success('Proyecto actualizado'); await reload();
        } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
    };
    const preview = [defaultLocale.trim(), ...parseLocales(locales)].filter(Boolean);
    return (
        <div className="grid max-w-2xl gap-6">
            <PageHeader title="Ajustes del proyecto" description={`Slug: ${current.attributes.slug} (fijo)`} actions={<Button onClick={save} disabled={busy || !name.trim()}>{busy ? 'Guardando…' : 'Guardar'}</Button>} />
            <Card>
                <CardContent className="grid gap-4 pt-6">
                    <Field label="Nombre"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
                    <Field label="Idioma principal"><Input value={defaultLocale} onChange={(e) => setDefaultLocale(e.target.value)} /></Field>
                    <Field label="Otros idiomas (separados por comas)"><Input value={locales} onChange={(e) => setLocales(e.target.value)} /></Field>
                    <p className="text-xs text-muted-foreground">{preview.map(localeName).join(' · ')}</p>
                    <Alert>Quitar un idioma no borra sus traducciones guardadas; solo deja de ofrecerse en el editor y en la API.</Alert>
                    {error && <Alert variant="destructive">{error}</Alert>}
                </CardContent>
            </Card>
        </div>
    );
}
