#!/usr/bin/env bash

#  Copyright 2025 Cognizant Technology Solutions Corp, www.cognizant.com.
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

# This script generates types for the web-based Neuro-san API based on an OpenAPI spec.
#
# See https://www.gnu.org/software/bash/manual/html_node/The-Set-Builtin.html for what these do
set -o errexit
set -o errtrace
set -o nounset
set -o pipefail

# Use this version to obtain the types from the Neuro-san library.
NEURO_SAN_VERSION=0.7.30

# Where the OpenAPI spec is located within the Neuro-san release source archive.
SPEC_PATH_IN_ARCHIVE="neuro-san-${NEURO_SAN_VERSION}/neuro_san/api/grpc/agent_service.json"

# Create a temporary working directory and ensure it is cleaned up on exit.
WORK_DIR="$(mktemp -d)"
trap 'rm -rf "${WORK_DIR}"' EXIT

# Download the release source archive and extract only the OpenAPI spec from it.
curl --fail --silent --show-error --location \
  --output "${WORK_DIR}/neuro-san.tar.gz" \
  "https://github.com/cognizant-ai-lab/neuro-san/archive/refs/tags/${NEURO_SAN_VERSION}.tar.gz"
tar --extract --gzip --file="${WORK_DIR}/neuro-san.tar.gz" --directory="${WORK_DIR}" "${SPEC_PATH_IN_ARCHIVE}"

# Generate TypeScript types from the OpenAPI spec using the openapi-typescript package. It is installed in the
# openapi-codegen workspace, which runs commands from its own directory, so the output path must be absolute.
yarn workspace @cognizant-ai-lab/openapi-codegen openapi-typescript "${WORK_DIR}/${SPEC_PATH_IN_ARCHIVE}" \
  --enum \
  --immutable \
  --make-paths-enum \
  --empty-objects-unknown \
  --root-types \
  --root-types-no-schema-prefix \
  --output "$(pwd)/generated/neuro-san/NeuroSanClient.ts" 
