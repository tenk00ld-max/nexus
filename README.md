# NEXUS

One mind. Infinite possibilities. A Windows app that brings several AIs, projects and prompts into one place, and its site.

## Run it
Needs Node 22 or later.

| Command | What it does |
|---|---|
| `npm install` | Installs everything |
| `npm run app` | Starts the app |
| `npm run site` | Starts the site |
| `npm test` | Tests the logic, the engine and the release reader |
| `npm run app:e2e` | Builds the app and drives it (needs Playwright) |
| `npm run app:windows` | Makes the Windows installer, in `apps/desktop/release` |

## Where things are
- `packages/core`: Prompt OP, router, personalities, themes. No network, no files.
- `packages/blackhole`: the black hole and the mark.
- `packages/buddy`: the Minecraft character. `pose.ts` holds the animations, `skin.ts` reads skins.
- `apps/desktop/src/renderer/src/wallpaper.ts`: the wallpaper as drawn on screen; the black hole bends that same picture.
- `apps/desktop/src/renderer/src/buddy-lines.ts`: what the buddy says.
- `apps/desktop`: the app. `main` holds data and AIs, `preload` is the only door, `renderer` is the window.
- `apps/site`: the site. Its demos run `packages/core`.
- `docs/superpowers`: design and plan.

To add an AI, write a `Provider` (`apps/desktop/src/main/provider.ts`) and list it in `main/index.ts`.

## Safety rules
- The window has no Node and no network. Every value it sends is checked in `main/settings.ts`.
- Claude Code is started without tools. A project can grant reading of its folder, nothing more. Its credentials are never opened.
- A blocked model is refused by the engine, not only hidden.

## Before going public
0. The installer is made by the "Windows installer" workflow; it could not be finished on Linux. Raise the version in `apps/desktop/package.json`, then start the workflow from the Actions tab: a draft release opens with the installer and the files the update check needs. Publish it by hand.
1. Fill `apps/site/src/config.ts` (contact, publisher; the host is filled by the build for Render or GitHub Pages).
2. Try the installer on a real Windows PC. It is not signed, so SmartScreen will warn.
3. Read Anthropic's current terms on starting Claude Code from another app.
4. Publish a release, then put the site online. On Render: New, Blueprint, pick this repository; `render.yaml` holds every setting, and each push to `main` updates the site. The Site workflow does the same on GitHub Pages.

## Not built yet
Brain, Emerald, Link, agents working together, MCP, Skills.
