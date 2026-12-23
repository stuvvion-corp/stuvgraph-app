import { updateCommerce } from '@/actions/App/Http/Controllers/Admin/SettingController';
import { Field, Section } from '@/components/settings/settings-primitives';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useForm, usePage } from '@inertiajs/react';

/** Conexión con la tienda de StuvCommerce, para elegir sus productos en los campos de tipo «product». */
export default function CommerceTab({ data }: { data: Record<string, unknown> }) {
  const teamSlug = (usePage().props as { currentTeam?: { slug: string } }).currentTeam!.slug;
  const connected = data.stuvcommerce_enabled === true;
  const form = useForm({ store_key: String(data.stuvcommerce_store_key ?? '') });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    form.patch(updateCommerce(teamSlug).url, { preserveScroll: true });
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <Section title="StuvCommerce" description="Once your store is connected, fields of type “product” let you choose its products. Names, prices and stock always come from the store.">
        <Field
          label="Store key"
          htmlFor="store-key"
          description="The public key of your store. Leave it empty to disconnect."
          error={form.errors.store_key}
          aside={connected && <Badge variant="secondary">Connected</Badge>}
        >
          <Input id="store-key" autoComplete="off" spellCheck={false} placeholder="sck_…" value={form.data.store_key} onChange={(e) => form.setData('store_key', e.target.value)} />
        </Field>
      </Section>
      <Button type="submit" disabled={form.processing || (connected && !form.isDirty)}>{form.processing ? 'Checking…' : 'Save'}</Button>
    </form>
  );
}
