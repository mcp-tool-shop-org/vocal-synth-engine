<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.zh.md">中文</a> | <a href="README.es.md">Español</a> | <a href="README.fr.md">Français</a> | <a href="README.md">English</a> | <a href="README.it.md">Italiano</a> | <a href="README.pt-BR.md">Português (BR)</a>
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

[![M8ven स्कोर](https://m8ven.ai/badge/mcp/mcp-tool-shop-org/vocal-synth-engine)](https://m8ven.ai/mcp/mcp-tool-shop-org/vocal-synth-engine?s=readme)

<p align="center"><strong>निर्धारित वोकल इंस्ट्रूमेंट इंजन - योगात्मक संश्लेषण, वोइस प्रीसेट, वास्तविक समय WebSocket स्ट्रीमिंग, बहु-उपयोगकर्ता जैम सत्र, कॉकपिट यूआई</strong></p>

एक निर्धारित वोकल इंस्ट्रूमेंट इंजन जो TypeScript में बनाया गया है। यह योगात्मक संश्लेषण, वोइस प्रीसेट और वास्तविक समय WebSocket स्ट्रीमिंग का उपयोग करके स्कोर डेटा से गायन आवाज़ें उत्पन्न करता है। कीबोर्ड/MIDI के माध्यम से लाइव बजाएं, बहु-उपयोगकर्ता जैम सत्रों में सहयोग करें, या स्कोर को WAV में रेंडर करें।

## यह क्या करता है

- **योगात्मक वोकल संश्लेषण** - हार्मोनिक आंशिक + स्पेक्ट्रल लिफाफा + शोर अवशेष
- **15 वोइस प्रीसेट** - कोकोरो टीटीएस आवाज़ों से जमे हुए विश्लेषण कलाकृतियाँ + लैब प्रीसेट, प्रत्येक में कई टिम्बर
- **पॉलीफोनिक रेंडरिंग** - प्रति-आवाज़ स्थिति प्रबंधन और आवाज़ चोरी के साथ कॉन्फ़िगर करने योग्य अधिकतम पॉलीफ़नी
- **लाइव मोड** - वास्तविक समय WebSocket ऑडियो स्ट्रीमिंग के साथ कीबोर्ड या MIDI के माध्यम से नोट्स बजाएं
- **जैम सत्र** - होस्ट प्राधिकरण, प्रतिभागी विशेषता और रिकॉर्डिंग के साथ बहु-उपयोगकर्ता सहयोगी सत्र
- **स्कोर इनपुट** - स्वचालित प्लेबैक के लिए एक `VocalScore` को एक ट्रैक में लोड करें जो परिवहन के साथ सिंक्रनाइज़ हो
- **रिकॉर्डिंग और निर्यात** - लाइव प्रदर्शन को EventTape में कैप्चर करें, पूर्ण उत्पत्ति के साथ WAV में निर्यात करें
- **गीत और ध्वन्यात्मक** - ध्वन्यात्मक लेन विज़ुअलाइज़ेशन के साथ ग्राफिम-टू-ध्वन्यात्मक पाइपलाइन
- **कॉकपिट यूआई** - ब्राउज़र-आधारित एसपीए जिसमें पियानो रोल संपादक, लाइव कीबोर्ड, एक्सवाई पैड, रेंडर बैंक और टेलीमेट्री शामिल हैं
- **निर्धारित** - सीडेड आरएनजी, समान इनपुट से पुनरुत्पादित आउटपुट

## आर्किटेक्चर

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

**मुख्य निर्देशिकाएँ:**

| निर्देशिका | उद्देश्य |
|-----------|---------|
| `src/engine/` | कोर सिंथ - ब्लॉक रेंडरर, स्ट्रीमिंग इंजन, एडीएसआर/विब्रेटो कर्व |
| `src/dsp/` | सिग्नल प्रोसेसिंग - एफएफटी, पिच डिटेक्शन |
| `src/preset/` | VoicePreset स्कीमा, लोडर और रिज़ॉल्वर |
| `src/server/` | एक्सप्रेस + WebSocket एपीआई सर्वर, जैम सत्र प्रबंधक |
| `src/types/` | साझा प्रकार - स्कोर, जैम प्रोटोकॉल, प्रीसेट |
| `src/cli/` | उपयोगकर्ता-सामना करने वाले सीएलआई उपकरण (विश्लेषण करें, बिल्ड-प्रीसेट, तुलना करें, निरीक्षण करें, स्कोर बजाएं, रीसिंथ, जेन-वोवेल-डब्ल्यूएवी, ध्वन्यात्मक, स्कोर-फ्रॉम-मिडी) |
| `tests/` | विटेस्ट यूनिट, प्रॉपर्टी-फज़, एमसीपी, आरईएसटी और WebSocket एकीकरण सूट |
| `apps/cockpit/` | ब्राउज़र कॉकपिट यूआई (वाइट + वेनिला टीएस) |
| `presets/` | 15 बंडल किए गए वोइस प्रीसेट जिसमें बाइनरी टिम्बर डेटा है |

## इंस्टॉल करें

एनपीएम से इंस्टॉल करें (सिगस्टोर उत्पत्ति प्रमाणन के साथ प्रकाशित):

```bash
npm install @mcptoolshop/vocal-synth-engine
```

या शून्य वैश्विक इंस्टॉलेशन के साथ सीधे एसटीडीआईओ एमसीपी सर्वर चलाएं:

```bash
npx -y -p @mcptoolshop/vocal-synth-engine vocal-synth-engine-mcp
```

सार्वजनिक सबपाथ निर्यात में `@mcptoolshop/vocal-synth-engine` (रूट), `/engine/live`, `/engine/streaming`, `/engine/renderer`, `/engine/curves`, `/engine/consonantProfiles`, `/preset/loader`, `/preset/schema`, `/phonemize`, `/types/score`, `/types/scoreSchema` और `/server` शामिल हैं।

स्थानीय स्रोत चेकआउट से काम करने के लिए:

```bash
git clone https://github.com/mcp-tool-shop-org/vocal-synth-engine.git
cd vocal-synth-engine
npm ci
npm run build
```

## त्वरित शुरुआत

```bash
npm ci
npm run dev
```

देव सर्वर `http://localhost:4321` पर शुरू होता है। कॉकपिट यूआई उसी पोर्ट से परोसा जाता है।

## कॉकपिट यूआई

कॉकपिट एक ब्राउज़र-आधारित एसपीए है जिसमें तीन टैब हैं:

### स्कोर संपादक
- पियानो रोल जिसमें नोट्स बनाने, स्थानांतरित करने और आकार बदलने के लिए ड्रैग-टू-क्रिएट है (C2-C6 रेंज)
- प्रति-नोट नियंत्रण: वेग, टिम्बर, सांस, कंपन, पोर्टामेंटो
- स्वचालित ध्वन्यात्मक पीढ़ी के साथ गीत इनपुट
- पियानो रोल के साथ सिंक्रनाइज़ ध्वन्यात्मक लेन ओवरले
- कॉन्फ़िगर करने योग्य प्रीसेट, पॉलीफ़नी, सीड और बीपीएम के साथ WAV में रेंडर करें

### लाइव मोड
- 24-कुंजी क्रोमैटिक कीबोर्ड (माउस + कुंजी बाइंडिंग)
- चैनल फ़िल्टरिंग के साथ MIDI डिवाइस इनपुट
- वास्तविक समय टिम्बर मॉर्फिंग (X) और सांस (Y) के लिए XY पैड
- होल्ड पेडल, वेग/सांस स्लाइडर, कंपन नियंत्रण
- मेट्रोनोम जिसमें क्वांटाइज़ ग्रिड (1/4, 1/8, 1/16) है
- विलंबता अंशांकन (कम/संतुलित/सुरक्षित प्रीसेट)
- प्रदर्शन रिकॉर्ड करें और रेंडर बैंक में सहेजें
- लाइव टेलीमेट्री: आवाजें, पीक dBFS, आरटीएफ, क्लिक जोखिम, डब्ल्यूएस जिटर

### रेंडर बैंक
- ब्राउज़ करें, चलाएं, पिन करें, सहेजे गए रेंडर का नाम बदलें और हटाएं
- संपादक में रेंडर का स्कोर वापस लोड करें
- रेंडर के बीच साइड-बाय-साइड टेलीमेट्री तुलना
- उत्पत्ति ट्रैकिंग: कमिट SHA, स्कोर हैश, WAV हैश

## जैम सत्र

WebSocket (`/ws/jam`) पर बहु-उपयोगकर्ता सहयोगी सत्र:

- **होस्ट प्राधिकरण** - सत्र निर्माता परिवहन, ट्रैक, रिकॉर्डिंग और क्वांटिज़ेशन को नियंत्रित करता है
- **अतिथि भागीदारी** - अतिथि किसी भी ट्रैक पर नोट्स बजा सकते हैं लेकिन सत्र स्थिति को संशोधित नहीं कर सकते
- **ट्रैक स्वामित्व** - ट्रैक उनके निर्माता के हैं; केवल मालिक या होस्ट ही संशोधित/हटा सकता है
- **प्रतिभागी विशेषता** - EventTape में प्रत्येक नोट ईवेंट रिकॉर्ड करता है कि किसने इसे बजाया
- **स्कोर इनपुट मोड** - स्वचालित प्लेबैक के लिए एक `VocalScore` को एक ट्रैक में लोड करें जो परिवहन के साथ सिंक्रनाइज़ हो
- **रिकॉर्डिंग** - सभी प्रतिभागियों के नोट्स को EventTape में कैप्चर करें, WAV में निर्यात करें
- **मेट्रोनोम** - कॉन्फ़िगर करने योग्य बीपीएम और समय हस्ताक्षर के साथ साझा मेट्रोनोम

### जैम प्रोटोकॉल

क्लाइंट `/ws/jam` से कनेक्ट होते हैं और JSON संदेशों का आदान-प्रदान करते हैं:

```
Client: jam_hello → Server: jam_hello_ack (participantId)
Client: session_create → Server: session_created (snapshot)
Client: session_join → Server: session_joined (snapshot)
Client: track_note_on/off → Server: track_note_ack
Client: record_start/stop → Server: record_status
Client: record_export → Server: record_exported (renderId)
Client: track_set_score → Server: score_status
```

## एपीआई

| एंडपॉइंट | विधि | प्राधिकरण | विवरण |
|----------|--------|------|-------------|
| `/api/health` | GET | No | सर्वर स्वास्थ्य, संस्करण, अपटाइम |
| `/api/presets` | GET | No | टिम्बर और मेटाडेटा के साथ वोइस प्रीसेट की सूची |
| `/api/phonemize` | POST | हाँ | गीत पाठ को ध्वन्यात्मक ईवेंट में परिवर्तित करें |
| `/api/render` | POST | हाँ | स्कोर को WAV में रेंडर करें |
| `/api/renders` | GET | हाँ | सभी सहेजे गए रेंडर की सूची |
| `/api/renders/:id/audio.wav` | GET | हाँ | रेंडर WAV डाउनलोड करें |
| `/api/renders/:id/score` | GET | हाँ | मूल स्कोर JSON |
| `/api/renders/:id/meta` | GET | हाँ | रेंडर मेटाडेटा |
| `/api/renders/:id/telemetry` | GET | हाँ | रेंडर टेलीमेट्री (पीक, आरटीएफ, क्लिक) |
| `/api/renders/:id/provenance` | GET | हाँ | उत्पत्ति (कमिट, हैश, कॉन्फ़िगरेशन) |

प्राधिकरण वैकल्पिक है - जब `AUTH_KEYS_FILE`, `AUTH_KEYS`, या `AUTH_TOKEN` को पर्यावरण में सेट किया जाता है तो सक्षम किया जाता है। HTTP REST रूट केवल `Authorization: Bearer <token>` हेडर स्वीकार करते हैं (लॉग रिसाव को रोकने के लिए HTTP रूट पर `?token=` क्वेरी पैरामीटर अस्वीकार कर दिए जाते हैं)। WebSocket अपग्रेड (`/ws` और `/ws/jam`) `Authorization: Bearer <token>` या `Sec-WebSocket-Protocol: vse.v1, vse.bearer.<base64url>` स्वीकार करते हैं (जब तक कि `DISABLE_WS_QUERY_TOKEN=true` न हो, तब तक विरासत `?token=` के साथ)।

### WebSocket

| पथ | उद्देश्य |
|------|---------|
| `/ws` | लाइव मोड - ऑडियो स्ट्रीमिंग के साथ एकल-उपयोगकर्ता नोट प्लेबैक |
| `/ws/jam` | जैम सत्र - रिकॉर्डिंग के साथ बहु-उपयोगकर्ता सहयोग |

## एमसीपी सर्वर

वोकल-सिंथ-इंजन एक एमसीपी (मॉडल कॉन्टेक्स्ट प्रोटोकॉल) सर्वर के साथ आता है ताकि क्लाउड एजेंट और अन्य एमसीपी क्लाइंट सीधे इंजन को कॉल कर सकें — किसी भी एचटीटीपी ढांचे की आवश्यकता नहीं है। `vocal-synth-engine-mcp` बिन एंट्री (एसटीडीआईओ ट्रांसपोर्ट) के माध्यम से बूट करें।

उपलब्ध उपकरण:

| उपकरण | उद्देश्य |
|------|---------|
| `render_score` | एक पूर्वनिर्धारित सेटिंग के माध्यम से VocalScore रेंडर करें → base64 WAV + टेलीमेट्री |
| `phonemize_text` | गीत के बोल → ARPAbet PhonemeEvents (यदि `notes` प्रदान किया गया है तो नोट-संरेखित) |
| `list_presets` | उपलब्ध पूर्वनिर्धारित आईडी की गणना करें (GET /api/presets के समान प्रारूप) |
| `validate_score` | रेंडर किए बिना VocalScore JSON को पार्स और मान्य करें |
| `inspect_preset` | पूर्वनिर्धारित मेनिफेस्ट + प्रति-टिम्बर हार्मोनिक्स/ऊर्जा (`vse-inspect --json` के समान) |

इसे क्लाउड डेस्कटॉप / कोड कॉन्फ़िगरेशन में एकीकृत करें:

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

## वॉइस प्रीसेट

मल्टी-टिम्बर समर्थन के साथ 15 बंडल किए गए प्रीसेट:

| प्रीसेट | वॉइस | टिम्बर |
|--------|-------|---------|
| `default-voice` | बेसलिन महिला | डिफ़ॉल्ट टिम्बर |
| `bright-lab` | लैब/प्रायोगिक | ब्राइट फॉर्मेंट |
| `kokoro-af-*` | एओडे, हार्ट, जेसिका, स्काई | प्रति वॉइस कई |
| `kokoro-am-*` | एरिक, फेनरि, लियाम, ओनेक्स | प्रति वॉइस कई |
| `kokoro-bf-*` | एलिस, एम्मा, इसाबेला | प्रति वॉइस कई |
| `kokoro-bm-*` | जॉर्ज, लुईस | प्रति वॉइस कई |

प्रत्येक प्रीसेट में बाइनरी `.f32` एसेट्स (हार्मोनिक मैग्नीट्यूड, स्पेक्ट्रल एनवेलप, नॉइज़ फ्लोर) और एक JSON मेनिफेस्ट शामिल है जो पिच रेंज, रेजोनेंस और वाइब्रेटो डिफ़ॉल्ट का वर्णन करता है।

## स्क्रिप्ट

```bash
npm run dev          # Dev server with hot reload
npm run build        # Build cockpit + server
npm start            # Production server
npm run inspect      # CLI preset inspector
```

## परीक्षण

स्वचालित सत्यापन विटेस्ट के माध्यम से चलता है (25 सूट, 295+ परीक्षण जो डीएसपी गणित, G2P फोनेमाइजेशन, व्यंजन/स्वर/नॉइज़-टेल संश्लेषण, `fast-check` प्रॉपर्टी फज़िंग, WebSocket ज़ोड स्कीमा फज़िंग, सभी 5 एमसीपी उपकरण, रेस्ट आरबीएसी/OpenAPI/बजट/क्यू/शटडाउन रूट और मल्टी-यूजर `/ws` + `/ws/jam` सत्र को कवर करते हैं) साथ ही प्लेराइट ब्राउज़र स्मोक परीक्षण:

```bash
npm test                # Run all Vitest unit, fuzz, MCP, REST, and WS integration suites
npm run test:coverage   # V8 coverage check (enforces >= 80% statement & >= 82% line thresholds)
npm run test:cockpit    # Playwright Chromium smoke tests for the Cockpit SPA
npm run bench           # Synthesis performance benchmarks (2x regression gate in CI)
bash scripts/verify.sh  # Single-command pre-release verification gate (test + bench + build + pack)
```

## सुरक्षा और डेटा दायरा

| पहलू | विवरण |
|--------|--------|
| **Data touched** | ऑडियो संश्लेषण (इन-मेमोरी), WebSocket कनेक्शन (लोकलहोस्ट), WAV फ़ाइल आउटपुट, स्कोर डेटा, वॉइस प्रीसेट |
| **Data NOT touched** | कोई टेलीमेट्री नहीं, कोई एनालिटिक्स नहीं, कोई क्लाउड सिंक नहीं, कोई क्रेडेंशियल संग्रहीत नहीं |
| **Permissions** | नेटवर्क: लोकलहोस्ट पर WebSocket सर्वर। डिस्क: उपयोगकर्ता द्वारा निर्दिष्ट पथों पर WAV फ़ाइल आउटपुट |
| **Network** | केवल लोकलहोस्ट WebSocket सर्वर — कोई आउटबाउंड कनेक्शन नहीं |
| **Telemetry** | कोई भी एकत्र या भेजा नहीं गया |

कमजोरी रिपोर्टिंग के लिए [SECURITY.md](SECURITY.md) देखें।

## स्कोरकार्ड

| श्रेणी | स्कोर |
|----------|-------|
| ए. सुरक्षा | 10 |
| बी. त्रुटि प्रबंधन | 10 |
| सी. ऑपरेटर दस्तावेज़ | 10 |
| डी. शिपिंग स्वच्छता | 10 |
| ई. पहचान (सॉफ्ट) | 10 |
| **Overall** | **50/50** |

> पूर्ण ऑडिट: [SHIP_GATE.md](SHIP_GATE.md) · [SCORECARD.md](SCORECARD.md)

## लाइसेंस

एमआईटी। [LICENSE](LICENSE) देखें।
