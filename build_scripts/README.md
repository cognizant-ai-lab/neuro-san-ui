# Copyright

Copyright 2025 Cognizant Technology Solutions Corp, www.cognizant.com.

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.

# neuro-san-ui CI/CD

This directory contains shell scripts used by the GitHub Actions workflows in
`.github/workflows/`. Together they form the CI/CD pipeline for the
neuro-san-ui application and the `@cognizant-ai-lab/ui-common` npm package.

## How the Pipeline Works

All CI/CD is driven by the **Orchestrator** workflow
(`.github/workflows/orchestrator.yml`). It decides what to run based on the
trigger:

| Trigger            | Steps                 | Deploy target |
| ------------------ | --------------------- | ------------- |
| Push to any branch | Test                  | —             |
| Push to `main`     | Test → Build → Deploy | `dev`         |
| Release `web@*`    | Test → Build → Deploy | `staging`     |

1. **Test** (`.github/workflows/test.yml`) — ESLint, ShellCheck, Prettier,
   knip, hadolint, Docker build check, TypeScript compilation, and Vitest unit
   tests. All checks run with `continue-on-error` and are rolled up at the end
   so every failure is visible in a single run.
2. **Build** (`.github/workflows/build.yml`) — Builds the Docker image and
   pushes it to Amazon ECR. Version tagging is handled by
   `determine_version.sh`.
3. **Deploy** — The Orchestrator sends a `repository_dispatch` event to
   `cognizant-ai-lab/neuro-san-deploy`, which updates the UI image tag in the
   target environment.

### Releasing

Each releasable package has its own version and its own GitHub Release tag,
`<package>@<version>`: `dev-common@1.0.0`, `ui-common@1.16.0` or `web@1.16.0`.

1. On GitHub, draft a new release with a tag such as `dev-common@1.0.1`, pointing at `main`.
2. Click "Generate release notes", then publish the release.
3. CI does the rest:
    - `dev-common` and `ui-common`: the **Publish npm Packages** workflow
      (`.github/workflows/publish.yml`) runs the tests, then publishes the package
      to npm. A release
      marked as a prerelease goes to the `next` dist-tag; others go to `latest`.
    - `web`: the Orchestrator runs the tests, builds the image and deploys it to
      `staging`.
    - Then `.github/workflows/bump-version.yml` commits the new version to the
      package's `package.json` on `main`.

## Scripts

| Script                   | Purpose                                                                                                    |
| ------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `determine_version.sh`   | Computes the image version, deploy environment, and build/deploy flags from the GitHub event type and ref. |
| `parse_release_tag.sh`   | Maps a `<package>@<version>` release tag to its workspace directory, package name and version.             |
| `set_package_version.sh` | Writes a version string into a `package.json` file (used before `npm publish` and after a release).        |
| `run_eslint.sh`          | Runs ESLint with a zero-warning threshold.                                                                 |
| `run_shellcheck.sh`      | Runs ShellCheck on all `.sh` files in the repo (excluding `node_modules`).                                 |
| `CommitCheck.sh`         | Local pre-commit quality checks (tsc, knip, prettier, eslint, vitest).                                     |

## Local Quality Checks

Run `./build_scripts/CommitCheck.sh` from the repo root before committing. It
exercises the same checks as CI so you can catch issues early.
