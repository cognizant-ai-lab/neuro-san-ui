# Project Overview

- This is the Neuro SAN UI repo, aka "MAUI", a Next.js app (`apps/main`) plus a reusable React component library
  published to npm as `@cognizant-ai-lab/ui-common` (`packages/ui-common`). Nearly all UI, state and API code lives in
  `ui-common`.
- Neuro SAN is a Python framework for multi-agent LLM systems. Each agent network is declared in a `.hocon` file, and a
  Neuro SAN server runs the networks and exposes them over HTTP. This UI browses, visualizes and chats with those
  networks.
- Versions are in the root `package.json` (`engines`, `packageManager`) and the `catalogs` section of `.yarnrc.yml`.

## Architecture

- The browser talks directly to the Neuro SAN server. Anything that needs a server-side secret goes through a Next.js
  API route in `apps/main/pages/api/`.
- Icon and branding suggestions run in the browser (`controller/agent/NeuroSanBrowser/`) with the user's saved OpenAI
  API key. Without a key there are no new suggestions.
- API keys (BYOK) stay in `sessionStorage` only, never `localStorage`.
- Bump `SETTINGS_STORAGE_VERSION` for one-off upgrades of persisted settings.
- `ChatCommon` is used by more than the main screen's chat panel, so check its other callers when you change it.

## Styling

- Theme helpers live in `packages/ui-common/Theme/sheen.ts` (`glassSurface`, `gradientBorder`, `getSheen(theme)`).
- Add a custom stacking layer in `utils/zIndexLayers.ts` only when `theme.zIndex` isn't enough. `gradientBorder` makes
  its host `position: relative`, which changes what stacks on top of what.

## Commands

Run everything from the repo root, after `nvm use`.

- `yarn test --coverage` enforces coverage thresholds. Run `yarn update-coverage` when coverage goes up.
- A new git worktree has no `packages/ui-common/generated/`. Run `yarn generate` before linting or type-checking.
- `yarn commit-check` runs every check the way CI does. Slow, so use it for the final check, and before pushing.

## Code Style & Conventions

- Source files carry the Apache 2.0 license header (copy it from a neighboring file).
- Never edit `packages/ui-common/generated/` by hand. Run `yarn generate`.

## Testing Guidelines

- **Any console output fails the test**, including `console.warn` and `console.log`. Mock or assert expected console
  calls with a spy.
- Call `withStrictMocks()` in each `describe`. Zustand stores are module singletons and are not reset automatically,
  so reset the ones a test touches.
