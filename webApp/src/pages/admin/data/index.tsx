import React from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import AppLayout from '@/layouts/app-layout';
import { Pencil } from 'lucide-react';

interface Props {
    current_team: string;
    type: { apiId: string; name: string };
    entries: Array<{ id: string; title: string; slug: string; status: string }>;
}

/** Entradas de un tipo de contenido propio (siteSettings, product, sitePage, …). */
export default function Index({ type, entries }: Props) {
    const teamSlug = (usePage().props as any).currentTeam.slug;
    return (
        <>
            <Head title={type.name} />
            <div className="p-6 space-y-6">
                <div>
                    <h1 className="text-2xl font-bold">{type.name}</h1>
                    <p className="text-sm text-muted-foreground">Entradas del tipo «{type.apiId}». Edítalas por idioma.</p>
                </div>
                <div className="rounded-xl border overflow-hidden">
                    <table className="w-full">
                        <thead>
                            <tr className="border-b bg-muted/40">
                                <th className="p-4 text-left">Title</th>
                                <th className="p-4 text-left">Status</th>
                                <th className="p-4 text-left">Slug</th>
                                <th className="p-4 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {entries.map((e) => (
                                <tr key={e.id} className="border-b">
                                    <td className="p-4">{e.title}</td>
                                    <td className="p-4">{e.status}</td>
                                    <td className="p-4 text-neutral-400">{e.slug}</td>
                                    <td className="p-4">
                                        <div className="flex justify-end gap-2">
                                            <button title="Edit" onClick={() => router.visit(`/${teamSlug}/data/${type.apiId}/${e.id}/edit`)}>
                                                <Pencil className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {entries.length === 0 && (
                                <tr><td colSpan={4} className="p-8 text-center text-muted-foreground">No entries found.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </>
    );
}

Index.layout = (page: React.ReactNode) => <AppLayout>{page}</AppLayout>;
