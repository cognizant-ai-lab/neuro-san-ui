# TypeScript Code Style & Conventions

- Avoid JavaScript, class components, and the `any` type. Annotate variables, functions, and components with types.
- Avoid heavy casts. Prefer existing DOM and library types (e.g. `KeyboardEvent["key"]`) over a bare `string` or
  `number`.
- Use existing libraries and components instead of reinventing them. Extract a shared function, hook or component
  instead of copy-pasting code.
- Avoid abbreviations unless they are widely recognized.
- Fix the root cause, not the symptom. For example, add the missing prop or callback instead of remounting with `key`.
- Fix errors from linting, type-checking, or a scanning tool at the root cause. Resort to disabling them with
  directives like `eslint-disable`, `@ts-ignore`, `@ts-expect-error` or `prettier-ignore` only when there is no
  better option.
- Keep all code comments brief, written in Simplified Technical English (ASD-STE100). Say what the code does, not
  what it replaced.
- Delete code your change leaves unused.
- Ask before changing user-facing copy.
- Fix dependency issues at the source: bump the direct dependency where it's declared (a workspace `package.json`, or
  the `default` catalog in `.yarnrc.yml`), then run `yarn install`. Add a scoped `resolutions` entry in the root
  `package.json` only when no direct bump fixes it. Never edit `yarn.lock` by hand.
- `yarn tsc` is the real type check. The Next.js build skips type errors.
- `yarn lint --fix` fixes what it can. Run `yarn prettier --write <path>` for formatting, including long lines.
