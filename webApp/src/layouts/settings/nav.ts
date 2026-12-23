import {
    CreditCard, Database, Globe, Languages, Mail,
    Plug, Search, ShieldCheck, Store, Webhook as WebhookIcon, type LucideIcon,
} from 'lucide-react';

export const settingsTabKeys = [
    'general', 'localization', 'seo', 'api', 'email', 'storage',
    'approvals', 'webhooks', 'commerce', 'billing',
] as const;

export type SettingsTabKey = (typeof settingsTabKeys)[number];

export interface SettingsTabMeta {
    key: SettingsTabKey;
    label: string;
    description: string;
    icon: LucideIcon;
}

/** Orden = orden en el sidebar de settings. */
export const settingsTabs: SettingsTabMeta[] = [
    { key: 'general', label: 'General', description: 'Site identity and basic information.', icon: Globe },
    { key: 'localization', label: 'Localization', description: 'Language, timezone and regional formats.', icon: Languages },
    { key: 'seo', label: 'SEO', description: 'Metadata and files search engines read.', icon: Search },
    { key: 'email', label: 'Email', description: 'How your workspace sends email.', icon: Mail },
    { key: 'storage', label: 'Storage', description: 'Where files are stored and how much you use.', icon: Database },
    { key: 'api', label: 'API', description: 'Keys and endpoints for programmatic access.', icon: Plug },
    { key: 'approvals', label: 'Approvals', description: 'Who has to approve content before it goes live.', icon: ShieldCheck },
    { key: 'webhooks', label: 'Webhooks', description: 'Send events to other systems.', icon: WebhookIcon },
    { key: 'commerce', label: 'Store', description: 'Your StuvCommerce store, to use its products in your content.', icon: Store },
    { key: 'billing', label: 'Billing', description: 'Your plan and quotas. Payments are handled in the customer portal.', icon: CreditCard },
];