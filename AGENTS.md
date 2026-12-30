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

- Let the theme do the work: use the sheen helpers (`packages/ui-common/Theme/sheen.ts`), palette, typography and
  spacing rather than hard-coding colors, font sizes or rem/px values. If a raw value is unavoidable, use a round
  number.
- Read colors from `theme.vars`, falling back to `theme`, so they follow the light/dark switch.
- Put repeated styles in a `styled()` component instead of repeating them inline.
- Prefer MUI's default stacking (`theme.zIndex`) and add a layer in `utils/zIndexLayers.ts` only when the defaults
  aren't enough. `gradientBorder` makes its host `position: relative`, which changes what stacks on top of what.

## Commands

Run everything from the repo root, after `nvm use`.

- `yarn tsc` is the real type check. The Next.js build skips type errors.
- `yarn test --coverage` enforces coverage thresholds. Run `yarn update-coverage` when coverage goes up.
- `yarn lint --fix` fixes what it can. Run `yarn prettier --write <path>` for formatting, including long lines.
- A new git worktree has no `packages/ui-common/generated/`. Run `yarn generate` before linting or type-checking.
- `yarn commit-check` runs every check the way CI does. Slow, so use it for the final check.

## Code Style & Conventions

- Avoid JavaScript, class components, and the `any` type. Annotate variables, functions, and components with types.
- Avoid heavy casts. Prefer existing DOM and library types (e.g. `KeyboardEvent["key"]`) over a bare `string` or
  `number`.
- Use existing libraries and components instead of reinventing them. Extract a shared function, hook or component
  instead of copy-pasting code.
- Avoid abbreviations unless they are widely recognized.
- Source files carry the Apache 2.0 license header (copy it from a neighboring file).
- Fix the root cause, not the symptom. For example, add the missing prop or callback instead of remounting with `key`.
- Fix errors from linting, type-checking, or a scanning tool at the root cause. Resort to disabling them with
  directives like `eslint-disable`, `@ts-ignore`, `@ts-expect-error` or `prettier-ignore` only when there is no
  better option.
- Keep all code comments brief, written in Standard Technical English. Say what the code does, not what it replaced.
- Delete code your change leaves unused.
- Ask before changing user-facing copy.
- Fix dependency issues at the source: bump the direct dependency where it's declared (a workspace `package.json`, or
  the `default` catalog in `.yarnrc.yml`), then run `yarn install`. Add a scoped `resolutions` entry in the root
  `package.json` only when no direct bump fixes it. Never edit `yarn.lock` by hand.
- Never edit `packages/ui-common/generated/` by hand. Run `yarn generate`.
- Check UI changes in both light and dark themes.

## Testing Guidelines

- Write tests for all new features and bug fixes. Prioritize meaningful tests over coverage percentage.
- **Any console output fails the test**, including `console.warn` and `console.log`. Mock or assert expected console
  calls with a spy.
- Call `withStrictMocks()` in each `describe`. Zustand stores are module singletons and are not reset automatically,
  so reset the ones a test touches.
- jsdom does no layout, so visual problems (overlap, clipping, z-order) won't show up in tests.
- When a test fails, including after a dependency upgrade, work out whether the production code or the test is out
  of step with how the app should behave, and fix that one. Don't assume it's the test.
- Don't change production code only to raise coverage or to make it easier to test, apart from test ids and
  selectors. If the production code needs to change on its own merits, change it.
- Use `it.each` or a helper for near-duplicate tests.
- Name tests for what the user sees or does, not for props or handlers.
- Query by role and accessible name, not test id. If an element has no accessible name, add an `aria-label`.
- Use `getBy*`, `getAllBy*`, `findBy*` and `findAllBy*` results directly. They already throw when nothing matches,
  so wrapping them in `toBeInTheDocument()` adds nothing.
- Use `toHaveBeenCalledWith` and similar matchers, not `mock.calls`.
- Use `vi.mocked()` instead of casting mocks.
- Use the constants the code exports instead of retyping string literals.
- For transient UI (spinners, toasts), also assert that it goes away.

## Git & Pull Requests

- Before pushing, run `yarn commit-check` and make sure it passes.
- Open PRs as drafts.
- Keep commit messages short and in plain text.
- PR descriptions describe the final change against the base branch, not how it got there.
- End PR descriptions on the last line of text, with no trailing blank lines.
- Don't hard-wrap PR descriptions, comments, and issues. GitHub renders each newline as a line break, so text
  wrapped at a fixed width shows up as short, ragged lines.
- In PRs, comments, and issues, state only what you verified.
- Confirm how something works by reading the code, workflow, or script, or by running it. A README, doc, or PR
  description is not proof.
- If a README or other doc is out of sync with the code (for example, it names a function that no longer exists),
  point it out and offer to update it.
