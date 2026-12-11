<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.md">English</a> | <a href="README.es.md">Español</a> | <a href="README.fr.md">Français</a> | <a href="README.hi.md">हिन्दी</a> | <a href="README.it.md">Italiano</a> | <a href="README.pt-BR.md">Português (BR)</a>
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

[![M8ven Score](https://m8ven.ai/badge/mcp/mcp-tool-shop-org/vocal-synth-engine)](https://m8ven.ai/mcp/mcp-tool-shop-org/vocal-synth-engine?s=readme)

<p align="center"><strong>确定性的声音乐器引擎——加法合成、声音预设、实时 WebSocket 流传输、多用户合奏、驾驶舱用户界面</strong></p>

一个用 TypeScript 构建的确定性声音乐器引擎。使用加法合成、声音预设和实时 WebSocket 流传输，从乐谱数据中渲染人声。通过键盘/MIDI进行实时演奏，在多用户合奏中进行协作，或将乐谱渲染为 WAV 格式。

## 它的作用

- **加法人声合成**——谐波分音 + 频谱包络 + 噪声残差
- **15 个声音预设**——来自 Kokoro TTS 声音的冻结分析结果 + 实验室预设，每个预设都有多种音色
- **复音渲染**——可配置的最大复音数，具有每个声音的状态管理和声音替换功能
- **实时模式**——通过键盘或 MIDI 播放音符，并进行实时 WebSocket 音频流传输
- **合奏**——具有主持人权限、参与者归属和录制功能的多用户协作会话
- **乐谱输入**——将 `VocalScore` 加载到音轨中，以进行与节拍同步的自动播放
- **录制和导出**——将实时演奏录制到 EventTape 中，并导出为 WAV 格式，提供完整的来源信息
- **歌词和音素**——基于音素的语音合成流水线，并具有音素通道可视化功能
- **驾驶舱用户界面**——基于浏览器的 SPA，具有钢琴卷帘编辑器、实时键盘、XY 垫、渲染库和遥测数据
- **确定性**——使用种子随机数生成器，从相同的输入中生成可重现的输出

## 架构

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

**关键目录：**

| 目录 | 用途 |
|-----------|---------|
| `src/engine/` | 核心合成器——块渲染器、流传输引擎、ADSR/颤音曲线 |
| `src/dsp/` | 信号处理——FFT、音高检测 |
| `src/preset/` | VoicePreset 模式、加载器和解析器 |
| `src/server/` | Express + WebSocket API 服务器、合奏会话管理器 |
| `src/types/` | 共享类型——乐谱、合奏协议、预设 |
| `src/cli/` | 面向用户的 CLI 工具（analyze、build-preset、compare、inspect、play-score、resynth、gen-vowel-wav、phonemize、score-from-midi） |
| `tests/` | Vitest 单元测试、属性模糊测试、MCP、REST 和 WebSocket 集成测试 |
| `apps/cockpit/` | 浏览器驾驶舱用户界面（Vite + 原生 TS） |
| `presets/` | 15 个捆绑的声音预设，包含二进制音色数据 |

## 安装

从 npm 安装（已发布，并带有 Sigstore 来源证明）：

```bash
npm install @mcptoolshop/vocal-synth-engine
```

或者，直接运行 stdio MCP 服务器，无需全局安装：

```bash
npx -y -p @mcptoolshop/vocal-synth-engine vocal-synth-engine-mcp
```

公共子路径导出包括 `@mcptoolshop/vocal-synth-engine`（根目录）、`/engine/live`、`/engine/streaming`、`/engine/renderer`、`/engine/curves`、`/engine/consonantProfiles`、`/preset/loader`、`/preset/schema`、`/phonemize`、`/types/score`、`/types/scoreSchema` 和 `/server`。

要从本地源代码检出进行操作：

```bash
git clone https://github.com/mcp-tool-shop-org/vocal-synth-engine.git
cd vocal-synth-engine
npm ci
npm run build
```

## 快速入门

```bash
npm ci
npm run dev
```

开发服务器从 `http://localhost:4321` 启动。驾驶舱用户界面从同一端口提供。

## 驾驶舱用户界面

驾驶舱是一个基于浏览器的 SPA，具有三个选项卡：

### 乐谱编辑器
- 钢琴卷帘，支持拖动以创建、移动和调整音符大小（C2-C6 范围）
- 每个音符的控制：力度、音色、气声、颤音、滑音
- 歌词输入，并自动生成音素
- 音素通道叠加，与钢琴卷帘同步
- 渲染为 WAV 格式，可配置预设、复音数、种子和 BPM

### 实时模式
- 24 键的半音阶键盘（鼠标 + 键绑定）
- MIDI 设备输入，具有通道过滤功能
- XY 垫，用于实时音色变形（X 轴）和气声控制（Y 轴）
- 踏板、力度/气声滑块、颤音控制
- 节拍器，具有量化网格（1/4、1/8、1/16）
- 延迟校准（低/平衡/安全预设）
- 录制演奏并保存到渲染库
- 实时遥测：声音数量、峰值 dBFS、RTF、点击风险、WS 抖动

### 渲染库
- 浏览、播放、固定、重命名和删除已保存的渲染
- 将渲染的乐谱加载回编辑器
- 渲染之间的并排遥测数据比较
- 来源跟踪：提交 SHA、乐谱哈希值、WAV 哈希值

## 合奏会话

通过 WebSocket（`/ws/jam`）进行的多用户协作会话：

- **主持人权限**——会话创建者控制传输、音轨、录制和量化
- **来宾参与**——来宾可以在任何音轨上播放音符，但不能修改会话状态
- **音轨所有权**——音轨属于其创建者；只有所有者或主持人可以修改/删除
- **参与者归属**—— EventTape 中的每个音符事件都会记录谁演奏了它
- **乐谱输入模式**——将 `VocalScore` 加载到音轨中，以进行与节拍同步的自动播放
- **录制**——将所有参与者的音符录制到 EventTape 中，并导出为 WAV 格式
- **节拍器**——共享节拍器，可配置 BPM 和节拍

### 合奏协议

客户端连接到 `/ws/jam` 并交换 JSON 消息：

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

| 端点 | 方法 | 身份验证 | 描述 |
|----------|--------|------|-------------|
| `/api/health` | GET | No | 服务器状态、版本、运行时间 |
| `/api/presets` | GET | No | 列出带有音色和元数据的声音预设 |
| `/api/phonemize` | POST | 是 | 将歌词文本转换为音素事件 |
| `/api/render` | POST | 是 | 将乐谱渲染为 WAV 格式 |
| `/api/renders` | GET | 是 | 列出所有已保存的渲染 |
| `/api/renders/:id/audio.wav` | GET | 是 | 下载渲染的 WAV 文件 |
| `/api/renders/:id/score` | GET | 是 | 原始乐谱 JSON |
| `/api/renders/:id/meta` | GET | 是 | 渲染元数据 |
| `/api/renders/:id/telemetry` | GET | 是 | 渲染遥测数据（峰值、RTF、点击） |
| `/api/renders/:id/provenance` | GET | 是 | 来源（提交、哈希值、配置） |

身份验证是可选的——当在环境中设置 `AUTH_KEYS_FILE`、`AUTH_KEYS` 或 `AUTH_TOKEN` 时启用。HTTP REST 路由仅接受 `Authorization: Bearer <token>` 标头（HTTP 路由会拒绝 `?token=` 查询参数，以防止日志泄露）。 WebSocket 升级（`/ws` 和 `/ws/jam`）接受 `Authorization: Bearer <token>` 或 `Sec-WebSocket-Protocol: vse.v1, vse.bearer.<base64url>`（除非设置了 `DISABLE_WS_QUERY_TOKEN=true`，否则回退到旧的 `?token=`）。

### WebSocket

| 路径 | 用途 |
|------|---------|
| `/ws` | 实时模式——单用户音符播放，并进行音频流传输 |
| `/ws/jam` | 合奏会话——具有录制功能的多用户协作 |

## MCP 服务器

vocal-synth-engine 软件包包含一个 MCP（模型上下文协议）服务器，以便 Claude 代理和其他 MCP 客户端可以直接调用该引擎，无需 HTTP 框架。通过 `vocal-synth-engine-mcp` bin 入口进行启动（使用 stdio 传输）。

提供的工具：

| 工具 | 用途 |
|------|---------|
| `render_score` | 渲染一个 VocalScore，通过预设 → base64 WAV + 遥测数据 |
| `phonemize_text` | 歌词文本 → ARPAbet PhonemeEvents（如果提供了 `notes`，则进行音符对齐） |
| `list_presets` | 列出可用的预设 ID（格式与 GET /api/presets 相同） |
| `validate_score` | 解析 + 验证 VocalScore JSON，无需进行渲染 |
| `inspect_preset` | 预设清单 + 每个音色的谐波/能量（与 `vse-inspect --json` 相同） |

将其集成到 Claude Desktop / Code 配置中：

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

## 语音预设

15 个捆绑的预设，支持多音色：

| 预设 | 语音 | 音色 |
|--------|-------|---------|
| `default-voice` | 基准女性 | 默认音色 |
| `bright-lab` | 实验室/实验 | 明亮音色 |
| `kokoro-af-*` | Aoede、Heart、Jessica、Sky | 每个语音多个 |
| `kokoro-am-*` | Eric、Fenrir、Liam、Onyx | 每个语音多个 |
| `kokoro-bf-*` | Alice、Emma、Isabella | 每个语音多个 |
| `kokoro-bm-*` | George、Lewis | 每个语音多个 |

每个预设都包含二进制 `.f32` 资源（谐波幅度、频谱包络、噪声基准），以及一个 JSON 清单，描述了音高范围、共振和颤音的默认值。

## 脚本

```bash
npm run dev          # Dev server with hot reload
npm run build        # Build cockpit + server
npm start            # Production server
npm run inspect      # CLI preset inspector
```

## 测试

通过 Vitest 进行的自动化验证（25 个测试套件，295 多个测试，涵盖 DSP 数学、G2P 音素化、辅音/元音/噪声尾部合成、`fast-check` 属性模糊测试、WebSocket Zod 模式模糊测试、所有 5 个 MCP 工具、REST RBAC/OpenAPI/预算/队列/关闭路由，以及多用户 `/ws` + `/ws/jam` 会话），以及 Playwright 浏览器烟雾测试：

```bash
npm test                # Run all Vitest unit, fuzz, MCP, REST, and WS integration suites
npm run test:coverage   # V8 coverage check (enforces >= 80% statement & >= 82% line thresholds)
npm run test:cockpit    # Playwright Chromium smoke tests for the Cockpit SPA
npm run bench           # Synthesis performance benchmarks (2x regression gate in CI)
bash scripts/verify.sh  # Single-command pre-release verification gate (test + bench + build + pack)
```

## 安全性和数据范围

| 方面 | 详细信息 |
|--------|--------|
| **Data touched** | 音频合成（内存中）、WebSocket 连接（localhost）、WAV 文件输出、乐谱数据、语音预设 |
| **Data NOT touched** | 无遥测数据、无分析数据、无云同步、不存储凭据 |
| **Permissions** | 网络：WebSocket 服务器在 localhost 上。磁盘：WAV 文件输出到用户指定的路径 |
| **Network** | 仅限 localhost WebSocket 服务器，无外部连接 |
| **Telemetry** | 未收集或发送任何数据 |

有关漏洞报告，请参阅 [SECURITY.md](SECURITY.md)。

## 评估

| 类别 | 评分 |
|----------|-------|
| A. 安全性 | 10 |
| B. 错误处理 | 10 |
| C. 操作文档 | 10 |
| D. 发布规范 | 10 |
| E. 身份（软性） | 10 |
| **Overall** | **50/50** |

> 完整审计：[SHIP_GATE.md](SHIP_GATE.md) · [SCORECARD.md](SCORECARD.md)

## 许可证

MIT。请参阅 [LICENSE](LICENSE)。
