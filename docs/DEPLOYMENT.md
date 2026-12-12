# Despliegue de StuvGraph Studio

- Panel web: contenedor `stuvgraph-app` (nginx, puerto 8080) detrás del Nginx del servidor en `https://studio.stuvvion.com/`.
- Multitenant por ruta: `https://studio.stuvvion.com/{tenant}/…`, donde `{tenant}` es el slug del proyecto (el "team" del CMS PHP).
  Rutas reservadas: `/login`, `/sso`, `/projects`, `/forgot-password`, `/reset-password`, `/assets`, `/brand`.
- API: `https://cms.stuvvion.com/v2` (stuvgraph-api, otro origen). `GRAPH_CORS_ALLOWED_ORIGINS` debe incluir `https://studio.stuvvion.com`.
- Login, dos entradas con la misma cuenta de cliente de Management:
  1. Formulario propio → `POST https://api.stuvvion.com/api/v1/tenant/auth/login` (`CORS_ALLOWED_ORIGINS` de management-api con `https://studio.stuvvion.com`).
  2. "Entrar con mi cuenta de Stuvvion" o "Abrir" en Manager → `https://manager.stuvvion.com/apps/stuvgraph/open?state=…` →
     `https://studio.stuvvion.com/sso?code=…` → stuvgraph-api `POST /api/v1/sso/exchange` (canjea en Management) → sesión de Studio de 8 h.
     Management: `TENANT_LAUNCH_STUVGRAPH_URL=https://studio.stuvvion.com/sso`.
- Sesión en `sessionStorage` de la pestaña: F5 la conserva; 30 min sin actividad la cierran.
- CSP del Nginx del servidor para Studio: `connect-src 'self' https://api.stuvvion.com https://cms.stuvvion.com https://*.s3.us-east-1.amazonaws.com https://*.s3.amazonaws.com`.
- Media: subida directa a S3 con URL prefirmada; el CORS del bucket debe incluir `https://studio.stuvvion.com`.
- Publicación: tag `v*` → `deploy.yml` (OIDC, ECR `stuvvion/stuvgraph-app`, SSM `deploy.sh stuvgraph-app <tag>`).
  Guía completa paso a paso: `stuvvion-infra/servidor-app/STUVGRAPH-API-DESPLIEGUE.md`.
