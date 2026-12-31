#!/usr/bin/env bash

#  Copyright 2026 Cognizant Technology Solutions Corp, www.cognizant.com.
#
#  Licensed under the Apache License, Version 2.0 (the "License");
#  you may not use this file except in compliance with the License.
#  You may obtain a copy of the License at
#
#      http://www.apache.org/licenses/LICENSE-2.0
#
#  Unless required by applicable law or agreed to in writing, software
#  distributed under the License is distributed on an "AS IS" BASIS,
#  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
#  See the License for the specific language governing permissions and
#  limitations under the License.

#
# Parses a release tag of the form <package>@<version> into the workspace it releases.
#
# Usage: parse_release_tag.sh <tag>
#
# Known packages:
#   dev-common -> packages/dev-common
#   ui-common  -> packages/ui-common
#   web        -> apps/main
#
# Output: Sets GitHub Actions output variables:
#   - package: The tag prefix (e.g. "dev-common")
#   - dir:     The workspace directory (e.g. "packages/dev-common")
#   - name:    The workspace package name (e.g. "@cognizant-ai-lab/dev-common")
#   - version: The version from the tag (e.g. "1.0.0")
#

set -o errtrace
set -o nounset
set -o pipefail

TAG="${1:-}"

if [[ -z "$TAG" ]]; then
    echo "Error: tag is required" >&2
    echo "Usage: $0 <package>@<version>" >&2
    exit 1
fi

PACKAGE="${TAG%@*}"
VERSION="${TAG##*@}"

case "$PACKAGE" in
    dev-common) DIR="packages/dev-common" ;;
    ui-common) DIR="packages/ui-common" ;;
    web) DIR="apps/main" ;;
    *)
        echo "Error: unknown package \"$PACKAGE\" in tag \"$TAG\". Expected dev-common@, ui-common@ or web@." >&2
        exit 1
        ;;
esac

# SemVer 2.0.0 without build metadata: no leading zeroes and no empty prerelease identifiers
NUMBER='(0|[1-9][0-9]*)'
PRERELEASE_ID='(0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)'
SEMVER="^${NUMBER}\.${NUMBER}\.${NUMBER}(-${PRERELEASE_ID}(\.${PRERELEASE_ID})*)?$"
if [[ ! "$VERSION" =~ $SEMVER ]]; then
    echo "Error: version \"$VERSION\" in tag \"$TAG\" is not valid semver (expected e.g. 1.2.3 or 1.2.3-rc.1)" >&2
    exit 1
fi

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NAME=$(node --eval "console.log(require(process.argv[1]).name)" "$REPO_ROOT/$DIR/package.json")

if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
    {
        echo "package=$PACKAGE"
        echo "dir=$DIR"
        echo "name=$NAME"
        echo "version=$VERSION"
    } >> "$GITHUB_OUTPUT"
fi

echo "Package: $PACKAGE"
echo "Directory: $DIR"
echo "Name: $NAME"
echo "Version: $VERSION"
