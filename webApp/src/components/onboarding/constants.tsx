
import { BiSolidCreditCardAlt } from 'react-icons/bi';
import { FaLayerGroup } from 'react-icons/fa';
import { GrGraphQl } from 'react-icons/gr';
import { HiOutlineUserGroup } from 'react-icons/hi2';
import { IoBusiness } from 'react-icons/io5';
import { TbApi, TbWebhook } from 'react-icons/tb';

export const BRAND = 'StuvGraph';
export const SUPPORT_EMAIL = 'support@stuvvion.com';
export const SALES_EMAIL = 'sales@stuvvion.com';
export const DOCS_URL = 'https://docs.stuvvion.com';

/**
 * ⚠️ Valores de `project_type` que ya implican e-commerce.
 * Cámbialo por el `value` real que envía tu backend para "Sales / Services (content for an external storefront)".
 */

export const DOCS = [
    { label: 'REST API', href: `${DOCS_URL}/api/rest`, icon: TbApi, size: 'size-6' },
    { label: 'GraphQL API', href: `${DOCS_URL}/api/graphql`, icon: GrGraphQl, size: 'size-4' },
    { label: 'Webhooks', href: `${DOCS_URL}/api/webhooks`, icon: TbWebhook, size: 'size-5' },
];

export const PINK = 'bg-[var(--primary)] hover:opacity-90 focus-visible:outline-[var(--primary)]';
export const PINK_TEXT = 'text-[var(--primary)]';

export const STEPS = [
    { key: 'workspace', title: 'Workspace', desc: 'Give your workspace a name so your team and customers recognize it.', icon: HiOutlineUserGroup },
    { key: 'business', title: 'Your business', desc: 'Tell us what kind of business and project you run so we can tailor your setup.', icon: IoBusiness },
] as const;


export const inputCls =
    'h-14 w-full rounded-lg border border-neutral-200 bg-white px-5 text-base text-neutral-900 shadow-sm placeholder:text-neutral-400 focus:border-[var(--primary)] focus:outline-none focus:ring-4 focus:ring-[var(--primary)]/10';