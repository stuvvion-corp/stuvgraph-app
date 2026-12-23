import { Link } from '@inertiajs/react';

/** Posts y páginas tienen editor propio; el resto se edita en su módulo. */
export function EntryLink({ team, entry }: { team: string; entry: { id: string; contentType: string; title: string | null; slug: string | null } }) {
    const title = entry.title ?? entry.slug ?? 'Untitled';
    const editor = ({ post: 'posts', page: 'pages' } as Record<string, string>)[entry.contentType];
    return editor ? <Link href={`/${team}/${editor}/${entry.id}/edit`} className="font-medium hover:underline">{title}</Link> : <span className="font-medium">{title}</span>;
}
