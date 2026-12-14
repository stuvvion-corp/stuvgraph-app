import React, { useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import AppLayout from '@/layouts/app-layout';

interface Props {
    current_team: string;
    type: { apiId: string; name: string; localized: string[] };
    entry: { id: string; slug: string; status: string; title: string };
    locales: string[];
    defaultLocale: string;
    values: Record<string, Record<string, unknown>>;
}

/** Editor de una entrada de un tipo propio: un JSON por idioma (en los demás idiomas solo cuentan los campos traducibles). */
export default function Edit({ type, entry, locales, defaultLocale, values }: Props) {
    const teamSlug = (usePage().props as any).currentTeam.slug;
    const [text, setText] = useState<Record<string, string>>(
        Object.fromEntries(locales.map((l) => [l, JSON.stringify(values[l] ?? {}, null, 2)])),
    );
    const [error, setError] = useState<string | null>(null);

    const save = (publish: boolean) => {
        const parsed: Record<string, unknown> = {};
        for (const l of locales) {
            try { parsed[l] = JSON.parse(text[l] || '{}'); }
            catch (e) { setError(`JSON no válido en «${l}»: ${(e as Error).message}`); return; }
        }
        setError(null);
        router.put(`/${teamSlug}/data/${type.apiId}/${entry.id}`, { values: parsed, publish } as any);
    };

    return (
        <>
            <Head title={`${type.name} · ${entry.slug}`} />
            <div className="p-6 space-y-6">
                <div>
                    <h1 className="text-2xl font-bold">{entry.title}</h1>
                    <p className="text-sm text-muted-foreground">
                        {type.apiId} · {entry.slug} · {entry.status}. Idioma principal: {defaultLocale}. En los demás idiomas solo se guardan los campos traducibles ({type.localized.join(', ') || 'ninguno'}).
                    </p>
                </div>
                {locales.map((l) => (
                    <div key={l} className="space-y-2">
                        <label className="text-sm font-medium">Valores · {l}{l === defaultLocale ? ' (principal)' : ''}</label>
                        <textarea
                            className="w-full rounded-lg border p-3 font-mono text-xs"
                            rows={18}
                            value={text[l]}
                            onChange={(e) => setText({ ...text, [l]: e.target.value })}
                        />
                    </div>
                ))}
                {error && <p className="text-sm text-red-600">{error}</p>}
                <div className="flex gap-3">
                    <button className="rounded-lg border px-4 py-2" onClick={() => save(false)}>Save</button>
                    <button className="rounded-lg bg-black px-4 py-2 text-white" onClick={() => save(true)}>Save and publish</button>
                    <button className="px-4 py-2" onClick={() => router.visit(`/${teamSlug}/data/${type.apiId}`)}>Back</button>
                </div>
            </div>
        </>
    );
}

Edit.layout = (page: React.ReactNode) => <AppLayout>{page}</AppLayout>;
