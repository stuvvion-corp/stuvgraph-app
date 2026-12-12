# Despliegue de StuvGraph Studio

## Arquitectura
- Panel web: contenedor `stuvgraph-app` (nginx, puerto 8080) detrás del Nginx del servidor en `https://cms.stuvvion.com/studio/`.
- API: `stuvgraph-api` en `https://cms.stuvvion.com/v2/` (mismo origen que el panel: sin CORS para la API de contenido).
- Login: Management `https://api.stuvvion.com/api/v1/tenant/auth/*` (origen distinto: Management debe permitir CORS desde `https://cms.stuvvion.com`).
- Medios: el navegador sube directo al bucket S3 de medios con URL firmada (el bucket necesita CORS `PUT` desde `https://cms.stuvvion.com`).
- La CSP del Nginx del servidor para `/studio/` debe permitir `connect-src 'self' https://api.stuvvion.com https://<bucket>.s3.us-east-1.amazonaws.com` e `img-src 'self' data: https://*.amazonaws.com`.

Todo lo de infraestructura (repositorio ECR, OIDC, compose, Nginx, CORS del bucket, `deploy.sh`) vive en `stuvvion-infra`.

## Flujo de publicación
1. Merge a `main`.
2. Tag: `git tag v0.1.0 && git push origin v0.1.0`.
3. `.github/workflows/deploy.yml`: pruebas de sharedLogic, build web, imagen `stuvvion/stuvgraph-app:0.1.0` (arm64) en ECR, `deploy.sh stuvgraph-app 0.1.0` por SSM.

Variables del repositorio (Settings → Secrets and variables → Actions → Variables), las mismas que manager:
`AWS_DEPLOY_ROLE_ARN`, `APP_INSTANCE_ID`.

## Android
`./gradlew :androidApp:bundleProdRelease -Pstuvvion.release.storeFile=... -Pstuvvion.release.storePassword=... -Pstuvvion.release.keyAlias=... -Pstuvvion.release.keyPassword=...`
PROD usa `https://api.stuvvion.com` y `https://cms.stuvvion.com/v2` por defecto (se pueden sobrescribir con `-Pstuvvion.prod.managementBaseUrl` / `-Pstuvvion.prod.cmsBaseUrl`).

## iOS
`iosApp/Configuration/Config.xcconfig` incluye el ambiente (`Environments/Dev|Qa|Prod.xcconfig`). Para publicar: incluir `Prod.xcconfig`, poner `TEAM_ID`, Product → Archive.
