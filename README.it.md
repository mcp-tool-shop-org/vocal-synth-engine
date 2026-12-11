<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.zh.md">中文</a> | <a href="README.es.md">Español</a> | <a href="README.fr.md">Français</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.md">English</a> | <a href="README.pt-BR.md">Português (BR)</a>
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

[![Punteggio M8ven](https://m8ven.ai/badge/mcp/mcp-tool-shop-org/vocal-synth-engine)](https://m8ven.ai/mcp/mcp-tool-shop-org/vocal-synth-engine?s=readme)

<p align="center"><strong>Motore deterministico per strumenti vocali: sintesi additiva, preset vocali, streaming WebSocket in tempo reale, sessioni di jam multiutente, interfaccia utente a pannello di controllo</strong></p>

Un motore deterministico per strumenti vocali, sviluppato in TypeScript. Genera voci cantate a partire da dati di partitura utilizzando la sintesi additiva, i preset vocali e lo streaming WebSocket in tempo reale. Riproduci in diretta tramite tastiera/MIDI, collabora in sessioni di jam multiutente o genera partiture in formato WAV.

## Cosa fa

- **Sintesi vocale additiva:** armoniche parziali + inviluppo spettrale + residuo di rumore
- **15 preset vocali:** artefatti di analisi congelati dalle voci TTS di Kokoro + preset di laboratorio, ciascuno con più timbri
- **Rendering polifonico:** polifonia massima configurabile con gestione dello stato per ogni voce e "voice stealing"
- **Modalità live:** riproduci note tramite tastiera o MIDI con streaming audio WebSocket in tempo reale
- **Sessioni di jam:** sessioni collaborative multiutente con autorità dell'host, attribuzione dei partecipanti e registrazione
- **Input della partitura:** carica un file `VocalScore` in una traccia per la riproduzione automatica sincronizzata con il tempo
- **Registrazione ed esportazione:** registra le esecuzioni in diretta in un file EventTape, esporta in WAV con informazioni complete sull'origine
- **Testi e fonemi:** pipeline da grafema a fonema con visualizzazione della traccia dei fonemi
- **Interfaccia utente a pannello di controllo:** SPA basata su browser con editor di piano roll, tastiera live, pad XY, banca di rendering e telemetria
- **Deterministico:** RNG con seme, output riproducibile dagli stessi input

## Architettura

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

**Directory principali:**

| Directory | Scopo |
|-----------|---------|
| `src/engine/` | Sintetizzatore principale: motore di rendering a blocchi, motore di streaming, curve ADSR/vibrato |
| `src/dsp/` | Elaborazione del segnale: FFT, rilevamento del tono |
| `src/preset/` | Schema, caricatore e resolver VoicePreset |
| `src/server/` | Server API Express + WebSocket, gestore delle sessioni di jam |
| `src/types/` | Tipi condivisi: partiture, protocollo di jam, preset |
| `src/cli/` | Strumenti CLI rivolti all'utente (analyze, build-preset, compare, inspect, play-score, resynth, gen-vowel-wav, phonemize, score-from-midi) |
| `tests/` | Suite di test Vitest (unit, property-fuzz, MCP, REST e integrazione WebSocket) |
| `apps/cockpit/` | Interfaccia utente a pannello di controllo del browser (Vite + vanilla TS) |
| `presets/` | 15 preset vocali raggruppati con dati binari del timbro |

## Installazione

Installa da npm (pubblicato con attestazioni di provenienza Sigstore):

```bash
npm install @mcptoolshop/vocal-synth-engine
```

Oppure esegui direttamente il server MCP stdio senza installazione globale:

```bash
npx -y -p @mcptoolshop/vocal-synth-engine vocal-synth-engine-mcp
```

Le esportazioni di sottopercorsi pubblici includono `@mcptoolshop/vocal-synth-engine` (root), `/engine/live`, `/engine/streaming`, `/engine/renderer`, `/engine/curves`, `/engine/consonantProfiles`, `/preset/loader`, `/preset/schema`, `/phonemize`, `/types/score`, `/types/scoreSchema` e `/server`.

Per lavorare da un checkout del codice sorgente locale:

```bash
git clone https://github.com/mcp-tool-shop-org/vocal-synth-engine.git
cd vocal-synth-engine
npm ci
npm run build
```

## Avvio rapido

```bash
npm ci
npm run dev
```

Il server di sviluppo si avvia all'indirizzo `http://localhost:4321`. L'interfaccia utente a pannello di controllo viene servita dalla stessa porta.

## Interfaccia utente a pannello di controllo

Il pannello di controllo è una SPA basata su browser con tre schede:

### Editor di partiture
- Piano roll con possibilità di creare, spostare e ridimensionare le note tramite trascinamento (intervallo C2-C6)
- Controlli per ogni nota: velocità, timbro, "breathiness", vibrato, portamento
- Input del testo con generazione automatica dei fonemi
- Sovrapposizione della traccia dei fonemi sincronizzata con il piano roll
- Rendering in WAV con preset, polifonia, seme e BPM configurabili

### Modalità live
- Tastiera cromatica a 24 tasti (mouse + combinazioni di tasti)
- Input del dispositivo MIDI con filtro del canale
- Pad XY per la modifica del timbro in tempo reale (X) e del "breathiness" (Y)
- Pedale di sustain, cursori di velocità/breathiness, controlli del vibrato
- Metronomo con griglia di quantizzazione (1/4, 1/8, 1/16)
- Calibrazione della latenza (preset basso/bilanciato/sicuro)
- Registra le esecuzioni e salvale nella banca di rendering
- Telemetria in diretta: voci, picco dBFS, RTF, rischio di clic, jitter WS

### Banca di rendering
- Sfoglia, riproduci, fissa, rinomina ed elimina i rendering salvati
- Carica la partitura di un rendering nell'editor
- Confronto della telemetria affiancata tra i rendering
- Tracciamento della provenienza: SHA del commit, hash della partitura, hash del WAV

## Sessioni di jam

Sessioni collaborative multiutente tramite WebSocket (`/ws/jam`):

- **Autorità dell'host:** il creatore della sessione controlla il tempo, le tracce, la registrazione e la quantizzazione
- **Partecipazione degli ospiti:** gli ospiti possono riprodurre note su qualsiasi traccia, ma non possono modificare lo stato della sessione
- **Proprietà della traccia:** le tracce appartengono al loro creatore; solo il proprietario o l'host possono modificarle o eliminarle
- **Attribuzione dei partecipanti:** ogni evento di nota nel file EventTape registra chi lo ha suonato
- **Modalità di input della partitura:** carica un file `VocalScore` in una traccia per la riproduzione automatica sincronizzata con il tempo
- **Registrazione:** registra tutte le note dei partecipanti in un file EventTape, esporta in WAV
- **Metronomo:** metronomo condiviso con BPM e tempo configurabili

### Protocollo di jam

I client si connettono a `/ws/jam` e scambiano messaggi JSON:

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

| Endpoint | Metodo | Autenticazione | Descrizione |
|----------|--------|------|-------------|
| `/api/health` | GET | No | Stato, versione e tempo di attività del server |
| `/api/presets` | GET | No | Elenca i preset vocali con timbri e metadati |
| `/api/phonemize` | POST | Sì | Converte il testo dei testi in eventi di fonemi |
| `/api/render` | POST | Sì | Genera una partitura in formato WAV |
| `/api/renders` | GET | Sì | Elenca tutti i rendering salvati |
| `/api/renders/:id/audio.wav` | GET | Sì | Scarica il file WAV del rendering |
| `/api/renders/:id/score` | GET | Sì | Partitura JSON originale |
| `/api/renders/:id/meta` | GET | Sì | Metadati del rendering |
| `/api/renders/:id/telemetry` | GET | Sì | Telemetria del rendering (picco, RTF, clic) |
| `/api/renders/:id/provenance` | GET | Sì | Provenienza (commit, hash, configurazione) |

L'autenticazione è facoltativa: abilitata quando `AUTH_KEYS_FILE`, `AUTH_KEYS` o `AUTH_TOKEN` è impostato nell'ambiente. Le route REST HTTP accettano solo le intestazioni `Authorization: Bearer <token>` (i parametri di query `?token=` vengono rifiutati nelle route HTTP per evitare perdite di log). Gli aggiornamenti WebSocket (`/ws` e `/ws/jam`) accettano `Authorization: Bearer <token>` o `Sec-WebSocket-Protocol: vse.v1, vse.bearer.<base64url>` (con fallback `?token=` legacy a meno che non sia impostato `DISABLE_WS_QUERY_TOKEN=true`).

### WebSocket

| Percorso | Scopo |
|------|---------|
| `/ws` | Modalità live: riproduzione di note per singolo utente con streaming audio |
| `/ws/jam` | Sessioni di jam: collaborazione multiutente con registrazione |

## Server MCP

vocal-synth-engine include un server MCP (Model Context Protocol) in modo che gli agenti Claude e altri client MCP possano chiamare direttamente il motore, senza la necessità di infrastrutture HTTP. Avvio tramite l'eseguibile `vocal-synth-engine-mcp` (trasporto stdio).

Strumenti disponibili:

| Strumento | Scopo |
|------|---------|
| `render_score` | Genera un VocalScore tramite un preset → base64 WAV + dati di telemetria |
| `phonemize_text` | Testo dei brani → ARPAbet PhonemeEvents (allineato alle note se viene fornito `notes`) |
| `list_presets` | Elenca gli ID dei preset disponibili (stesso formato di GET /api/presets) |
| `validate_score` | Analizza e convalida VocalScore JSON senza generare l'output |
| `inspect_preset` | Manifest del preset + armoniche/energia per ogni timbro (come `vse-inspect --json`) |

Integra nell'ambiente Claude Desktop / Code:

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

## Preset vocali

15 preset inclusi con supporto multi-timbrico:

| Preset | Voce | Timbri |
|--------|-------|---------|
| `default-voice` | Voce femminile di base | Timbro predefinito |
| `bright-lab` | Laboratorio/sperimentale | Formante brillante |
| `kokoro-af-*` | Aoede, Heart, Jessica, Sky | Più timbri per voce |
| `kokoro-am-*` | Eric, Fenrir, Liam, Onyx | Più timbri per voce |
| `kokoro-bf-*` | Alice, Emma, Isabella | Più timbri per voce |
| `kokoro-bm-*` | George, Lewis | Più timbri per voce |

Ogni preset include risorse binarie `.f32` (magnitudini armoniche, inviluppo spettrale, livello di rumore) e un manifest JSON che descrive l'intervallo di intonazione, la risonanza e i valori predefiniti del vibrato.

## Script

```bash
npm run dev          # Dev server with hot reload
npm run build        # Build cockpit + server
npm start            # Production server
npm run inspect      # CLI preset inspector
```

## Test

Verifiche automatizzate eseguite tramite Vitest (25 suite, oltre 295 test che coprono la matematica DSP, la G2P fonemizzazione, la sintesi di consonanti/vocali/rumore di coda, il fuzzing delle proprietà `fast-check`, il fuzzing dello schema Zod WebSocket, tutti e 5 gli strumenti MCP, le route REST RBAC/OpenAPI/budget/coda/arresto e le sessioni multiutente `/ws` + `/ws/jam`) più test di base del browser tramite Playwright:

```bash
npm test                # Run all Vitest unit, fuzz, MCP, REST, and WS integration suites
npm run test:coverage   # V8 coverage check (enforces >= 80% statement & >= 82% line thresholds)
npm run test:cockpit    # Playwright Chromium smoke tests for the Cockpit SPA
npm run bench           # Synthesis performance benchmarks (2x regression gate in CI)
bash scripts/verify.sh  # Single-command pre-release verification gate (test + bench + build + pack)
```

## Sicurezza e ambito dei dati

| Aspetto | Dettaglio |
|--------|--------|
| **Data touched** | Sintesi audio (in memoria), connessioni WebSocket (localhost), output di file WAV, dati musicali, preset vocali |
| **Data NOT touched** | Nessuna telemetria, nessuna analisi, nessuna sincronizzazione cloud, nessuna credenziale memorizzata |
| **Permissions** | Rete: server WebSocket su localhost. Disco: output di file WAV in percorsi specificati dall'utente |
| **Network** | Solo server WebSocket su localhost, nessuna connessione in uscita |
| **Telemetry** | Nessun dato raccolto o inviato |

Per la segnalazione di vulnerabilità, vedere [SECURITY.md](SECURITY.md).

## Valutazione

| Categoria | Punteggio |
|----------|-------|
| A. Sicurezza | 10 |
| B. Gestione degli errori | 10 |
| C. Documentazione per l'utente | 10 |
| D. Qualità del codice | 10 |
| E. Identità (soft) | 10 |
| **Overall** | **50/50** |

> Audit completo: [SHIP_GATE.md](SHIP_GATE.md) · [SCORECARD.md](SCORECARD.md)

## Licenza

MIT. Vedere [LICENSE](LICENSE).
