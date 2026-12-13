import type { ReactNode } from 'react';
import category from '@/actions/App/Http/Controllers/Admin/CategoryController';
import legal from '@/actions/App/Http/Controllers/Admin/LegalController';
import type { CrudField } from '@/components/admin/form-fields';
import { FormApi } from './crud-page';

export type ResourceConfig = {
    title: string;
    singular: string;
    permission: string;
    prop: string;
    param: string;
    actions: any;
    defaults: Record<string, any>;
    fields: (ctx: Record<string, any>, editing: any | null) => CrudField[];
    itemName: (m: any) => string;
    toForm?: (m: any) => Record<string, any>;
    transform?: (d: Record<string, any>) => Record<string, any>;
    stats?: (m: any) => Array<[string, ReactNode]>;
    extra?: (api: FormApi, editing: any | null) => ReactNode;      // dentro del <form>
    outside?: (ctx: Record<string, any>, model: any | null) => ReactNode; // fuera del <form>
    showExtra?: (m: any) => ReactNode;
};

const refs = (rows: any[] = [], label: (r: any) => string = (r) => r.name) => rows.map((r) => ({ value: r.id, label: label(r) }));

export const resources: Record<string, ResourceConfig> = {
    categories: {
        title: 'Categories', singular: 'Category', permission: 'category', prop: 'category', param: 'category', actions: category,
        defaults: { name: '', slug: '', description: '', position: '', parent_id: '', is_enabled: true },
        itemName: (m) => m.name,
        fields: (ctx, editing) => [
            { name: 'name', label: 'Name', required: true, span: 2 },
            { name: 'slug', label: 'Slug' },
            { name: 'position', label: 'Position', type: 'number' },
            {
                name: 'parent_id', label: 'Parent category', type: 'select', allowEmpty: true, span: 2,
                options: refs((ctx.categories ?? []).filter((c: any) => c.id !== editing?.id)),
            },
            { name: 'description', label: 'Description', type: 'textarea', span: 2 },
            { name: 'is_enabled', label: 'Enabled', type: 'switch', span: 2 },
        ],
    },
    legals: {
        title: 'Legals', singular: 'Legal page', permission: 'legal', prop: 'legal', param: 'legal', actions: legal,
        defaults: { title: '', slug: '', content: '', is_enabled: true },
        itemName: (m) => m.title,
        fields: () => [
            { name: 'title', label: 'Title', required: true },
            { name: 'slug', label: 'Slug', hint: 'e.g. terms-and-conditions' },
            { name: 'content', label: 'Content', type: 'textarea', rows: 14, span: 2 },
            { name: 'is_enabled', label: 'Published', type: 'switch', span: 2 },
        ],
    },
};

export const urls = (slug: string, team: string) => {
    const c = resources[slug];
    const a = c.actions;
    const p = (id: number) => ({ current_team: team, [c.param]: id }) as any;

    return {
        index: () => a.index.url({ current_team: team }) as string,
        create: () => a.create.url({ current_team: team }) as string,
        store: () => a.store.url({ current_team: team }) as string,
        show: (id: number) => a.show.url(p(id)) as string,
        edit: (id: number) => a.edit.url(p(id)) as string,
        update: (id: number) => a.update.url(p(id)) as string,
    };
};

/** Para el prop `pages` de CrudPage. */
export const crudPages = (slug: string) => ({
    create: (t: string) => urls(slug, t).create(),
    edit: (t: string, id: number) => urls(slug, t).edit(id),
    show: (t: string, id: number) => urls(slug, t).show(id),
});