# NEXUS, design

Approved by the owner on 2026-12-29 ("Construire avec Electron").

## Intent
One Windows app where a person works with all their AIs, and one site that presents it.
First for the owner's daily use, then for the public. Every control does something real.

## Goals
- Centralise AIs; spend fewer paid tokens; keep data on the PC; make the look fully personal.
- One identity for site and app: a black hole with an orange halo.

## Non-goals (stage 1)
Brain, Emerald, Link, agent collaboration, MCP manager, Skills. Their pages exist only as
clearly labelled "not in this version" pages.

## Anti-goals
Decorative buttons. Invented download links. Promises that were not checked.
Reading, copying or reusing Claude credentials. A black hole on every screen.

## Approaches
| | For | Against |
|---|---|---|
| **Electron (picked)** | One language. Node can drive Claude Code and MCP directly. Emerald already ships this way. | Heavier download |
| Tauri | Light | Rust side to write and maintain, slower to integrate |

## Architecture
npm workspaces:
- `packages/core`: pure TypeScript, no I/O. Prompt OP, router, personality, theme schema. Runs in the app **and** in the site demos.
- `packages/blackhole`: WebGL ray-marched black hole and the SVG mark.
- `apps/desktop`: Electron. `main` owns SQLite, files, processes, network. `preload` exposes a narrow typed API. `renderer` is React + Tailwind, sandboxed, no network.
- `apps/site`: static HTML + TypeScript, no server.

### Providers
`Provider { id; status(); models(); send(request, onDelta, signal) }`. Stage 1:
- **Claude Code**: starts the user's own installed `claude` in its documented headless mode (`-p`, stream-json). Tools are off by default; a project folder can grant read-only tools. NEXUS never opens its credential files.
- **Ollama**: local HTTP API.

### Data
SQLite (Node's built-in module, so no native build) in the user data folder. Versioned migrations.
Any future API key goes through Electron `safeStorage` (Windows DPAPI), never to the renderer.

### Conversation context across providers
A conversation remembers its Claude Code session and the last message that session has seen.
Messages answered elsewhere are handed over once, as context. If the session is gone, the full history is sent.

## Look
- Colours: #080808, #101010, #191919, #FF7628, #FF963D, #F5F5F5, #929292. Orange is an accent only.
- Type: Mona Sans (variable width). Titles are set wide and light, body at normal width. The font can be changed.
- The black hole appears in: the mark, the site hero, the empty workspace, the thinking indicator.
- Site in English. App in French and English.

## Order
1. Site, look, app, themes, chat, Prompt OP, router, model manager
2. Brain, Emerald
3. Link, agents working together, MCP
4. Security pass, tests, Windows installer, publication
