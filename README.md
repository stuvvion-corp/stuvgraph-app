# StuvGraph Studio — panel del CMS headless (Web · Android · iPhone · iPad · Mac · Windows)

Panel nuevo de StuvGraph sobre **stuvgraph-api** (Spring Boot WebFlux, REST + GraphQL + IA en Amazon Bedrock).
Sustituye al panel del CMS PHP. Mismo modelo que **manager**: lógica compartida en Kotlin Multiplatform, web en React y
apps nativas.

| Módulo | Contenido |
|---|---|
| `sharedLogic` | KMP (Android, iOS, escritorio, JS): login contra Management (portal de clientes), sesión con refresh serializado, almacenamiento seguro por plataforma, cliente Ktor de stuvgraph-api con `X-Project-Id` del proyecto activo, DTOs y pruebas. |
| `webApp` | SPA React 18 + Vite 7 + Tailwind 4 + shadcn/ui sobre la librería Kotlin/JS. Se publica en `https://studio.stuvvion.com/{tenant}` ({tenant} = slug del proyecto). |
| `sharedUI` | Compose Multiplatform (Android, iPhone, iPad, Mac y Windows): acceso, contenido con editor completo, medios, proyectos y observabilidad. |
| `androidApp` | Aplicación Android con la interfaz de `sharedUI`. |
| `iosApp` | Proyecto Xcode para iPhone y iPad (iOS 18.2) con la interfaz de `sharedUI`; en Mac con Apple silicon también se puede instalar como app de iPad. |
| `desktopApp` | Aplicación instalable para Mac y Windows. Guarda la sesión cifrada; la clave vive en el Llavero (Mac) o en el Administrador de credenciales (Windows). |

## Qué hace el panel web
- **Acceso** con la cuenta de cliente de STUVVION (Management). El rol de la organización decide los permisos: OWNER/ADMIN todo; EDITOR/MEMBER contenido, medios e IA; el resto lectura.
- **Proyectos** de la organización: crear (OWNER/ADMIN), elegir el activo, idiomas.
- **Tipos de contenido**: colecciones, tipos únicos y componentes; 19 tipos de campo, validaciones, relaciones, componentes repetibles y zonas dinámicas; propuesta de modelo con IA.
- **Entradas** por idioma (X-Locale) con control de versión optimista, flujo editorial (borrador, revisión, publicada, archivada), programación con fecha, historial con comparación de versiones y restauración, SEO.
- **IA** (Bedrock vía stuvgraph-api), en el editor web: generar, reescribir, traducir título, contenido y secciones, sugerir SEO y describir imágenes, una a una o por lotes. El resultado va al editor; nada se guarda sin revisión.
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

## iPhone, iPad, Mac y Windows
Una sola interfaz se adapta al ancho: barra inferior en teléfono, barra lateral compacta en tableta y menú completo en pantallas anchas.

Permite crear, editar, publicar, programar, archivar y restaurar entradas por idioma, subir y organizar medios, cambiar de proyecto y ver la
observabilidad. El texto enriquecido se edita como HTML con botones de formato y vista del resultado. Se hacen solo en la web: diseñar tipos de
contenido, usuarios, ajustes del proyecto, webhooks, claves API, IA y analítica.

**iPhone y iPad.** Abre `iosApp/iosApp.xcodeproj` en Xcode, pon tu `TEAM_ID` en `iosApp/Configuration/Config.xcconfig` y ejecuta. Las direcciones de cada
ambiente están en `iosApp/Configuration/Environments/`. Publicar en TestFlight o App Store requiere una cuenta de Apple Developer.

**Mac y Windows.**
```bash
./gradlew :desktopApp:run                              # ejecutar en desarrollo
./gradlew :desktopApp:packageDmg -Pstuvvion.env=prod   # instalador de Mac (solo en macOS)
./gradlew :desktopApp:packageMsi -Pstuvvion.env=prod   # instalador de Windows (solo en Windows)
```
También se generan en GitHub: Actions, `apps`, *Run workflow*. Prod ya trae sus direcciones; QA necesita las variables de repositorio
`APP_MANAGEMENT_BASE_URL` y `APP_CMS_BASE_URL`. El instalador de Windows es por usuario y no pide permisos de administrador. Los instaladores salen
sin firmar: Windows y macOS mostrarán un aviso hasta que se agreguen los certificados de firma.

## Despliegue
Ver [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Resumen: tag `vX.Y.Z` → GitHub Actions construye la web, publica la imagen
`stuvvion/stuvgraph-app:<X.Y.Z>` (linux/arm64) en ECR y ejecuta `deploy.sh stuvgraph-app <X.Y.Z>` en el servidor por SSM.

## Estado de validación
- `sharedLogic`, `sharedUI` y `desktopApp`: pruebas en verde en JVM; `sharedLogic` también en JS (Node). El código Kotlin de iOS compila.
- Web: `tsc --noEmit` y `vite build` en verde; prueba en navegador (Playwright) del flujo login → organización sin proyectos → crear proyecto → tipos → entradas → editor, con la API simulada.
- **NO VERIFICADO:** APK de Android, build en Xcode e instaladores `.dmg` y `.msi` (requieren Android SDK, macOS y Windows). El workflow `apps` cubre Android y los instaladores.

## Plugins del editor (web)
Un plugin es una página web que Studio abre en un marco aislado junto al editor de posts y páginas (Plugins › Install plugin). No ve la sesión ni el panel: recibe lo que se está editando y propone cambios, que nadie guarda hasta pulsar guardar.

```js
const send = (message) => parent.postMessage({ source: 'stuvgraph-plugin', ...message }, '*')

addEventListener('message', (e) => {
  if (e.source !== parent || e.data?.source !== 'stuvgraph') return
  const { type, id, locale, title, content, slug, seo } = e.data.entry // llega al abrir y con cada cambio
})
send({ type: 'ready' })                                       // pide el contenido
send({ type: 'resize', height: 220 })                         // alto del panel, entre 60 y 800
send({ type: 'set', values: { title, content, slug, seo } })  // solo lo que cambie, en el idioma activo
```

El servidor del plugin debe permitir que se abra en un marco (`Content-Security-Policy: frame-ancestors https://studio.stuvvion.com`). Como corre sin origen propio, no puede usar cookies ni `localStorage`.
