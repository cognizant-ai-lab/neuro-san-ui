# Copyright

Copyright 2026 Cognizant Technology Solutions Corp, www.cognizant.com.

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.

# Overview

This package contains common configurations and scripts used as part of the development process, such as
linting, formatting, and testing. It is intended to be used as a dependency in other packages to ensure consistency
across the codebase.

# Agent instructions

`Agents/` holds coding-agent instructions shared across projects, one file per topic. Import them from a project's
`CLAUDE.md`. To use every topic:

```text
@node_modules/@cognizant-ai-lab/dev-common/Agents/all.md
```

Or pick topics:

```text
@node_modules/@cognizant-ai-lab/dev-common/Agents/typescript.md
@node_modules/@cognizant-ai-lab/dev-common/Agents/react-mui.md
@node_modules/@cognizant-ai-lab/dev-common/Agents/testing.md
@node_modules/@cognizant-ai-lab/dev-common/Agents/git-github.md
```

Keep project-specific instructions in the project's own `AGENTS.md` and import it after these with `@AGENTS.md`.
