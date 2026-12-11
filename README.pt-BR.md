<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.zh.md">中文</a> | <a href="README.es.md">Español</a> | <a href="README.fr.md">Français</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.it.md">Italiano</a> | <a href="README.md">English</a>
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

[![Pontuação M8ven](https://m8ven.ai/badge/mcp/mcp-tool-shop-org/vocal-synth-engine)](https://m8ven.ai/mcp/mcp-tool-shop-org/vocal-synth-engine?s=readme)

<p align="center"><strong>Motor de instrumento vocal determinístico — síntese aditiva, predefinições de voz, streaming WebSocket em tempo real, sessões de jam multiusuário, interface de utilizador tipo cockpit</strong></p>

Um motor de instrumento vocal determinístico construído em TypeScript. Renderiza vozes cantadas a partir de dados de partitura, utilizando síntese aditiva, predefinições de voz e streaming WebSocket em tempo real. Toque ao vivo através de teclado/MIDI, colabore em sessões de jam multiusuário ou renderize partituras para WAV.

## O que faz

- **Síntese vocal aditiva** — harmónicos + envelope espectral + resíduo de ruído
- **15 predefinições de voz** — artefatos de análise congelados das vozes Kokoro TTS + predefinições de laboratório, cada uma com vários timbres
- **Renderização polifónica** — polifonia máxima configurável com gestão de estado por voz e "roubo" de voz
- **Modo ao vivo** — toque notas através de teclado ou MIDI com streaming de áudio WebSocket em tempo real
- **Sessões de jam** — sessões colaborativas multiusuário com autoridade do anfitrião, atribuição de participantes e gravação
- **Entrada de partitura** — carregue um `VocalScore` numa faixa para reprodução automática sincronizada com o transporte
- **Gravação e exportação** — capture performances ao vivo para um EventTape, exporte para WAV com proveniência completa
- **Letras e fonemas** — pipeline de grafema para fonema com visualização da faixa de fonemas
- **Interface de utilizador tipo cockpit** — SPA baseada em navegador com editor de piano roll, teclado ao vivo, pad XY, banco de renderização e telemetria
- **Determinístico** — RNG com semente, saída reproduzível a partir das mesmas entradas

## Arquitetura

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

**Diretórios principais:**

| Diretório | Finalidade |
|-----------|---------|
| `src/engine/` | Motor de síntese principal — renderizador de blocos, motor de streaming, curvas ADSR/vibrato |
| `src/dsp/` | Processamento de sinal — FFT, deteção de tom |
| `src/preset/` | Esquema, carregador e resolvedor VoicePreset |
| `src/server/` | Servidor API Express + WebSocket, gestor de sessões de jam |
| `src/types/` | Tipos partilhados — partituras, protocolo de jam, predefinições |
| `src/cli/` | Ferramentas CLI voltadas para o utilizador (analisar, criar-predefinição, comparar, inspecionar, tocar-partitura, resintetizar, gerar-onda-vocal, fonetizar, partitura-a-partir-de-midi) |
| `tests/` | Suítes de integração Vitest unit, property-fuzz, MCP, REST e WebSocket |
| `apps/cockpit/` | Interface de utilizador do cockpit do navegador (Vite + TS vanilla) |
| `presets/` | 15 predefinições de voz agrupadas com dados de timbre binários |

## Instalação

Instale a partir do npm (publicado com atestações de proveniência Sigstore):

```bash
npm install @mcptoolshop/vocal-synth-engine
```

Ou execute o servidor MCP stdio diretamente com instalação global zero:

```bash
npx -y -p @mcptoolshop/vocal-synth-engine vocal-synth-engine-mcp
```

As exportações de subcaminho público incluem `@mcptoolshop/vocal-synth-engine` (raiz), `/engine/live`, `/engine/streaming`, `/engine/renderer`, `/engine/curves`, `/engine/consonantProfiles`, `/preset/loader`, `/preset/schema`, `/phonemize`, `/types/score`, `/types/scoreSchema` e `/server`.

Para trabalhar a partir de uma cópia local do código fonte:

```bash
git clone https://github.com/mcp-tool-shop-org/vocal-synth-engine.git
cd vocal-synth-engine
npm ci
npm run build
```

## Primeiros passos

```bash
npm ci
npm run dev
```

O servidor de desenvolvimento inicia-se em `http://localhost:4321`. A interface de utilizador do cockpit é servida a partir da mesma porta.

## Interface de utilizador do cockpit

O cockpit é uma SPA baseada em navegador com três separadores:

### Editor de partitura
- Piano roll com arrastar para criar, mover e redimensionar notas (intervalo C2-C6)
- Controlos por nota: velocidade, timbre, aspereza, vibrato, portamento
- Entrada de letras com geração automática de fonemas
- Sobreposição da faixa de fonemas sincronizada com o piano roll
- Renderizar para WAV com predefinição, polifonia, semente e BPM configuráveis

### Modo ao vivo
- Teclado cromático de 24 teclas (rato + associações de teclas)
- Entrada de dispositivo MIDI com filtragem de canal
- Pad XY para alteração de timbre em tempo real (X) e aspereza (Y)
- Pedal de sustain, cursores de velocidade/aspereza, controlos de vibrato
- Metrónomo com grelha de quantização (1/4, 1/8, 1/16)
- Calibração de latência (predefinições baixa/equilibrada/segura)
- Grave performances e guarde no banco de renderização
- Telemetria ao vivo: vozes, pico dBFS, RTF, risco de cliques, jitter WS

### Banco de renderização
- Navegue, toque, fixe, renomeie e elimine renderizações guardadas
- Carregue a partitura de uma renderização de volta no editor
- Comparação de telemetria lado a lado entre renderizações
- Rastreamento de proveniência: SHA do commit, hash da partitura, hash do WAV

## Sessões de jam

Sessões colaborativas multiusuário através de WebSocket (`/ws/jam`):

- **Autoridade do anfitrião** — o criador da sessão controla o transporte, as faixas, a gravação e a quantização
- **Participação de convidados** — os convidados podem tocar notas em qualquer faixa, mas não podem modificar o estado da sessão
- **Propriedade da faixa** — as faixas pertencem aos seus criadores; apenas o proprietário ou o anfitrião podem modificar/eliminar
- **Atribuição de participantes** — cada evento de nota no EventTape regista quem o tocou
- **Modo de entrada de partitura** — carregue um `VocalScore` numa faixa para reprodução automática sincronizada com o transporte
- **Gravação** — capture todas as notas dos participantes num EventTape, exporte para WAV
- **Metrónomo** — metrónomo partilhado com BPM e compasso configuráveis

### Protocolo de jam

Os clientes conectam-se ao `/ws/jam` e trocam mensagens JSON:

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

| Ponto final | Método | Autenticação | Descrição |
|----------|--------|------|-------------|
| `/api/health` | GET | No | Estado, versão e tempo de atividade do servidor |
| `/api/presets` | GET | No | Listar predefinições de voz com timbres e metadados |
| `/api/phonemize` | POST | Sim | Converter texto de letras em eventos de fonemas |
| `/api/render` | POST | Sim | Renderizar uma partitura para WAV |
| `/api/renders` | GET | Sim | Listar todas as renderizações guardadas |
| `/api/renders/:id/audio.wav` | GET | Sim | Descarregar renderização WAV |
| `/api/renders/:id/score` | GET | Sim | JSON da partitura original |
| `/api/renders/:id/meta` | GET | Sim | Metadados de renderização |
| `/api/renders/:id/telemetry` | GET | Sim | Telemetria de renderização (pico, RTF, cliques) |
| `/api/renders/:id/provenance` | GET | Sim | Proveniência (commit, hashes, configuração) |

A autenticação é opcional — ativada quando `AUTH_KEYS_FILE`, `AUTH_KEYS` ou `AUTH_TOKEN` está definido no ambiente. As rotas REST HTTP aceitam apenas cabeçalhos `Authorization: Bearer <token>` (os parâmetros de consulta `?token=` são rejeitados nas rotas HTTP para evitar fugas de registo). As atualizações WebSocket (`/ws` e `/ws/jam`) aceitam `Authorization: Bearer <token>` ou `Sec-WebSocket-Protocol: vse.v1, vse.bearer.<base64url>` (com retrocompatibilidade `?token=`, a menos que `DISABLE_WS_QUERY_TOKEN=true`).

### WebSocket

| Caminho | Finalidade |
|------|---------|
| `/ws` | Modo ao vivo — reprodução de notas de um único utilizador com streaming de áudio |
| `/ws/jam` | Sessões de jam — colaboração multiusuário com gravação |

## Servidor MCP

O motor de síntese vocal inclui um servidor MCP (Protocolo de Contexto de Modelo), para que os agentes Claude e outros clientes MCP possam chamar o motor diretamente — não é necessário nenhum sistema HTTP. Inicialização através da entrada `vocal-synth-engine-mcp` do arquivo binário (transporte stdio).

Ferramentas disponibilizadas:

| Ferramenta | Finalidade |
|------|---------|
| `render_score` | Renderizar um VocalScore através de uma configuração predefinida → base64 WAV + telemetria |
| `phonemize_text` | Texto da letra → ARPAbet PhonemeEvents (alinhado às notas, se `notes` for fornecido) |
| `list_presets` | Enumerar os IDs de configuração predefinidos disponíveis (mesmo formato de GET /api/presets) |
| `validate_score` | Analisar e validar VocalScore JSON sem renderizar |
| `inspect_preset` | Manifesto da configuração predefinida + harmônicos/energia por timbre (igual a `vse-inspect --json`) |

Integrar em uma configuração Claude Desktop / Code:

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

## Configurações de voz

15 configurações predefinidas incluídas com suporte a múltiplos timbres:

| Configuração predefinida | Voz | Timbres |
|--------|-------|---------|
| `default-voice` | Voz feminina padrão | Timbre padrão |
| `bright-lab` | Laboratório/experimental | Formante brilhante |
| `kokoro-af-*` | Aoede, Heart, Jessica, Sky | Múltiplos por voz |
| `kokoro-am-*` | Eric, Fenrir, Liam, Onyx | Múltiplos por voz |
| `kokoro-bf-*` | Alice, Emma, Isabella | Múltiplos por voz |
| `kokoro-bm-*` | George, Lewis | Múltiplos por voz |

Cada configuração predefinida inclui ativos binários `.f32` (magnitudes harmônicas, envelope espectral, nível de ruído) e um manifesto JSON que descreve a faixa de frequência, a ressonância e as configurações padrão do vibrato.

## Scripts

```bash
npm run dev          # Dev server with hot reload
npm run build        # Build cockpit + server
npm start            # Production server
npm run inspect      # CLI preset inspector
```

## Testes

Execuções de verificação automatizadas através do Vitest (25 conjuntos, 295+ testes que abrangem matemática DSP, G2P fonetização, síntese de consoantes/vogais/cauda de ruído, teste de propriedades `fast-check`, teste de esquema Zod WebSocket, todas as 5 ferramentas MCP, rotas REST RBAC/OpenAPI/orçamento/fila/desligamento e sessões multiusuário `/ws` + `/ws/jam`) mais testes de fumaça do navegador Playwright:

```bash
npm test                # Run all Vitest unit, fuzz, MCP, REST, and WS integration suites
npm run test:coverage   # V8 coverage check (enforces >= 80% statement & >= 82% line thresholds)
npm run test:cockpit    # Playwright Chromium smoke tests for the Cockpit SPA
npm run bench           # Synthesis performance benchmarks (2x regression gate in CI)
bash scripts/verify.sh  # Single-command pre-release verification gate (test + bench + build + pack)
```

## Segurança e Escopo de Dados

| Aspecto | Detalhe |
|--------|--------|
| **Data touched** | Síntese de áudio (na memória), conexões WebSocket (localhost), saída de arquivo WAV, dados da partitura, configurações de voz |
| **Data NOT touched** | Sem telemetria, sem análise, sem sincronização na nuvem, sem credenciais armazenadas |
| **Permissions** | Rede: servidor WebSocket no localhost. Disco: saída de arquivo WAV para caminhos especificados pelo usuário |
| **Network** | Apenas servidor WebSocket no localhost — sem conexões de saída |
| **Telemetry** | Nenhum dado coletado ou enviado |

Consulte [SECURITY.md](SECURITY.md) para relatar vulnerabilidades.

## Avaliação

| Categoria | Pontuação |
|----------|-------|
| A. Segurança | 10 |
| B. Tratamento de Erros | 10 |
| C. Documentação para o Usuário | 10 |
| D. Qualidade do Código | 10 |
| E. Identidade (suave) | 10 |
| **Overall** | **50/50** |

> Auditoria completa: [SHIP_GATE.md](SHIP_GATE.md) · [SCORECARD.md](SCORECARD.md)

## Licença

MIT. Consulte [LICENSE](LICENSE).
