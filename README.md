# StuvGraph Studio — panel del CMS headless (Web · Android · iOS)

Panel nuevo de StuvGraph sobre **stuvgraph-api** (Spring Boot WebFlux, REST + GraphQL + IA en Amazon Bedrock).
Sustituye al panel del CMS PHP. Mismo modelo que **manager**: lógica compartida en Kotlin Multiplatform, web en React y
apps nativas.

| Módulo | Contenido |
|---|---|
| `sharedLogic` | KMP (Android, iOS, JS): login contra Management (portal de clientes), sesión con refresh serializado, almacenamiento seguro por plataforma, cliente Ktor de stuvgraph-api con `X-Project-Id` del proyecto activo, DTOs y pruebas. |
| `webApp` | SPA React 18 + Vite 7 + Tailwind 4 + shadcn/ui sobre la librería Kotlin/JS. Se publica en `https://studio.stuvvion.com/{tenant}` ({tenant} = slug del proyecto). |
| `sharedUI` · `androidApp` | Compose (Android): login, proyectos, contenido en lectura y observabilidad de la API. |
| `iosApp` | SwiftUI sobre el framework `SharedLogic`: login, proyectos, contenido en lectura y observabilidad de la API. |

## Qué hace el panel web
- **Acceso** con la cuenta de cliente de STUVVION (Management). El rol de la organización decide los permisos: OWNER/ADMIN todo; EDITOR/MEMBER contenido, medios e IA; el resto lectura.
- **Proyectos** de la organización: crear (OWNER/ADMIN), elegir el activo, idiomas.
- **Tipos de contenido**: colecciones, tipos únicos y componentes; 19 tipos de campo, validaciones, relaciones, componentes repetibles y zonas dinámicas; propuesta de modelo con IA.
- **Entradas** por idioma (X-Locale) con control de versión optimista, flujo editorial (borrador, revisión, publicada, archivada), programación, historial y restauración, SEO.
- **IA** (Bedrock vía stuvgraph-api): borrador desde un brief, reescritura por campo, traducción desde otro idioma y sugerencias SEO. Nada se guarda sin revisión.
- **Medios**: subida directa a S3 con URL firmada, carpetas, búsqueda, texto alternativo por idioma.
- **Webhooks** (secreto visible una vez, prueba, entregas) y **claves API** (`cms_live_` / `cms_test_`, token visible una vez).

## Desarrollo
Requisitos: JDK 17+, Node 22, Android Studio, Xcode 16+ (macOS).

```bash
# Management en http://localhost:8080 (CORS con http://localhost:8082) y stuvgraph-api en http://localhost:8090 (PORT=8090,
# GRAPH_CORS_ALLOWED_ORIGINS=http://localhost:8082)
npm run build:shared && npm install && npm run start     # Web → http://localhost:8082/
./gradlew :sharedLogic:jsNodeTest                         # pruebas de sharedLogic
./gradlew :androidApp:assembleDevDebug                    # Android (emulador: 10.0.2.2:8080 y :8090)
open iosApp/iosApp.xcodeproj                               # iOS (esquema Dev)
```

## Despliegue
Ver [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Resumen: tag `vX.Y.Z` → GitHub Actions construye la web, publica la imagen
`stuvvion/stuvgraph-app:<X.Y.Z>` (linux/arm64) en ECR y ejecuta `deploy.sh stuvgraph-app <X.Y.Z>` en el servidor por SSM.

## Estado de validación
- `sharedLogic`: 5 pruebas comunes en verde en JS (Node).
- Web: `tsc --noEmit` y `vite build` en verde; prueba en navegador (Playwright) del flujo login → organización sin proyectos → crear proyecto → tipos → entradas → editor, con la API simulada.
- **Android e iOS: NO VERIFICADOS** (este entorno no alcanza Google Maven ni tiene Xcode). Primer paso: `./gradlew :androidApp:assembleDevDebug` y build del esquema Dev en Xcode.
