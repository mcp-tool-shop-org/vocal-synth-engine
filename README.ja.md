<p align="center">
  <a href="README.md">English</a> | <a href="README.zh.md">中文</a> | <a href="README.es.md">Español</a> | <a href="README.fr.md">Français</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.it.md">Italiano</a> | <a href="README.pt-BR.md">Português (BR)</a>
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

[![M8ven スコア](https://m8ven.ai/badge/mcp/mcp-tool-shop-org/vocal-synth-engine)](https://m8ven.ai/mcp/mcp-tool-shop-org/vocal-synth-engine?s=readme)

<p align="center"><strong>決定論的なボーカル楽器エンジン — 加法合成、ボイスプリセット、リアルタイムのWebSocketストリーミング、複数ユーザーによるセッション、コックピットUI</strong></p>

TypeScriptで構築された、決定論的なボーカル楽器エンジン。加法合成、ボイスプリセット、リアルタイムのWebSocketストリーミングを使用して、スコアデータから歌声を生成します。キーボード/MIDI経由でライブ演奏したり、複数ユーザーによるセッションで共同作業したり、スコアをWAV形式でレンダリングしたりできます。

## 機能

- **加法的なボーカル合成** — 複素音分 + スペクトルエンベロープ + ノイズ残差
- **15種類のボイスプリセット** — Kokoro TTSボイスから抽出した凍結された分析アーティファクト + ラボプリセット。それぞれに複数の音色が含まれます。
- **ポリフォニックレンダリング** — 構成可能な最大ポリフォニー数。ボイスごとの状態管理とボイススティーリング機能を搭載。
- **ライブモード** — キーボードまたはMIDI経由で音符を演奏し、リアルタイムのWebSocketオーディオストリーミングを実現。
- **セッション** — ホスト権限、参加者の属性、録音機能を備えた、複数ユーザーによる共同セッション。
- **スコア入力** — `VocalScore`をトラックにロードして、自動再生をトランスポートに同期させます。
- **録音とエクスポート** — ライブパフォーマンスをEventTapeにキャプチャし、完全なプロベナンス情報とともにWAV形式でエクスポートします。
- **歌詞とフォネーム** — フォネームレーン視覚化機能を備えた、グラフェームからフォネームへのパイプライン。
- **コックピットUI** — ブラウザベースのSPA。ピアノロールエディター、ライブキーボード、XYパッド、レンダリングバンク、テレメトリー機能を搭載。
- **決定論的** — シードされた乱数生成器。同じ入力から再現可能な出力を生成します。

## アーキテクチャ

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

**主要ディレクトリ:**

| ディレクトリ | 目的 |
|-----------|---------|
| `src/engine/` | コアシンセ — ブロックレンダラー、ストリーミングエンジン、ADSR/ビブラートカーブ |
| `src/dsp/` | 信号処理 — FFT、ピッチ検出 |
| `src/preset/` | VoicePresetスキーマ、ローダー、リゾルバー |
| `src/server/` | Express + WebSocket APIサーバー、セッションマネージャー |
| `src/types/` | 共有タイプ — スコア、セッションプロトコル、プリセット |
| `src/cli/` | ユーザー向けのCLIツール（analyze、build-preset、compare、inspect、play-score、resynth、gen-vowel-wav、phonemize、score-from-midi） |
| `tests/` | Vitestユニット、プロパティファズ、MCP、REST、およびWebSocket統合スイート |
| `apps/cockpit/` | ブラウザコックピットUI（Vite + バニラTS） |
| `presets/` | バイナリ音色データを含む、15個のバンドルされたボイスプリセット |

## インストール

npmからインストール（Sigstoreプロベナンスアテステーション付きで公開）：

```bash
npm install @mcptoolshop/vocal-synth-engine
```

または、ゼログローバルインストールで、stdio MCPサーバーを直接実行します。

```bash
npx -y -p @mcptoolshop/vocal-synth-engine vocal-synth-engine-mcp
```

公開されているサブパスのエクスポートには、`@mcptoolshop/vocal-synth-engine`（ルート）、`/engine/live`、`/engine/streaming`、`/engine/renderer`、`/engine/curves`、`/engine/consonantProfiles`、`/preset/loader`、`/preset/schema`、`/phonemize`、`/types/score`、`/types/scoreSchema`、および`/server`が含まれます。

ローカルソースから作業するには、次のようにします。

```bash
git clone https://github.com/mcp-tool-shop-org/vocal-synth-engine.git
cd vocal-synth-engine
npm ci
npm run build
```

## クイックスタート

```bash
npm ci
npm run dev
```

開発サーバーは`http://localhost:4321`で起動します。コックピットUIは同じポートから提供されます。

## コックピットUI

コックピットは、3つのタブを備えたブラウザベースのSPAです。

### スコアエディター
- ドラッグして音符を作成、移動、サイズ変更できるピアノロール（C2-C6の範囲）
- 音符ごとのコントロール：ベロシティ、音色、ブレス音、ビブラート、ポルタメント
- 歌詞入力と自動フォネーム生成
- ピアノロールと同期されたフォネームレーンオーバーレイ
- 構成可能なプリセット、ポリフォニー、シード、BPMでWAV形式にレンダリング

### ライブモード
- 24キーのクロマチックキーボード（マウス+キーバインディング）
- チャンネルフィルタリングを備えたMIDIデバイス入力
- リアルタイムの音色モーフィング（X）とブレス音（Y）のためのXYパッド
- ホールドペダル、ベロシティ/ブレス音スライダー、ビブラートコントロール
- 拍子とグリッド（1/4、1/8、1/16）を備えたメトロノーム
- レイテンシーキャリブレーション（低/バランス/安全プリセット）
- パフォーマンスを録音し、レンダリングバンクに保存
- ライブテレメトリー：ボイス数、ピークdBFS、RTF、クリックリスク、WSジッター

### レンダリングバンク
- 保存されたレンダリングを参照、再生、ピン留め、名前変更、削除
- レンダリングのスコアをエディターにロード
- レンダリング間のテレメトリーを並べて比較
- プロベナンス追跡：コミットSHA、スコアハッシュ、WAVハッシュ

## セッション

WebSocket（`/ws/jam`）を使用した、複数ユーザーによる共同セッション：

- **ホスト権限** — セッションの作成者は、トランスポート、トラック、録音、および量子化を制御します。
- **ゲスト参加** — ゲストは任意のトラックで音符を演奏できますが、セッションの状態を変更することはできません。
- **トラックの所有権** — トラックは作成者に属します。所有者またはホストのみが変更または削除できます。
- **参加者の属性** — EventTape内のすべての音符イベントは、誰が演奏したかを記録します。
- **スコア入力モード** — `VocalScore`をトラックにロードして、自動再生をトランスポートに同期させます。
- **録音** — すべての参加者の音符をEventTapeにキャプチャし、WAV形式でエクスポートします。
- **メトロノーム** — 構成可能なBPMと拍子を備えた、共有メトロノーム。

### セッションプロトコル

クライアントは`/ws/jam`に接続し、JSONメッセージを交換します。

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

| エンドポイント | メソッド | 認証 | 説明 |
|----------|--------|------|-------------|
| `/api/health` | GET | No | サーバーのヘルス状態、バージョン、稼働時間 |
| `/api/presets` | GET | No | 音色とメタデータを含む、ボイスプリセットを一覧表示 |
| `/api/phonemize` | POST | はい | 歌詞テキストをフォネームイベントに変換 |
| `/api/render` | POST | はい | スコアをWAV形式でレンダリング |
| `/api/renders` | GET | はい | 保存されたレンダリングをすべて一覧表示 |
| `/api/renders/:id/audio.wav` | GET | はい | レンダリングWAVをダウンロード |
| `/api/renders/:id/score` | GET | はい | 元のスコアJSON |
| `/api/renders/:id/meta` | GET | はい | レンダリングメタデータ |
| `/api/renders/:id/telemetry` | GET | はい | レンダリングテレメトリー（ピーク、RTF、クリック） |
| `/api/renders/:id/provenance` | GET | はい | プロベナンス（コミット、ハッシュ、構成） |

認証はオプションであり、環境変数に`AUTH_KEYS_FILE`、`AUTH_KEYS`、または`AUTH_TOKEN`が設定されている場合に有効になります。HTTP RESTルートは、`Authorization: Bearer <token>`ヘッダーのみを受け入れます（ログの漏洩を防ぐため、HTTPルートでは`?token=`クエリパラメータは拒否されます）。WebSocketのアップグレード（`/ws`と`/ws/jam`）は、`Authorization: Bearer <token>`または`Sec-WebSocket-Protocol: vse.v1, vse.bearer.<base64url>`を受け入れます（`DISABLE_WS_QUERY_TOKEN=true`でない場合は、従来の`?token=`にフォールバックします）。

### WebSocket

| パス | 目的 |
|------|---------|
| `/ws` | ライブモード — オーディオストリーミングによる、単一ユーザーの音符再生 |
| `/ws/jam` | セッション — 録音機能を備えた、複数ユーザーによる共同作業 |

## MCPサーバー

vocal-synth-engine は、MCP（モデルコンテキストプロトコル）サーバーを同梱しており、これにより Claude エージェントやその他の MCP クライアントは、エンジンを直接呼び出すことができます。HTTP のインフラストラクチャは不要です。起動は、`vocal-synth-engine-mcp` bin エントリ（stdio トランスポート）を通じて行います。

公開されているツール：

| ツール | 目的 |
|------|---------|
| `render_score` | プリセットを使用して VocalScore をレンダリング → base64 WAV + テレメトリ |
| `phonemize_text` | 歌詞テキスト → ARPAbet PhonemeEvents（`notes` が提供されている場合は、音符に合わせて調整） |
| `list_presets` | 利用可能なプリセット ID を列挙（GET /api/presets と同じ形式） |
| `validate_score` | VocalScore JSON を解析および検証（レンダリングは行わない） |
| `inspect_preset` | プリセットマニフェスト + タイムバーごとのハーモニック/エネルギー（`vse-inspect --json` と同じ） |

Claude Desktop / Code の設定に組み込む：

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

## ボイスプリセット

複数のタイムバーをサポートする 15 個のバンドルプリセット：

| プリセット | ボイス | タイムバー |
|--------|-------|---------|
| `default-voice` | ベースライン（女性） | デフォルトのタイムバー |
| `bright-lab` | ラボ/実験用 | 明るいフォルマント |
| `kokoro-af-*` | Aoede、Heart、Jessica、Sky | ボイスごとに複数 |
| `kokoro-am-*` | Eric、Fenrir、Liam、Onyx | ボイスごとに複数 |
| `kokoro-bf-*` | Alice、Emma、Isabella | ボイスごとに複数 |
| `kokoro-bm-*` | George、Lewis | ボイスごとに複数 |

各プリセットには、バイナリ `.f32` アセット（ハーモニックの大きさ、スペクトルエンベロープ、ノイズフロア）と、ピッチ範囲、共振、ビブラートのデフォルトを記述した JSON マニフェストが含まれています。

## スクリプト

```bash
npm run dev          # Dev server with hot reload
npm run build        # Build cockpit + server
npm start            # Production server
npm run inspect      # CLI preset inspector
```

## テスト

Vitest を使用した自動検証（25 のスイート、295 以上のテスト。DSP 数学、G2P 音素化、子音/母音/ノイズテイルの合成、`fast-check` プロパティのファジング、WebSocket Zod スキーマのファジング、すべての 5 つの MCP ツール、REST RBAC/OpenAPI/予算/キュー/シャットダウンのルート、およびマルチユーザー `/ws` + `/ws/jam` セッションを網羅）と、Playwright ブラウザを使用した簡単なテスト：

```bash
npm test                # Run all Vitest unit, fuzz, MCP, REST, and WS integration suites
npm run test:coverage   # V8 coverage check (enforces >= 80% statement & >= 82% line thresholds)
npm run test:cockpit    # Playwright Chromium smoke tests for the Cockpit SPA
npm run bench           # Synthesis performance benchmarks (2x regression gate in CI)
bash scripts/verify.sh  # Single-command pre-release verification gate (test + bench + build + pack)
```

## セキュリティとデータ範囲

| 側面 | 詳細 |
|--------|--------|
| **Data touched** | オーディオ合成（メモリ内）、WebSocket 接続（localhost）、WAV ファイル出力、スコアデータ、ボイスプリセット |
| **Data NOT touched** | テレメトリ、分析、クラウド同期、保存された認証情報はなし |
| **Permissions** | ネットワーク：localhost 上の WebSocket サーバー。ディスク：WAV ファイルをユーザーが指定したパスに出力 |
| **Network** | localhost 上の WebSocket サーバーのみ。外部への接続はなし |
| **Telemetry** | 収集または送信されるデータはなし |

脆弱性に関する報告については、[SECURITY.md](SECURITY.md) を参照してください。

## スコアカード

| カテゴリ | スコア |
|----------|-------|
| A. セキュリティ | 10 |
| B. エラー処理 | 10 |
| C. 運用ドキュメント | 10 |
| D. リリース時の品質 | 10 |
| E. 識別（ソフト） | 10 |
| **Overall** | **50/50** |

> 完全な監査：[SHIP_GATE.md](SHIP_GATE.md) · [SCORECARD.md](SCORECARD.md)

## ライセンス

MIT。 [LICENSE](LICENSE) を参照してください。
