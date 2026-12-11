<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.zh.md">中文</a> | <a href="README.es.md">Español</a> | <a href="README.md">English</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.it.md">Italiano</a> | <a href="README.pt-BR.md">Português (BR)</a>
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

[![Score M8ven](https://m8ven.ai/badge/mcp/mcp-tool-shop-org/vocal-synth-engine)](https://m8ven.ai/mcp/mcp-tool-shop-org/vocal-synth-engine?s=readme)

<p align="center"><strong>Moteur déterministe d’instrument vocal : synthèse additive, préréglages vocaux, diffusion WebSocket en temps réel, sessions de jam multi-utilisateurs, interface utilisateur de cockpit</strong></p>

Un moteur déterministe d’instrument vocal, conçu en TypeScript. Il génère des voix chantées à partir de données de partition en utilisant la synthèse additive, des préréglages vocaux et la diffusion WebSocket en temps réel. Jouez en direct via un clavier/MIDI, collaborez lors de sessions de jam multi-utilisateurs ou générez des partitions au format WAV.

## Ce qu’il fait

- **Synthèse vocale additive** : harmoniques partielles + enveloppe spectrale + résidus de bruit
- **15 préréglages vocaux** : artefacts d’analyse figés provenant des voix Kokoro TTS + préréglages de laboratoire, chacun avec plusieurs timbres
- **Rendu polyphonique** : polyphonie maximale configurable avec gestion de l’état par voix et vol de voix
- **Mode en direct** : jouez des notes via un clavier ou MIDI avec diffusion audio WebSocket en temps réel
- **Sessions de jam** : sessions collaboratives multi-utilisateurs avec autorité de l’hôte, attribution des participants et enregistrement
- **Entrée de partition** : chargez un fichier `VocalScore` dans une piste pour une lecture automatique synchronisée avec le transport
- **Enregistrement et exportation** : enregistrez les performances en direct dans un fichier EventTape, exportez au format WAV avec une traçabilité complète
- **Paroles et phonèmes** : chaîne de traitement du graphème au phonème avec visualisation de la piste des phonèmes
- **Interface utilisateur de cockpit** : SPA basée sur un navigateur avec éditeur de piano-rouleau, clavier en direct, pavé XY, banque de rendu et télémétrie
- **Déterministe** : générateur de nombres aléatoires initialisé, sortie reproductible à partir des mêmes entrées

## Architecture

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

**Répertoires clés :**

| Répertoire | Objectif |
|-----------|---------|
| `src/engine/` | Synthèse principale : moteur de rendu par blocs, moteur de diffusion, courbes ADSR/vibrato |
| `src/dsp/` | Traitement du signal : FFT, détection de hauteur |
| `src/preset/` | Schéma, chargeur et résolveur VoicePreset |
| `src/server/` | Serveur API Express + WebSocket, gestionnaire de session de jam |
| `src/types/` | Types partagés : partitions, protocole de jam, préréglages |
| `src/cli/` | Outils CLI orientés utilisateur (analyse, build-preset, compare, inspect, play-score, resynth, gen-vowel-wav, phonemize, score-from-midi) |
| `tests/` | Suites d’intégration Vitest, fuzzing de propriétés, MCP, REST et WebSocket |
| `apps/cockpit/` | Interface utilisateur de cockpit du navigateur (Vite + TS natif) |
| `presets/` | 15 préréglages vocaux regroupés avec des données de timbre binaires |

## Installation

Installez à partir de npm (publié avec des attestations de traçabilité Sigstore) :

```bash
npm install @mcptoolshop/vocal-synth-engine
```

Ou exécutez directement le serveur MCP stdio sans installation globale :

```bash
npx -y -p @mcptoolshop/vocal-synth-engine vocal-synth-engine-mcp
```

Les sous-chemins publics incluent `@mcptoolshop/vocal-synth-engine` (racine), `/engine/live`, `/engine/streaming`, `/engine/renderer`, `/engine/curves`, `/engine/consonantProfiles`, `/preset/loader`, `/preset/schema`, `/phonemize`, `/types/score`, `/types/scoreSchema` et `/server`.

Pour travailler à partir d’une source locale :

```bash
git clone https://github.com/mcp-tool-shop-org/vocal-synth-engine.git
cd vocal-synth-engine
npm ci
npm run build
```

## Démarrage rapide

```bash
npm ci
npm run dev
```

Le serveur de développement démarre à l’adresse `http://localhost:4321`. L’interface utilisateur du cockpit est accessible à partir du même port.

## Interface utilisateur du cockpit

Le cockpit est une SPA basée sur un navigateur avec trois onglets :

### Éditeur de partition
- Piano-rouleau avec glisser-déposer pour créer, déplacer et redimensionner les notes (plage C2-C6)
- Contrôles par note : vélocité, timbre, souffle, vibrato, portamento
- Entrée de paroles avec génération automatique de phonèmes
- Superposition de la piste des phonèmes synchronisée avec le piano-rouleau
- Rendu au format WAV avec préréglage, polyphonie, graine et BPM configurables

### Mode en direct
- Clavier chromatique à 24 touches (souris + liaisons de touches)
- Entrée de périphérique MIDI avec filtrage de canal
- Pavé XY pour le morphisme de timbre en temps réel (X) et le souffle (Y)
- Pédale de sustain, curseurs de vélocité/souffle, commandes de vibrato
- Métronome avec grille de quantification (1/4, 1/8, 1/16)
- Calibrage de la latence (préréglages faible/équilibré/sécurisé)
- Enregistrez les performances et enregistrez-les dans la banque de rendu
- Télémétrie en direct : voix, pic dBFS, RTF, risque de clics, gigue WS

### Banque de rendu
- Parcourez, lisez, épinglez, renommez et supprimez les rendus enregistrés
- Chargez la partition d’un rendu dans l’éditeur
- Comparaison de la télémétrie côte à côte entre les rendus
- Suivi de la traçabilité : SHA du commit, hachage de la partition, hachage WAV

## Sessions de jam

Sessions collaboratives multi-utilisateurs via WebSocket (`/ws/jam`) :

- **Autorité de l’hôte** : le créateur de la session contrôle le transport, les pistes, l’enregistrement et la quantification
- **Participation des invités** : les invités peuvent jouer des notes sur n’importe quelle piste, mais ne peuvent pas modifier l’état de la session
- **Propriété des pistes** : les pistes appartiennent à leur créateur ; seul le propriétaire ou l’hôte peut les modifier/supprimer
- **Attribution des participants** : chaque événement de note dans le fichier EventTape enregistre qui l’a joué
- **Mode d’entrée de partition** : chargez un fichier `VocalScore` dans une piste pour une lecture automatique synchronisée avec le transport
- **Enregistrement** : enregistrez toutes les notes des participants dans un fichier EventTape, exportez au format WAV
- **Métronome** : métronome partagé avec BPM et mesure configurables

### Protocole de jam

Les clients se connectent à `/ws/jam` et échangent des messages JSON :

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

| Point de terminaison | Méthode | Authentification | Description |
|----------|--------|------|-------------|
| `/api/health` | GET | No | État, version et temps d’activité du serveur |
| `/api/presets` | GET | No | Listez les préréglages vocaux avec les timbres et les métadonnées |
| `/api/phonemize` | POST | Oui | Convertissez le texte des paroles en événements de phonèmes |
| `/api/render` | POST | Oui | Générez une partition au format WAV |
| `/api/renders` | GET | Oui | Listez tous les rendus enregistrés |
| `/api/renders/:id/audio.wav` | GET | Oui | Téléchargez le fichier WAV du rendu |
| `/api/renders/:id/score` | GET | Oui | JSON de la partition d’origine |
| `/api/renders/:id/meta` | GET | Oui | Métadonnées du rendu |
| `/api/renders/:id/telemetry` | GET | Oui | Télémétrie du rendu (pic, RTF, clics) |
| `/api/renders/:id/provenance` | GET | Oui | Traçabilité (commit, hachages, configuration) |

L’authentification est facultative : elle est activée lorsque `AUTH_KEYS_FILE`, `AUTH_KEYS` ou `AUTH_TOKEN` est défini dans l’environnement. Les routes REST HTTP n’acceptent que les en-têtes `Authorization: Bearer <token>` (les paramètres de requête `?token=` sont rejetés sur les routes HTTP pour éviter les fuites de journaux). Les mises à niveau WebSocket (`/ws` et `/ws/jam`) acceptent `Authorization: Bearer <token>` ou `Sec-WebSocket-Protocol: vse.v1, vse.bearer.<base64url>` (avec une solution de repli `?token=` héritée, sauf si `DISABLE_WS_QUERY_TOKEN=true` est défini).

### WebSocket

| Chemin | Objectif |
|------|---------|
| `/ws` | Mode en direct : lecture de notes par un seul utilisateur avec diffusion audio |
| `/ws/jam` | Sessions de jam : collaboration multi-utilisateurs avec enregistrement |

## Serveur MCP

vocal-synth-engine inclut un serveur MCP (Model Context Protocol) afin que les agents Claude et les autres clients MCP puissent appeler directement le moteur — aucune infrastructure HTTP n’est nécessaire. Démarrage via l’entrée `vocal-synth-engine-mcp` du fichier binaire (transport stdio).

Outils exposés :

| Outil | Objectif |
|------|---------|
| `render_score` | Générer un VocalScore à l’aide d’un préréglage → base64 WAV + télémétrie |
| `phonemize_text` | Texte des paroles → ARPAbet PhonemeEvents (aligné sur les notes si `notes` est fourni) |
| `list_presets` | Énumérer les identifiants de préréglages disponibles (même format que GET /api/presets) |
| `validate_score` | Analyser et valider le VocalScore JSON sans générer de son |
| `inspect_preset` | Manifeste des préréglages + harmoniques/énergie par timbre (comme pour `vse-inspect --json`) |

Intégrer le tout dans une configuration Claude Desktop / Code :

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

## Préréglages vocaux

15 préréglages inclus avec prise en charge de plusieurs timbres :

| Préréglage | Voix | Timbres |
|--------|-------|---------|
| `default-voice` | Voix féminine de base | Timbre par défaut |
| `bright-lab` | Laboratoire/expérimental | Formant brillant |
| `kokoro-af-*` | Aoede, Heart, Jessica, Sky | Plusieurs par voix |
| `kokoro-am-*` | Eric, Fenrir, Liam, Onyx | Plusieurs par voix |
| `kokoro-bf-*` | Alice, Emma, Isabella | Plusieurs par voix |
| `kokoro-bm-*` | George, Lewis | Plusieurs par voix |

Chaque préréglage inclut des ressources binaires `.f32` (amplitudes harmoniques, enveloppe spectrale, niveau de bruit) et un manifeste JSON décrivant la plage de hauteur, la résonance et les valeurs par défaut du vibrato.

## Scripts

```bash
npm run dev          # Dev server with hot reload
npm run build        # Build cockpit + server
npm start            # Production server
npm run inspect      # CLI preset inspector
```

## Tests

Exécutions de vérification automatisées via Vitest (25 suites, 295+ tests couvrant les mathématiques du DSP, la G2P phonémisation, la synthèse des consonnes/voyelles/terminaisons, le fuzzing des propriétés `fast-check`, le fuzzing du schéma Zod WebSocket, les 5 outils MCP, les routes REST RBAC/OpenAPI/budget/file d’attente/arrêt et les sessions multi-utilisateurs `/ws` + `/ws/jam`) ainsi que des tests de base du navigateur Playwright :

```bash
npm test                # Run all Vitest unit, fuzz, MCP, REST, and WS integration suites
npm run test:coverage   # V8 coverage check (enforces >= 80% statement & >= 82% line thresholds)
npm run test:cockpit    # Playwright Chromium smoke tests for the Cockpit SPA
npm run bench           # Synthesis performance benchmarks (2x regression gate in CI)
bash scripts/verify.sh  # Single-command pre-release verification gate (test + bench + build + pack)
```

## Sécurité et portée des données

| Aspect | Détail |
|--------|--------|
| **Data touched** | Synthèse audio (en mémoire), connexions WebSocket (localhost), sortie de fichiers WAV, données de partition, préréglages vocaux |
| **Data NOT touched** | Aucune télémétrie, aucune analyse, aucune synchronisation avec le cloud, aucun identifiant stocké |
| **Permissions** | Réseau : serveur WebSocket sur localhost. Disque : sortie de fichiers WAV vers des chemins spécifiés par l’utilisateur |
| **Network** | Serveur WebSocket localhost uniquement — aucune connexion sortante |
| **Telemetry** | Aucune donnée collectée ou envoyée |

Consultez [SECURITY.md](SECURITY.md) pour signaler les vulnérabilités.

## Évaluation

| Catégorie | Score |
|----------|-------|
| A. Sécurité | 10 |
| B. Gestion des erreurs | 10 |
| C. Documentation pour les opérateurs | 10 |
| D. Qualité de la livraison | 10 |
| E. Identité (souple) | 10 |
| **Overall** | **50/50** |

> Audit complet : [SHIP_GATE.md](SHIP_GATE.md) · [SCORECARD.md](SCORECARD.md)

## Licence

MIT. Voir [LICENSE](LICENSE).
