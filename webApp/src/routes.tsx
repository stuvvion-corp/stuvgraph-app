import type { ReactNode } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { Gate, RequireAuth, RequireProject, TenantHome, TenantScope } from '@/components/route-guards';
import ApiKeys from '@/pages/api-keys';
import ForgotPassword from '@/pages/auth/forgot-password';
import Login from '@/pages/auth/login';
import ResetPassword from '@/pages/auth/reset-password';
import Sso from '@/pages/auth/sso';
import ContentTypes from '@/pages/content-types';
import ContentTypeEditor from '@/pages/content-types/editor';
import Dashboard from '@/pages/dashboard';
import EntryEditor from '@/pages/entries/editor';
import Entries from '@/pages/entries';
import MediaLibrary from '@/pages/media';
import Projects from '@/pages/projects';
import ProjectSettings from '@/pages/settings';
import Webhooks from '@/pages/webhooks';

const crumbs = (...c: Array<[string, string]>) => ({ crumbs: c.map(([title, href]) => ({ title, href })) });
const inProject = (el: ReactNode, ability?: string) => <RequireProject>{ability ? <Gate ability={ability}>{el}</Gate> : el}</RequireProject>;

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
                { path: '/projects', element: <Projects />, handle: crumbs(['Proyectos', '/projects']) },
                {
                    // Multitenant por ruta: studio.<dominio>/{tenant}/… ({tenant} = slug del proyecto).
                    path: '/:tenant',
                    element: <TenantScope />,
                    children: [
                        { index: true, element: inProject(<Dashboard />), handle: crumbs(['Inicio', '/']) },
                        { path: 'content/:type', element: inProject(<Entries />, 'entries:read'), handle: crumbs(['Contenido', '#']) },
                        { path: 'content/:type/new', element: inProject(<EntryEditor />, 'entries:create'), handle: crumbs(['Contenido', '#'], ['Nueva entrada', '#']) },
                        { path: 'content/:type/:id', element: inProject(<EntryEditor />, 'entries:read'), handle: crumbs(['Contenido', '#'], ['Editar', '#']) },
                        { path: 'content-types', element: inProject(<ContentTypes />, 'content-types:read'), handle: crumbs(['Tipos de contenido', '/content-types']) },
                        { path: 'content-types/new', element: inProject(<ContentTypeEditor />, 'content-types:create'), handle: crumbs(['Tipos de contenido', '/content-types'], ['Nuevo', '#']) },
                        { path: 'content-types/:apiId', element: inProject(<ContentTypeEditor />, 'content-types:read'), handle: crumbs(['Tipos de contenido', '/content-types'], ['Editar', '#']) },
                        { path: 'media', element: inProject(<MediaLibrary />, 'media:read'), handle: crumbs(['Medios', '/media']) },
                        { path: 'webhooks', element: inProject(<Webhooks />, 'webhooks:manage'), handle: crumbs(['Webhooks', '/webhooks']) },
                        { path: 'api-keys', element: inProject(<ApiKeys />, 'api-keys:manage'), handle: crumbs(['Claves API', '/api-keys']) },
                        { path: 'settings', element: inProject(<ProjectSettings />), handle: crumbs(['Ajustes del proyecto', '/settings']) },
                        { path: '*', element: <p className="text-sm text-muted-foreground">Página no encontrada</p> },
                    ],
                },
            ],
        },
    ],
    {
        future: { v7_relativeSplatPath: true, v7_fetcherPersist: true, v7_normalizeFormMethod: true, v7_partialHydration: true, v7_skipActionErrorRevalidation: true },
    },
);
