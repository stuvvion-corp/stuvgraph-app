import type { ReactNode } from 'react';
import AuthSplitLayout from '@/platform/layouts/auth/auth-split-layout';

export default function AuthLayout({ title, description, children, tabs }: { title: string; description: string; children: ReactNode; tabs?: boolean }) {
  return (
    <AuthSplitLayout title={title} description={description} tabs={tabs}>
      {children}
    </AuthSplitLayout>
  );
}
