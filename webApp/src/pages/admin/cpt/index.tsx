import React from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import AppLayout from '@/layouts/app-layout';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import {
    create as cptCreate,
    edit as cptEdit,
    destroy as cptDestroy,
} from '@/routes/admin/cpt/entries';
import { EntryRow, FieldGroupMeta } from '@/types/page';
import DataTable from '@/components/DataTable';
import { DocStatus } from '@/components/admin/publish-status';
import { Button } from '@/components/ui/button';

interface Props {
    current_team: string;
    cpt: FieldGroupMeta;
    entries: EntryRow[];
}

export default function Index({
    current_team,
    cpt,
    entries,
}: Props) {
    const page = usePage();
    const teamSlug = (page.props as any).currentTeam.slug;
    const cptSlug = cpt.slug

    const handleDelete = (id: number) => {
        if (!confirm('Delete this entry?')) return;
        router.delete(cptDestroy({ current_team: teamSlug, cpt: cptSlug, entry: id }),
        );
    };
    return (
        <>
            <Head title={cpt.standalone_label} />

            <div className="p-6 space-y-6">
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-2xl font-bold">
                            {cpt.standalone_label}
                        </h1>

                        <p className="text-sm text-muted-foreground">
                            Manage your content entries.
                        </p>
                    </div>

                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => router.visit(cptCreate({ current_team: teamSlug, cpt: cptSlug }))}
                    >
                        <Plus />
                        New Entry
                    </Button>
                </div>

                <DataTable
                    data={entries}
                    searchKey={(entry) => `${entry.title} ${entry.slug}`}
                    columns={[
                        { header: 'Title', accessor: (entry) => <span className="font-medium">{entry.title}</span> },
                        { header: 'Status', accessor: (entry) => <DocStatus status={entry.status} /> },
                        { header: 'Slug', accessor: (entry) => <span className="text-muted-foreground">{entry.slug}</span> },
                        {
                            header: 'Actions',
                            accessor: (entry) => (
                                <div className="flex justify-end gap-1">
                                    <Button
                                        variant="ghost"
                                        size="icon-sm"
                                        title="Edit"
                                        onClick={() => router.visit(cptEdit({ current_team: teamSlug, cpt: cptSlug, entry: entry.id }))}
                                    >
                                        <Pencil />
                                    </Button>
                                    <Button variant="ghost" size="icon-sm" title="Delete" onClick={() => handleDelete(entry.id)}>
                                        <Trash2 className="text-destructive" />
                                    </Button>
                                </div>
                            ),
                        },
                    ]}
                />
            </div>
        </>
    );
}

Index.layout = (page: React.ReactNode) => (
    <AppLayout>{page}</AppLayout>
);