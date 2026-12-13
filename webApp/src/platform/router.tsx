import { createBrowserRouter, Navigate } from 'react-router-dom';
import { InertiaApp } from '@/inertia';
import { RequireAuth, TenantHome } from '@/platform/components/route-guards';
import ForgotPassword from '@/platform/pages/auth/forgot-password';
import Login from '@/platform/pages/auth/login';
import ResetPassword from '@/platform/pages/auth/reset-password';
import Sso from '@/platform/pages/auth/sso';

/**
 * Rutas del Studio. Las de acceso son propias; el resto son las pantallas del CMS con sus mismas URLs
 * (`/{proyecto}/posts`, `/{proyecto}/settings`, `/settings/teams`…), servidas por el adaptador Inertia.
 */
export const router = createBrowserRouter(
    [
        { path: '/login', element: <Login /> },
        { path: '/sso', element: <Sso /> },
        { path: '/forgot-password', element: <ForgotPassword /> },
        { path: '/reset-password', element: <ResetPassword /> },
        {
            element: <RequireAuth />,
            children: [
                { path: '/', element: <TenantHome /> },
                { path: '/projects', element: <Navigate to="/settings/teams" replace /> },
                { path: '*', element: <InertiaApp /> },
            ],
        },
    ],
    { future: { v7_relativeSplatPath: true, v7_fetcherPersist: true, v7_normalizeFormMethod: true, v7_partialHydration: true, v7_skipActionErrorRevalidation: true } },
);
