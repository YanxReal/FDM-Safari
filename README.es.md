# FDM Safari

**Port no oficial de la extensión de Free Download Manager para Safari** — integración nativa con FDM, captura declarativa de descargas, página de handoff y un proyecto Xcode listo para compilar.

[![macOS 27.2+](https://img.shields.io/badge/macOS-27.2%2B-black?logo=apple&logoColor=white)](#-requisitos)
[![Safari 27.2](https://img.shields.io/badge/Safari-27.2-006CFF?logo=safari&logoColor=white)](#-requisitos)
[![Xcode 27.2](https://img.shields.io/badge/Xcode-27.2-147EFB?logo=xcode&logoColor=white)](#-requisitos)
[![Manifest V3](https://img.shields.io/badge/WebExtension-Manifest_V3-4285F4)](#-cómo-funciona)
[![Swift 5](https://img.shields.io/badge/Swift-5-F05138?logo=swift&logoColor=white)](https://swift.org)
[![Checks](https://github.com/YanxReal/FDM-Safari/actions/workflows/checks.yml/badge.svg)](https://github.com/YanxReal/FDM-Safari/actions/workflows/checks.yml)
[![GitHub stars](https://img.shields.io/github/stars/YanxReal/FDM-Safari?style=social)](https://github.com/YanxReal/FDM-Safari)
[![License: Proprietary](https://img.shields.io/badge/License-Proprietary-red.svg)](LICENSE)

> 🌐 **Idioma:** [English](README.md) | **Español**

[Vista general](#-vista-general) • [Funciones](#-funciones) • [Capturas](#-capturas) • [Cómo funciona](#-cómo-funciona) • [Requisitos](#-requisitos) • [Descarga e instalación](#-descarga-e-instalación) • [Compilar](#-compilar) • [Estructura](#-estructura-del-proyecto) • [Limitaciones](#-limitaciones-de-safari) • [Problemas](#-solución-de-problemas) • [Seguridad](#-seguridad) • [Roadmap](#-roadmap) • [Apoyar](#-apoyar) • [Contribuir](#-contribuir) • [Licencia](#-licencia)

---

## Índice

1. [Vista general](#-vista-general)
2. [Funciones](#-funciones)
3. [Capturas](#-capturas)
4. [Cómo funciona](#-cómo-funciona)
5. [Requisitos](#-requisitos)
6. [Descarga e instalación](#-descarga-e-instalación)
7. [Compilar](#-compilar)
8. [Estructura del proyecto](#-estructura-del-proyecto)
9. [Configuración](#-configuración)
10. [Limitaciones de Safari](#-limitaciones-de-safari)
11. [Solución de problemas](#-solución-de-problemas)
12. [Seguridad](#-seguridad)
13. [Roadmap](#-roadmap)
14. [Apoyar](#-apoyar)
15. [Contribuir](#-contribuir)
16. [Licencia](#-licencia)
17. [Agradecimientos](#-agradecimientos)

---

## 🔭 Vista general

FDM Safari lleva la integración de **Free Download Manager** a Safari. Conserva la barra de herramientas, menús contextuales, manejo de cookies y protocolo nativo de la extensión original, y añade rutas de captura específicas para las carencias de Safari.

Safari no tiene API de `downloads` ni `webRequest` bloqueante. Este port lo resuelve con **redirecciones de `declarativeNetRequest`**, **captura de clics y formularios** mediante content scripts, y una **página de handoff** que entrega la URL original a FDM antes de que Safari empiece su propia descarga.

Safari tampoco permite que una extensión web lance un host nativo externo. Por eso la app Xcode tiene dos partes:

- una **app extension de Safari en sandbox** (`FDM Safari Extension.appex`), que Safari registra y habilita;
- una **app contenedora sin sandbox** (`FDM Safari.app`) que ejecuta el `wenativehost` real de FDM y se comunica con la appex mediante una cola local de ficheros.

| | |
|---|---|
| 🧲 **Integración nativa** | `wenativehost` real, cookies, referrer, POST y user-agent |
| 🚦 **Captura DNR** | 62 extensiones + 10 reglas de query, en mayúsculas y minúsculas |
| 🖱️ **Clics y formularios** | Enlaces, clic central, atributo `download`, botones de descarga y POST |
| 🪄 **Página de handoff** | URL original y “Open in Safari instead” con regla DNR temporal |
| 🎛️ **Panel de control** | Estado de FDM, descargar página, URL manual, pausa y skip por sitio |
| 🧱 **Todo en Xcode** | Scheme compartido, pre-action automática y builds Debug/Release |
| 🇬🇧 **UI en inglés** | Solo se distribuye `_locales/en` |
| 🛡️ **Appex en sandbox** | Safari exige App Sandbox en la extensión; la app va sin sandbox por diseño |

> **Proyecto no oficial.** Free Download Manager y su extensión son propiedad de FreeDownloadManager.ORG. Este repositorio es un port de interoperabilidad, no una release oficial. Consulta [Licencia](#-licencia) y [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

---

## ✨ Funciones

- **Captura automática de navegaciones.** `declarativeNetRequest` redirige navegaciones de descarga antes de que Safari empiece. Cubre URLs directas, enlaces, `window.open`, `location` y “Download Linked File” de Safari.
- **Conjunto amplio de reglas.** 62 extensiones (`zip`, `dmg`, `pkg`, `exe`, `msi`, `apk`, `torrent`, `mp4`, `mkv`, `mp3`, `epub`, …) y los parámetros `download=`, `dl=`, `attachment=`, `export=` y `filename=`, en minúsculas y mayúsculas.
- **Clics, clic central y formularios.** Los content scripts capturan enlaces con `download`, URLs de descarga, botones cuyo texto y ruta indican descarga, y envíos de formulario conservando el body.
- **Página de handoff.** Cada redirección muestra la URL original y un botón **Open in Safari instead** que instala una regla DNR temporal de tipo `allow` para evitar bucles.
- **Panel del popup.** Estado/versión de FDM, “Download this page with FDM”, campo de **URL manual**, pausa global y skip por sitio.
- **Menús contextuales.** Los originales de FDM (enlace/imagen/todos/selección/página/vídeo) más **Download with FDM (Safari)** y **Download this page with FDM**.
- **Consentimiento de cookies.** Usa la misma pestaña por origen que la extensión de Chrome; no se comparte ninguna cookie sin aprobación.
- **Diálogo nativo de FDM.** Cookies, referrer, POST y user-agent llegan al mismo diálogo “Nueva descarga” que usa Chrome.
- **Puente resistente.** Reinicios del service worker limpios (menús duplicados y callback no soportado de `alarms.create` corregidos), relanzamiento automático de la app y reinicio del host nativo si muere.
- **UI de la extensión en inglés.** Solo se incluye `_locales/en`, así que el idioma de Safari no la traduce.

---

## 📸 Capturas

| Panel del popup | Handoff de descarga |
|---|---|
| <img src="docs/images/popup.png" width="360" alt="Popup de FDM Safari" /> | <img src="docs/images/handoff.png" width="620" alt="Handoff de FDM Safari" /> |

<p align="center">
  <img src="docs/images/container-app.png" width="520" alt="App contenedora de FDM Safari" />
</p>

El popup muestra estado del host nativo, versión de FDM, auto-captura, acción para la página actual, URL manual, pausa/skip, opciones de FDM y los botones de apoyo en GitHub. La página de handoff es lo que Safari muestra en lugar de iniciar su propia descarga. La app contenedora arranca el puente y enlaza al mismo repositorio.

---

## 🧠 Cómo funciona

```mermaid
flowchart LR
    A[Página / enlace / formulario en Safari] -->|clic, form o redirección DNR| B[Background de la WebExtension]
    B -->|runtime.sendNativeMessage| C[SafariWebExtensionHandler en sandbox]
    C <-->|ficheros JSON outbox / inbox| D[App contenedora sin sandbox]
    D -->|frames nativos de Chrome| E[wenativehost de FDM]
    E -->|QLocalSocket| F[Free Download Manager 6]
```

### Rutas de captura

1. **Content script** — intercepta descargas probables en clic, clic central y submit, recoge cookies y envía `create_downloads` a FDM.
2. **declarativeNetRequest** — para navegaciones que no pasan por un click (URL escrita, JavaScript, “Download Linked File”), Safari redirige a `download-handoff.html?url=…` antes de descargar.
3. **Handoff** — una página de la extensión interpreta la URL, pide al background que la envíe a FDM y ofrece el fallback a Safari.
4. **URL manual** — el popup puede enviar cualquier `http(s)` a FDM cuando Safari oculta la respuesta tras `Content-Disposition` y la URL no tiene pistas.

### Por qué la app contenedora no está en sandbox

La app contenedora necesita:

- ejecutar `/Applications/Free Download Manager.app/Contents/MacOS/wenativehost`;
- conectarse al `QLocalSocket` de FDM en el directorio temporal del usuario;
- leer/escribir la cola del contenedor del appex.

App Sandbox bloquea las tres cosas. Si se mete en sandbox fallan el handshake, settings, cookies y `create_downloads`; solo quedaría un handoff básico de URL. La **appex sí está en sandbox** porque Safari/PlugInKit lo exige. Consulta [SECURITY.md](SECURITY.md).

### Puente nativo

La appex corre en el sandbox de Safari y no puede lanzar el host de FDM. Escribe peticiones en un outbox dentro de su propio contenedor; la app contenedora las lee, las reenvía como JSON con framing de Chrome a `wenativehost` y escribe las respuestas en un inbox. La app se relanza automáticamente si no está abierta.

---

## 📦 Requisitos

| Requisito | Versión | Notas |
|---|---|---|
| **macOS** | 27.2+ | Probado en macOS 27.2.1 |
| **Safari** | 27.2+ | Probado con Safari 27.2; DNR moderno necesario |
| **Xcode** | 27.2+ | El proyecto usa el formato de Xcode 27 |
| **Free Download Manager** | 6.36+ | En `/Applications/Free Download Manager.app`; probado con 6.36.0 |
| **Node.js** | 18+ | Solo para `node --check` y CI |
| **Arquitectura** | arm64 | El `wenativehost` actual es arm64 |

> `wenativehost` se busca en esa ruta. Si FDM está en otro sitio, cambia `fdmHostPath` en `FDM Safari Extension/FDMHostBridge.swift`.

---

## 📥 Descarga e instalación

Descarga la última build desde [Releases](https://github.com/YanxReal/FDM-Safari/releases/latest):

| Asset | Uso |
|---|---|
| `FDM-Safari-3.3.15-macOS.zip` | App portable — descomprime y mueve `FDM Safari.app` a `/Applications` |
| `SHA256SUMS.txt` | Checksums opcionales del release |

1. Descomprime el release y mueve **FDM Safari.app** a `/Applications`.
2. Abre la app una vez. Arranca el puente nativo y muestra instrucciones. Puedes cerrar la ventana; el puente sigue activo.
3. En Safari, abre **Ajustes → Extensiones** y activa **Free Download Manager**.
4. Pon el acceso a sitios en **Permitir siempre en todos los sitios** para que DNR y los content scripts funcionen.
5. Pulsa el botón de FDM en la barra de herramientas.

### Gatekeeper

La build local está firmada con Apple Development, no notarizada. Si macOS la bloquea:

```bash
xattr -cr "/Applications/FDM Safari.app"
open "/Applications/FDM Safari.app"
```

Si Safari no lista la extensión, cierra y reabre Safari o registra la appex:

```bash
pluginkit -a "/Applications/FDM Safari.app/Contents/PlugIns/FDM Safari Extension.appex"
```

Después vuelve a **Ajustes → Extensiones**. Para builds ad-hoc, Safari también tiene **Ajustes → Developer → Allow unsigned extensions**.

---

## 🚀 Compilar

```bash
git clone https://github.com/YanxReal/FDM-Safari.git
cd FDM-Safari
open "FDM Safari.xcodeproj"
```

Selecciona el scheme **FDM Safari** y pulsa **Run**. El scheme compartido tiene una **pre-action de Build** que regenera el service worker automáticamente.

### Línea de comandos

```bash
# opcional: regenerar el service worker a mano
./Scripts/build_web_extension.sh

# build Debug
xcodebuild -project "FDM Safari.xcodeproj" \
  -scheme "FDM Safari" \
  -configuration Debug \
  -derivedDataPath Build build

# Release + zip en Dist/
./Scripts/package_release.sh
```

O usa el `Makefile`:

```bash
make build      # build Debug
make release    # Release + Dist/FDM-Safari-3.3.15-macOS.zip
make check      # regenerar worker + comprobar sintaxis JS
make open       # abrir el proyecto Xcode
```

El proyecto está configurado con `DEVELOPMENT_TEAM = 36ZZP8X3F5` y firma automática. Cambia el equipo en **Signing & Capabilities** si usas otra cuenta.

---

## 🗂️ Estructura del proyecto

```
FDM Safari.xcodeproj          Proyecto Xcode + scheme compartido “FDM Safari”
FDM Safari/                   App contenedora macOS (Swift, sin sandbox)
FDM Safari Extension/         App extension Safari (Swift, con sandbox)
  Resources/                  Fuente web: manifest, HTML, CSS, JS, assets, _locales
Scripts/
  build_web_extension.sh      Concatena Resources/src/js en el service worker
  package_release.sh          Build Release + app y zip en Dist/
Tools/
  nativehost_probe.swift      Sonda independiente del protocolo nativo
docs/
  architecture.md             Detalle de captura, puente y sandbox
  images/                     Capturas del README
Dist/                         Salida de release generada (ignorada por git)
Reference/                    Extensión original de Chrome, solo local (ignorada)
```

La extensión web vive directamente en `FDM Safari Extension/Resources`, así que Xcode muestra el manifest, scripts, páginas, assets y locale reales. El único fichero generado es `Resources/dist/js/service_worker_safari.js`; el scheme lo regenera automáticamente.

---

## ⚙️ Configuración

| Ajuste | Dónde | Valor por defecto |
|---|---|---|
| Ruta del host nativo | `FDM Safari Extension/FDMHostBridge.swift` | `/Applications/Free Download Manager.app/Contents/MacOS/wenativehost` |
| Bundle ID de la app | Target **FDM Safari** | `org.freedownloadmanager.safari` |
| Bundle ID de la appex | Target **FDM Safari Extension** | `org.freedownloadmanager.safari.Extension` |
| Equipo de desarrollo | Ajustes de los targets | `36ZZP8X3F5` |
| Idioma de la extensión | `Resources/_locales/en` | Inglés |
| Reglas DNR | `Resources/src/js/safari_dnr.js` | 62 extensiones + 10 query rules |
| Límites de captura | Ajustes de FDM → Integración con navegador | Igual que FDM |

El puente deriva la ruta del contenedor del appex a partir del bundle ID, así que cambiar los identificadores mantiene la cola funcionando mientras el appex termine en `.Extension`.

---

## ⚠️ Limitaciones de Safari

- **Sin API `downloads` ni `webRequest` bloqueante.** Una descarga ya iniciada por Safari no se puede cancelar desde la extensión. DNR y los content scripts evitan la mayoría de casos.
- **Content-Disposition sin pista en la URL.** Una respuesta `attachment` en una URL sin extensión y sin `download`/`dl`/`attachment`/`export`/`filename` es invisible para DNR. Usa la **URL manual** del popup.
- **Sin cookies `HttpOnly`.** Safari no las expone; FDM recibe las cookies que Safari permite.
- **Sin API de notificaciones.** La pestaña de consentimiento se abre directamente.
- **Clic sintético protegido.** Safari puede rechazar activar la extensión por automatización; actívala a mano.
- **No apta para App Store.** La app contenedora va sin sandbox para ejecutar el host de FDM. Es una build local/Developer ID.

---

## 🧰 Solución de problemas

| Síntoma | Solución |
|---|---|
| **La extensión no aparece** | Cierra y reabre Safari; ejecuta `pluginkit -a` con la appex; revisa **Ajustes → Extensiones** |
| **“FDM is not connected”** | Abre `/Applications/FDM Safari.app` una vez; confirma que FDM está instalado; reabre el popup |
| **Las descargas siguen en Safari** | Usa la URL manual o el menú **Download with FDM (Safari)**; las URLs sin pistas no las ve DNR |
| **“Waiting for FDM native host…”** | Abre la app; revisa `~/Library/Containers/org.freedownloadmanager.safari.Extension/Data/Library/Application Support/FDM-Safari-Bridge/appex.log` |
| **Entradas duplicadas de FDM** | Hay una copia de build registrada. Ejecuta `pluginkit -r` sobre las appex antiguas y deja solo `/Applications/FDM Safari.app` |
| **Error de firma en Xcode** | Selecciona tu equipo en **Signing & Capabilities** en ambos targets; el proyecto trae `36ZZP8X3F5` |
| **El service worker no se actualiza** | La pre-action del scheme debería hacerlo; o ejecuta `./Scripts/build_web_extension.sh` |
| **Gatekeeper bloquea la app** | `xattr -cr "/Applications/FDM Safari.app"` |

---

## 🔐 Seguridad

- **Sin servidor de red.** El puente usa ficheros locales dentro del contenedor del appex y stdio hacia el host nativo de FDM.
- **Sin credenciales almacenadas.** Las cookies se leen de Safari solo al entregar una descarga; la extensión no las persiste.
- **Extensión en sandbox.** Safari exige App Sandbox en `FDM Safari Extension.appex`; solo accede a su propio contenedor.
- **App contenedora sin sandbox.** Necesaria para ejecutar `wenativehost` y conectar al socket local de FDM. No escucha en ningún puerto.
- **Consentimiento de cookies.** Las peticiones nativas de FDM pasan por una pestaña de consentimiento por origen.
- **Código upstream de terceros.** FDM y su extensión son propiedad de FreeDownloadManager.ORG. Consulta [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Reporta problemas de seguridad de forma privada según [SECURITY.md](SECURITY.md).

---

## 🗺️ Roadmap

- [ ] Notificación nativa opcional de macOS al entregar una descarga a FDM.
- [ ] Más heurísticas para botones de descarga con URLs poco habituales.
- [ ] CI macOS automatizada (build firmada/notarizada).
- [ ] Helper de instalación/desinstalación del registro del appex.
- [ ] Controles por sitio más granulares desde el popup.
- [ ] Investigar una arquitectura totalmente sandboxed con un helper sin perder funciones nativas.

---

## 💛 Apoyar

FDM Safari es un port gratuito y no oficial mantenido en tiempo libre. Si te ahorra tiempo:

- ⭐ **Dale una estrella al repo:** [github.com/YanxReal/FDM-Safari](https://github.com/YanxReal/FDM-Safari)
- 🐛 **Reporta un bug:** [abre un issue](https://github.com/YanxReal/FDM-Safari/issues/new/choose)
- 📣 **Compártelo** con otro usuario de Safari + FDM.

El popup de Safari y la app contenedora incluyen estos enlaces. No hay versión
de pago ni donación obligatoria. Consulta [SUPPORT.md](SUPPORT.md).

## 🤝 Contribuir

Las contribuciones son bienvenidas. Lee [CONTRIBUTING.md](CONTRIBUTING.md) antes de abrir un PR.

- Mantén la UI de la extensión en inglés (`_locales/en` únicamente).
- No subas `Dist/` ni `Reference/`.
- Ejecuta `make check` y un build limpio Debug/Release antes de enviar.
- Mantén actualizadas las limitaciones de Safari y el modelo de seguridad.

---

## 📄 Licencia

**Proprietary — All Rights Reserved.** El puente Swift, scripts, documentación y proyecto originales son © 2026 Yanx. No se conceden derechos sobre el código, assets o aplicación de Free Download Manager; siguen siendo propiedad de FreeDownloadManager.ORG.

Consulta [LICENSE](LICENSE) y [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Es un proyecto de interoperabilidad no oficial, sin afiliación ni respaldo de FreeDownloadManager.ORG.

---

## 🙏 Agradecimientos

- **FreeDownloadManager.ORG** por Free Download Manager y su host nativo.
- **Apple / WebKit** por Safari Web Extensions, `declarativeNetRequest` y `SFSafariWebExtensionHandler`.
- **REA** por el análisis estático del bundle JavaScript original y `wenativehost`.
- A los autores y traductores originales de la extensión de FDM.

---

## 🔬 Notas técnicas

La extensión original de Chrome se inspeccionó con REA:

- Análisis de la aplicación JavaScript: `ev_c79fcac203081caf50216113d42c6659f37ef25f04693f1380ae72d85d373307`
- Vista general Mach-O de `wenativehost`: `ev_9a35fe26d1e9c60923986a881993ddba822eed34fc2dd76bd372b96923f0e82f`

El protocolo se confirmó lanzando `wenativehost` con un origen de extensión Chrome e intercambiando handshake/`query_settings` con framing JSON de longitud; FDM respondió `6.36.0.7128`. Más detalle en [docs/architecture.md](docs/architecture.md).
