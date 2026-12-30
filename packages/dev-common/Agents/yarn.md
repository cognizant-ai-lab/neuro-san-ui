# Yarn

- Fix dependency issues at the source: bump the direct dependency where it's declared (a workspace `package.json`, or
  the `default` catalog in `.yarnrc.yml`), then run `yarn install`. Add a scoped `resolutions` entry in the root
  `package.json` only when no direct bump fixes it. Never edit `yarn.lock` by hand.
- `yarn tsc` is the real type check. The Next.js build skips type errors.
- `yarn lint --fix` fixes what it can. Run `yarn prettier --write <path>` for formatting, including long lines.
- Pin new dependencies to an exact version in the workspace that owns them, except peer dependencies.
- Check dependency fixes with yarn npm audit --all --recursive
