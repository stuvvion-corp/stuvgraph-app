import { useEffect, useState } from 'react';
import { Link, usePage } from '@inertiajs/react';
import { ChevronDown, ChevronUp, Package, X } from 'lucide-react';
import { LoadError, Loading } from '@/components/admin/load-state';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import http from '@/lib/api';
import type { Product } from '@/platform/types';

type Result = { connected: boolean; products: Product[]; nextPage: number | null };
/** Los que StuvCommerce entrega en una sola lectura. */
const MAX = 50;

const price = (p: Product) => {
    const format = (cents: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency: p.currency }).format(cents / 100);
    return p.maxPriceCents > p.priceCents ? `${format(p.priceCents)} – ${format(p.maxPriceCents)}` : format(p.priceCents);
};
const message = (e: unknown) => (e instanceof Error ? e.message : 'The products could not be loaded.');

function useProducts() {
    const teamSlug = (usePage().props as any).currentTeam.slug as string;
    return (params: Record<string, unknown>) => http.get<Result>(`/${teamSlug}/products`, { params }).then((r) => r.data);
}

function Summary({ product }: { product: Product }) {
    return (
        <div className="flex min-w-0 flex-1 items-center gap-3">
            {product.imageUrl
                ? <img src={product.imageUrl} alt="" loading="lazy" className="size-10 shrink-0 rounded-md border object-cover" />
                : <span className="flex size-10 shrink-0 items-center justify-center rounded-md border bg-muted"><Package className="size-4 text-muted-foreground" /></span>}
            <div className="min-w-0">
                <p className="truncate text-sm font-medium">{product.name}</p>
                <p className="truncate text-xs text-muted-foreground">{price(product)}{!product.available && ' · Out of stock'}</p>
            </div>
        </div>
    );
}

/** Productos de la tienda de StuvCommerce conectada. Se guardan solo sus ids, en el orden en que se muestran. */
export default function ProductField({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
    const load = useProducts();
    const teamSlug = (usePage().props as any).currentTeam.slug as string;
    const [known, setKnown] = useState<Record<string, Product | null>>({});
    const [connected, setConnected] = useState<boolean | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    const [open, setOpen] = useState(false);

    const missing = value.filter((id) => !(id in known)).slice(0, MAX).join(',');
    useEffect(() => {
        let current = true;
        setError(null);
        // Sin nada elegido basta con saber si hay tienda.
        if (!missing && connected !== null) return;
        load(missing ? { ids: missing } : {}).then((r) => {
            if (!current) return;
            setConnected(r.connected);
            if (r.connected && missing) setKnown((k) => ({ ...k, ...Object.fromEntries(missing.split(',').map((id) => [id, r.products.find((p) => p.id === id) ?? null])) }));
        }).catch((e) => current && setError(message(e)));
        return () => { current = false; };
    }, [missing, attempt]);

    const move = (from: number, to: number) => { const next = [...value]; next.splice(to, 0, ...next.splice(from, 1)); onChange(next); };
    const remove = (id: string) => onChange(value.filter((x) => x !== id));

    if (error) return <LoadError message={error} onRetry={() => setAttempt((n) => n + 1)} />;
    if (connected === null) return <Loading>Loading products…</Loading>;

    return (
        <div className="space-y-3">
            {!connected && (
                <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                    Connect your StuvCommerce store to choose products. <Link href={`/${teamSlug}/settings?tab=commerce`} className="font-medium text-foreground underline underline-offset-4">Open settings</Link>
                </p>
            )}
            {value.length > 0 && (
                <ul className="divide-y rounded-md border">
                    {value.map((id, i) => {
                        const product = known[id];
                        const name = product?.name ?? `product ${i + 1}`;
                        return (
                            <li key={id} className="flex items-center gap-2 px-3 py-2">
                                {product ? <Summary product={product} /> : (
                                    <p className="min-w-0 flex-1 text-sm text-muted-foreground">
                                        {!connected ? 'Product chosen from a store that is not connected.' : id in known ? 'This product is no longer for sale, so your site will not show it.' : 'Loading…'}
                                    </p>
                                )}
                                <Button type="button" size="icon" variant="ghost" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`Move ${name} up`}><ChevronUp className="size-4" /></Button>
                                <Button type="button" size="icon" variant="ghost" disabled={i === value.length - 1} onClick={() => move(i, i + 1)} aria-label={`Move ${name} down`}><ChevronDown className="size-4" /></Button>
                                <Button type="button" size="icon" variant="ghost" onClick={() => remove(id)} aria-label={`Remove ${name}`}><X className="size-4" /></Button>
                            </li>
                        );
                    })}
                </ul>
            )}
            {connected && <Button type="button" variant="outline" size="sm" disabled={value.length >= MAX} onClick={() => setOpen(true)}>{value.length >= MAX ? `Up to ${MAX} products` : 'Add products'}</Button>}
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader><DialogTitle>Add products</DialogTitle></DialogHeader>
                    <ProductPicker
                        chosen={value}
                        onToggle={(p) => {
                            if (value.includes(p.id)) return remove(p.id);
                            if (value.length >= MAX) return;
                            setKnown((k) => ({ ...k, [p.id]: p }));
                            onChange([...value, p.id]);
                        }}
                    />
                    <Button type="button" onClick={() => setOpen(false)}>Done</Button>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function ProductPicker({ chosen, onToggle }: { chosen: string[]; onToggle: (product: Product) => void }) {
    const load = useProducts();
    const [search, setSearch] = useState('');
    const [query, setQuery] = useState('');
    const [products, setProducts] = useState<Product[] | null>(null);
    const [page, setPage] = useState(1);
    const [next, setNext] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const wait = setTimeout(() => { setPage(1); setQuery(search.trim()); }, 300);
        return () => clearTimeout(wait);
    }, [search]);

    useEffect(() => {
        let current = true;
        setError(null);
        if (page === 1) setProducts(null);
        load({ query, page }).then((r) => {
            if (!current) return;
            setProducts((shown) => (page === 1 ? r.products : [...(shown ?? []), ...r.products]));
            setNext(r.nextPage);
        }).catch((e) => current && setError(message(e)));
        return () => { current = false; };
    }, [query, page, attempt]);

    return (
        <div className="space-y-3">
            <Input type="search" aria-label="Search products" placeholder="Search by name, brand or SKU" value={search} onChange={(e) => setSearch(e.target.value)} />
            {error ? <LoadError message={error} onRetry={() => setAttempt((n) => n + 1)} /> : !products ? <Loading /> : (
                <ul className="max-h-80 divide-y overflow-y-auto rounded-md border">
                    {products.map((p) => {
                        const added = chosen.includes(p.id);
                        return (
                            <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2">
                                <Summary product={p} />
                                <Button type="button" size="sm" variant={added ? 'secondary' : 'outline'} aria-pressed={added} onClick={() => onToggle(p)} aria-label={`${added ? 'Remove' : 'Add'} ${p.name}`}>{added ? 'Added' : 'Add'}</Button>
                            </li>
                        );
                    })}
                    {products.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">{query ? 'No products match your search.' : 'Your store has no products for sale yet.'}</li>}
                    {next && <li className="p-2 text-center"><Button type="button" size="sm" variant="ghost" onClick={() => setPage(next)}>Show more</Button></li>}
                </ul>
            )}
        </div>
    );
}
