# General Practices

- Use existing libraries and components instead of reinventing them. Extract a shared function, hook or component
  instead of copy-pasting code.
- Avoid abbreviations unless they are widely recognized.
- Fix the root cause, not the symptom. For example, add the missing prop or callback instead of remounting with `key`.
- Fix errors from linting, type-checking, or a scanning tool at the root cause. Resort to disabling them with
  directives like `eslint-disable`, `@ts-ignore`, `@ts-expect-error` or `prettier-ignore` only when there is no
  better option.
- Keep all code comments brief, written in Simplified Technical English (ASD-STE100). Say what the code does, not
  what it replaced.
- If you notice definitely unused code, delete it as part of your changes.
- Ask before changing user-facing copy.
- Confirm how something works by reading the code, workflow, or script, or by running it. A README, doc, or PR
  description is not proof.
- If a README or other doc is out of sync with the code (for example, it names a function that no longer exists),
  point it out and offer to update it.
- In PRs, comments, and issues, when making assertions, state whether you have verified them and how you did so.
