# TypeScript Code Style & Conventions

- Avoid JavaScript and the `any` type. Annotate variables, functions, and components with types.
- Avoid casts. Fix the source type instead. For example, annotate the result of JSON.parse or response.json()
  rather than casting it. Prefer existing DOM and library types (e.g. `KeyboardEvent["key"]`) over a bare `string` or
  `number`.
