<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.zh.md">中文</a> | <a href="README.md">English</a> | <a href="README.fr.md">Français</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.it.md">Italiano</a> | <a href="README.pt-BR.md">Português (BR)</a>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/mcp-tool-shop-org/brand/main/logos/vocal-synth-engine/readme.png" alt="Vocal Synth Engine" width="400" />
</p>

<p align="center">
  <a href="https://github.com/mcp-tool-shop-org/vocal-synth-engine/actions/workflows/ci.yml"><img src="https://github.com/mcp-tool-shop-org/vocal-synth-engine/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://codecov.io/gh/mcp-tool-shop-org/vocal-synth-engine"><img src="https://codecov.io/gh/mcp-tool-shop-org/vocal-synth-engine/graph/badge.svg" alt="Coverage"></a>
  <a href="https://www.npmjs.com/package/@mcptoolshop/vocal-synth-engine"><img src="https://img.shields.io/npm/v/@mcptoolshop/vocal-synth-engine" alt="npm"></a>
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="License: MIT">
  <img src="https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&logoColor=white" alt="Node >=20">
  <a href="https://scorecard.dev/viewer/?uri=github.com/mcp-tool-shop-org/vocal-synth-engine"><img src="https://api.scorecard.dev/projects/github.com/mcp-tool-shop-org/vocal-synth-engine/badge" alt="OpenSSF Scorecard"></a>
  <a href="https://www.bestpractices.dev/en/projects/17836"><img src="https://www.bestpractices.dev/projects/17836/badge" alt="OpenSSF Best Practices"></a>
</p>

[![Puntuación M8ven](https://m8ven.ai/badge/mcp/mcp-tool-shop-org/vocal-synth-engine)](https://m8ven.ai/mcp/mcp-tool-shop-org/vocal-synth-engine?s=readme)

<p align="center"><strong>Motor de instrumento vocal determinista: síntesis aditiva, preajustes de voz, transmisión de WebSocket en tiempo real, sesiones de improvisación multiusuario, interfaz de usuario tipo cabina de mando.</strong></p>

Un motor de instrumento vocal determinista creado en TypeScript. Renderiza voces cantadas a partir de datos de partitura utilizando síntesis aditiva, preajustes de voz y transmisión de WebSocket en tiempo real. Reproduce en vivo a través de teclado/MIDI, colabora en sesiones de improvisación multiusuario o renderiza partituras a WAV.

## Qué hace

- **Síntesis vocal aditiva**: armónicos + envolvente espectral + residuo de ruido.
- **15 preajustes de voz**: artefactos de análisis congelados de las voces de Kokoro TTS + preajustes de laboratorio, cada uno con múltiples timbres.
- **Renderizado polifónico**: polifonía máxima configurable con gestión del estado por voz y "robo" de voz.
- **Modo en vivo**: reproduce notas a través de teclado o MIDI con transmisión de audio WebSocket en tiempo real.
- **Sesiones de improvisación**: sesiones colaborativas multiusuario con autoridad del anfitrión, atribución de participantes y grabación.
- **Entrada de partitura**: carga un archivo `VocalScore` en una pista para la reproducción automática sincronizada con el transporte.
- **Grabación y exportación**: captura interpretaciones en vivo en un archivo EventTape, exporta a WAV con toda la información de procedencia.
- **Letras y fonemas**: canalización de grafema a fonema con visualización de la pista de fonemas.
- **Interfaz de usuario tipo cabina de mando**: SPA basada en el navegador con editor de piano roll, teclado en vivo, panel XY, banco de renderizado y telemetría.
- **Determinista**: RNG con semilla, salida reproducible a partir de las mismas entradas.

## Arquitectura

```
                          ┌─── Cockpit UI (browser SPA) ───┐
                          │  Piano Roll  │  Live  │ Renders │
                          └──────────────┴────────┴─────────┘
                                     │        │
                              REST API    WebSocket
                                     │    /ws  /ws/jam
                          ┌──────────┴────────┴─────────────┐
                          │        Express Server            │
                          │  Render API │ Jam Sessions       │
                          └──────┬──────┴───────┬────────────┘
                                 │              │
                      StreamingVocalSynthEngine  │
                        LiveSynthEngine ─────────┘
                                 │
                    ┌────────────┼─────────────┐
              VoicePreset    DSP (FFT)    Curves (ADSR,
              (.f32 blobs)   Pitch Det.   vibrato, automation)
```

**Directorios clave:**

| Directorio | Propósito |
|-----------|---------|
| `src/engine/` | Motor de síntesis principal: motor de renderizado en bloques, motor de transmisión, curvas ADSR/vibrato. |
| `src/dsp/` | Procesamiento de señal: FFT, detección de tono. |
| `src/preset/` | Esquema, cargador y solucionador de VoicePreset. |
| `src/server/` | Servidor de API Express + WebSocket, gestor de sesiones de improvisación. |
| `src/types/` | Tipos compartidos: partituras, protocolo de improvisación, preajustes. |
| `src/cli/` | Herramientas CLI orientadas al usuario (analizar, crear-preajuste, comparar, inspeccionar, reproducir-partitura, resintetizar, generar-vocal-wav, fonetizar, partitura-desde-midi). |
| `tests/` | Conjuntos de pruebas unitarias de Vitest, pruebas de fuzzing de propiedades, MCP, REST e integración de WebSocket. |
| `apps/cockpit/` | Interfaz de usuario de la cabina de mando del navegador (Vite + TS puro). |
| `presets/` | 15 preajustes de voz agrupados con datos de timbre binarios. |

## Instalación

Instalar desde npm (publicado con atestaciones de procedencia de Sigstore):

```bash
npm install @mcptoolshop/vocal-synth-engine
```

O ejecutar el servidor MCP de stdio directamente con cero instalaciones globales:

```bash
npx -y -p @mcptoolshop/vocal-synth-engine vocal-synth-engine-mcp
```

Las exportaciones de subruta pública incluyen `@mcptoolshop/vocal-synth-engine` (raíz), `/engine/live`, `/engine/streaming`, `/engine/renderer`, `/engine/curves`, `/engine/consonantProfiles`, `/preset/loader`, `/preset/schema`, `/phonemize`, `/types/score`, `/types/scoreSchema` y `/server`.

Para trabajar a partir de una copia de la fuente local:

```bash
git clone https://github.com/mcp-tool-shop-org/vocal-synth-engine.git
cd vocal-synth-engine
npm ci
npm run build
```

## Inicio rápido

```bash
npm ci
npm run dev
```

El servidor de desarrollo se inicia en `http://localhost:4321`. La interfaz de usuario de la cabina de mando se sirve desde el mismo puerto.

## Interfaz de usuario de la cabina de mando

La cabina de mando es una SPA basada en el navegador con tres pestañas:

### Editor de partituras
- Piano roll con arrastrar para crear, mover y cambiar el tamaño de las notas (rango C2-C6).
- Controles por nota: velocidad, timbre, aspereza, vibrato, portamento.
- Entrada de letras con generación automática de fonemas.
- Superposición de la pista de fonemas sincronizada con el piano roll.
- Renderizar a WAV con preajuste, polifonía, semilla y BPM configurables.

### Modo en vivo
- Teclado cromático de 24 teclas (ratón + asignaciones de teclas).
- Entrada de dispositivo MIDI con filtrado de canales.
- Panel XY para la modificación de timbre en tiempo real (X) y la aspereza (Y).
- Pedal de sustain, controles deslizantes de velocidad/aspereza, controles de vibrato.
- Metrónomo con cuadrícula de cuantización (1/4, 1/8, 1/16).
- Calibración de latencia (preajustes bajo/equilibrado/seguro).
- Grabar interpretaciones y guardar en el banco de renderizado.
- Telemetría en vivo: voces, pico de dBFS, RTF, riesgo de clics, fluctuación de WS.

### Banco de renderizado
- Examinar, reproducir, fijar, cambiar el nombre y eliminar renderizados guardados.
- Cargar la partitura de un renderizado de nuevo en el editor.
- Comparación de telemetría lado a lado entre renderizados.
- Seguimiento de la procedencia: SHA del commit, hash de la partitura, hash de WAV.

## Sesiones de improvisación

Sesiones colaborativas multiusuario a través de WebSocket (`/ws/jam`):

- **Autoridad del anfitrión**: el creador de la sesión controla el transporte, las pistas, la grabación y la cuantización.
- **Participación de invitados**: los invitados pueden reproducir notas en cualquier pista, pero no pueden modificar el estado de la sesión.
- **Propiedad de la pista**: las pistas pertenecen a su creador; solo el propietario o el anfitrión pueden modificar o eliminar.
- **Atribución de participantes**: cada evento de nota en el EventTape registra quién lo reprodujo.
- **Modo de entrada de partitura**: carga un archivo `VocalScore` en una pista para la reproducción automática sincronizada con el transporte.
- **Grabación**: captura todas las notas de los participantes en un archivo EventTape, exporta a WAV.
- **Metrónomo**: metrónomo compartido con BPM y compás configurables.

### Protocolo de improvisación

Los clientes se conectan a `/ws/jam` e intercambian mensajes JSON:

```
Client: jam_hello → Server: jam_hello_ack (participantId)
Client: session_create → Server: session_created (snapshot)
Client: session_join → Server: session_joined (snapshot)
Client: track_note_on/off → Server: track_note_ack
Client: record_start/stop → Server: record_status
Client: record_export → Server: record_exported (renderId)
Client: track_set_score → Server: score_status
```

## API

| Punto final | Método | Autenticación | Descripción |
|----------|--------|------|-------------|
| `/api/health` | GET | No | Estado, versión y tiempo de actividad del servidor. |
| `/api/presets` | GET | No | Listar preajustes de voz con timbres y metadatos. |
| `/api/phonemize` | POST | Sí | Convertir texto de letras en eventos de fonemas. |
| `/api/render` | POST | Sí | Renderizar una partitura a WAV. |
| `/api/renders` | GET | Sí | Listar todos los renderizados guardados. |
| `/api/renders/:id/audio.wav` | GET | Sí | Descargar el archivo WAV del renderizado. |
| `/api/renders/:id/score` | GET | Sí | JSON de la partitura original. |
| `/api/renders/:id/meta` | GET | Sí | Metadatos del renderizado. |
| `/api/renders/:id/telemetry` | GET | Sí | Telemetría del renderizado (pico, RTF, clics). |
| `/api/renders/:id/provenance` | GET | Sí | Procedencia (commit, hashes, configuración). |

La autenticación es opcional: se habilita cuando `AUTH_KEYS_FILE`, `AUTH_KEYS` o `AUTH_TOKEN` se establecen en el entorno. Las rutas REST de HTTP aceptan solo encabezados `Authorization: Bearer <token>` (los parámetros de consulta `?token=` se rechazan en las rutas HTTP para evitar fugas de registro). Las actualizaciones de WebSocket (`/ws` y `/ws/jam`) aceptan `Authorization: Bearer <token>` o `Sec-WebSocket-Protocol: vse.v1, vse.bearer.<base64url>` (con una alternativa de `?token=` a menos que se establezca `DISABLE_WS_QUERY_TOKEN=true`).

### WebSocket

| Ruta | Propósito |
|------|---------|
| `/ws` | Modo en vivo: reproducción de notas de un solo usuario con transmisión de audio. |
| `/ws/jam` | Sesiones de improvisación: colaboración multiusuario con grabación. |

## Servidor MCP

vocal-synth-engine incluye un servidor MCP (Protocolo de contexto de modelo), de modo que los agentes de Claude y otros clientes MCP puedan llamar al motor directamente; no se necesita ninguna infraestructura HTTP. Se inicia a través de la entrada `vocal-synth-engine-mcp` bin (transporte stdio).

Herramientas expuestas:

| Herramienta | Propósito |
|------|---------|
| `render_score` | Renderizar un VocalScore a través de una configuración preestablecida → base64 WAV + telemetría |
| `phonemize_text` | Texto de la letra → ARPAbet PhonemeEvents (alineado con las notas si se proporciona `notes`) |
| `list_presets` | Enumerar los ID de configuración preestablecidos disponibles (el mismo formato que GET /api/presets) |
| `validate_score` | Analizar y validar VocalScore JSON sin renderizar |
| `inspect_preset` | Manifiesto de configuración preestablecida + armónicos/energía por timbre (igual que `vse-inspect --json`) |

Integrarlo en una configuración de Claude Desktop / Code:

```json
{
  "mcpServers": {
    "vocal-synth-engine": {
      "command": "npx",
      "args": ["-y", "@mcptoolshop/vocal-synth-engine", "vocal-synth-engine-mcp"]
    }
  }
}
```

## Configuraciones de voz

15 configuraciones preestablecidas incluidas con soporte para múltiples timbres:

| Configuración preestablecida | Voz | Timbres |
|--------|-------|---------|
| `default-voice` | Voz femenina estándar | Timbre predeterminado |
| `bright-lab` | Laboratorio/experimental | Formante brillante |
| `kokoro-af-*` | Aoede, Heart, Jessica, Sky | Múltiples por voz |
| `kokoro-am-*` | Eric, Fenrir, Liam, Onyx | Múltiples por voz |
| `kokoro-bf-*` | Alice, Emma, Isabella | Múltiples por voz |
| `kokoro-bm-*` | George, Lewis | Múltiples por voz |

Cada configuración preestablecida incluye activos binarios `.f32` (magnitudes armónicas, envolvente espectral, nivel de ruido) y un manifiesto JSON que describe el rango de tono, la resonancia y los valores predeterminados del vibrato.

## Scripts

```bash
npm run dev          # Dev server with hot reload
npm run build        # Build cockpit + server
npm start            # Production server
npm run inspect      # CLI preset inspector
```

## Pruebas

Las pruebas automatizadas se ejecutan a través de Vitest (25 suites, más de 295 pruebas que cubren matemáticas de procesamiento de señales, G2P fonetización, síntesis de consonantes/vocales/cola de ruido, pruebas de fuzzing de propiedades `fast-check`, pruebas de fuzzing de esquemas WebSocket Zod, las 5 herramientas MCP, rutas REST RBAC/OpenAPI/presupuesto/cola/apagado y sesiones `/ws` + `/ws/jam` multiusuario), además de pruebas de humo del navegador con Playwright:

```bash
npm test                # Run all Vitest unit, fuzz, MCP, REST, and WS integration suites
npm run test:coverage   # V8 coverage check (enforces >= 80% statement & >= 82% line thresholds)
npm run test:cockpit    # Playwright Chromium smoke tests for the Cockpit SPA
npm run bench           # Synthesis performance benchmarks (2x regression gate in CI)
bash scripts/verify.sh  # Single-command pre-release verification gate (test + bench + build + pack)
```

## Seguridad y alcance de los datos

| Aspecto | Detalle |
|--------|--------|
| **Data touched** | Síntesis de audio (en memoria), conexiones WebSocket (localhost), salida de archivos WAV, datos de partitura, configuraciones de voz |
| **Data NOT touched** | No hay telemetría, ni análisis, ni sincronización en la nube, ni se almacenan credenciales |
| **Permissions** | Red: servidor WebSocket en localhost. Disco: salida de archivos WAV a rutas especificadas por el usuario |
| **Network** | Solo servidor WebSocket de localhost; no hay conexiones salientes |
| **Telemetry** | Ninguno recopilado ni enviado |

Consulte [SECURITY.md](SECURITY.md) para informar sobre vulnerabilidades.

## Evaluación

| Categoría | Puntuación |
|----------|-------|
| A. Seguridad | 10 |
| B. Manejo de errores | 10 |
| C. Documentación para el operador | 10 |
| D. Buenas prácticas de desarrollo | 10 |
| E. Identidad (suave) | 10 |
| **Overall** | **50/50** |

> Auditoría completa: [SHIP_GATE.md](SHIP_GATE.md) · [SCORECARD.md](SCORECARD.md)

## Licencia

MIT. Consulte [LICENSE](LICENSE).
