# 💫 zapo-md-pro

*A custom WhatsApp multi-device library for Node.js built on top of zapo-js — enhanced with native buttons, AI icon, custom pairing codes, and more.*

![version](https://img.shields.io/badge/version-1.14.0--pro.1-blueviolet)
![license](https://img.shields.io/badge/license-MIT-success)
![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/language-TypeScript-3178C6?logo=typescript&logoColor=white)
![Base](https://img.shields.io/badge/base-zapo--js%201.14.0-0A7EA4)

---

> [!IMPORTANT]
> **`zapo-md-pro`** is an unofficial WhatsApp Web API library. It is not affiliated with, authorized, maintained, sponsored, or endorsed by WhatsApp or Meta.
>
> Please use this project responsibly and ensure compliance with WhatsApp's Terms of Service and all applicable laws.

> [!NOTE]
> - **Ecosystem & Enhancements:** This project is a fork of [zapo-js](https://github.com/vinikjkkj/zapo) (base **1.14.0**), featuring extra capabilities that are not available in upstream.
> - **Upstream Documentation:** The full core API is documented at [zapo.to](https://zapo.to/). Everything from upstream works the same here — the mod features below are additions on top.

---

## ✨ Mod Features

Features in this fork that are **not in upstream zapo-js**:

- 🔘 **Native interactive buttons** — quick reply, CTA URL / call / copy, list messages, and carousel cards
- 🤖 **AI message icon** — mark bot replies with the AI badge
- 🔑 **Custom pairing codes** — pair with your own code instead of a random one
- 📢 **Channel & album helpers** — easier newsletter/channel posting and media albums
- 🆔 **LID helpers** — utilities for working with WhatsApp LID identifiers
- 🖼️ **Full-size profile pictures** — fetch profile photos at original resolution

Plus everything from upstream zapo-js: high-performance TypeScript implementation of the WhatsApp Web protocol, multi-session operation, full control over auth, transport, Signal, app state, and media.

---

## 📦 Install

```bash
npm install github:XLawXD0/zapo-md-pro
```

Requires **Node.js >= 20**. Zero mandatory runtime dependencies — pick the optional packages you need on top, such as a persistent store:

```bash
# Persistent store - choose one
npm install @zapo-js/store-sqlite better-sqlite3
# or @zapo-js/store-redis ioredis
# or @zapo-js/store-postgres pg
# or @zapo-js/store-mysql mysql2
# or @zapo-js/store-mongo mongodb
```

---

## 🚀 Usage

### Quick Start

```ts
import { ConsoleLogger, createStore, WaClient } from 'zapo-md-pro'
import { createSqliteStore } from '@zapo-js/store-sqlite'

const store = createStore({
    backends: {
        sqlite: createSqliteStore({ path: '.auth/state.sqlite' })
    },
    providers: {
        auth: 'sqlite',
        signal: 'sqlite',
        preKey: 'sqlite',
        session: 'sqlite',
        identity: 'sqlite',
        senderKey: 'sqlite',
        appState: 'sqlite',
        privacyToken: 'sqlite',
        messages: 'sqlite', // 'none' to skip the message archive
        threads: 'sqlite', // 'none' to skip
        contacts: 'sqlite' // 'none' to skip
    }
})

const client = new WaClient({ store, sessionId: 'default' }, new ConsoleLogger('info'))

client.on('auth_qr', ({ qr }) => {
    console.log('scan this:', qr)
})

client.on('auth_paired', ({ credentials }) => {
    console.log('paired as', credentials.meJid)
})

client.on('message', async (event) => {
    if (event.message?.conversation === 'ping') {
        await client.message.send(event.key.remoteJid, 'pong')
    }
})

await client.connect()
```

That's the minimum to pair, listen for messages, and reply. For everything else — sending media, reactions, polls, groups, newsletters, app-state mutations, business profile, events catalog, store providers, and the typed event map — read the guides at **[zapo.to](https://zapo.to/)**.

### Mod Features

The mod additions (native buttons, AI icon, custom pairing codes, channel/album helpers, LID helpers, full-size profile pictures) are available on top of the standard client API. See the type definitions shipped in `dist/` for the exact signatures.

---

## 🐞 Found a Bug or Have Questions?

For bug reports, feature requests, or general support, please open an issue in this repository:

[![GitHub Issues](https://img.shields.io/badge/GitHub-Issues-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/XLawXD0/zapo-md-pro/issues)

---

## Contributors

Maintainer: [XLawXD0](https://github.com/XLawXD0)

Built on [zapo-js](https://github.com/vinikjkkj/zapo) by [vinikjkkj](https://github.com/vinikjkkj). Upstream documentation: [zapo.to](https://zapo.to/)

## License

[MIT](LICENSE) — see [LICENSE](LICENSE) for details.


## AI rich HTML (airich)

`buildAiRichHtml(html, opts)` / `sendAiRichHtml(client, jid, html, opts)` — richResponseMessage dengan unifiedResponse base64 (`GenAIaeacdsnwHtmlPrimitive`) untuk merender HTML interaktif di tampilan respons AI, lengkap dengan botMetadata verifikasi dan forwardedAiBotMessageInfo.
