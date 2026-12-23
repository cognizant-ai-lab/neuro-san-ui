/*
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
*/

import * as z from "zod"

import {withStrictMocks} from "../../../../../../__tests__/common/strictMocks"
import {BYOK} from "../../../../components/MultiAgentAccelerator/Schema/SlyData"
import {
    buildLlmConfig,
    getSupportedLlmProviders,
    isMissingApiKey,
} from "../../../../components/Settings/Byok/ByokLlmConfig"
import {LLM_PROVIDER_DEFINITIONS, LLMProvider} from "../../../../state/Settings"

const ROUTER_URL = "https://router.example.com/v1"

// A sly_data_schema that requires llm_config with the given fields, plus any other required keys
const byokSchema = (fields: readonly string[], required: readonly string[] = ["llm_config"]): z.infer<typeof BYOK> => ({
    properties: {
        llm_config: {
            properties: Object.fromEntries(fields.map((field) => [field, {type: "string"}])),
            type: "object",
        },
        running_cost: {type: "float"},
    },
    required: [...required],
    type: "object",
})

// Saved keys for the given providers. Each key is "<provider> key", like "OpenAI key".
const savedKeys = (providers: readonly LLMProvider[]) =>
    Object.fromEntries(
        providers.map((provider) => [provider, {expiresAt: Number.MAX_SAFE_INTEGER, value: `${provider} key`}])
    )

describe("ByokLlmConfig", () => {
    withStrictMocks()

    describe("getSupportedLlmProviders", () => {
        interface SupportedCase {
            readonly case: string
            readonly schema: unknown
            readonly expected: readonly LLMProvider[]
        }

        it.each<SupportedCase>([
            {
                case: "a network that takes OpenAI and Anthropic keys",
                schema: byokSchema([
                    LLM_PROVIDER_DEFINITIONS.OpenAI.keyField,
                    LLM_PROVIDER_DEFINITIONS.Anthropic.keyField,
                ]),
                expected: ["OpenAI", "Anthropic"],
            },
            {
                case: "a network that also requires other sly_data keys",
                schema: byokSchema([LLM_PROVIDER_DEFINITIONS.Google.keyField], ["llm_config", "running_cost"]),
                expected: ["Google"],
            },
            {
                case: "a network that takes an OpenAI key and a base URL",
                schema: byokSchema([
                    LLM_PROVIDER_DEFINITIONS.OpenAI.keyField,
                    LLM_PROVIDER_DEFINITIONS["LLM Router"].baseUrlField,
                ]),
                expected: ["OpenAI", "LLM Router"],
            },
            {
                case: "a network that doesn't require llm_config",
                schema: byokSchema([LLM_PROVIDER_DEFINITIONS.OpenAI.keyField], ["running_cost"]),
                expected: [],
            },
            {
                case: "a network that requires nothing",
                schema: {properties: byokSchema([LLM_PROVIDER_DEFINITIONS.OpenAI.keyField]).properties, type: "object"},
                expected: [],
            },
            {case: "a network with no schema", schema: undefined, expected: []},
            {case: "an unusable schema", schema: 42, expected: []},
        ])("supports the right providers for $case", ({expected, schema}) => {
            expect([...getSupportedLlmProviders(schema)]).toStrictEqual(expected)
        })
    })

    describe("isMissingApiKey", () => {
        interface MissingKeyCase {
            readonly case: string
            readonly saved: readonly LLMProvider[]
            readonly expected: boolean
        }

        it.each<MissingKeyCase>([
            {case: "no key is saved for any supported provider", saved: [], expected: true},
            {case: "a key is saved for one supported provider", saved: ["Anthropic"], expected: false},
            {case: "only a key for an unsupported provider is saved", saved: ["Google"], expected: true},
        ])("says a key is missing: $expected, when $case", ({expected, saved}) => {
            expect(isMissingApiKey(new Set<LLMProvider>(["OpenAI", "Anthropic"]), savedKeys(saved))).toBe(expected)
        })

        it("never says a key is missing for a network that takes no keys", () => {
            expect(isMissingApiKey(new Set(), savedKeys([]))).toBe(false)
        })
    })

    describe("buildLlmConfig", () => {
        interface LlmConfigCase {
            readonly case: string
            readonly supported: readonly LLMProvider[]
            readonly saved: readonly LLMProvider[]
            readonly routerUrl?: string
            readonly expected: Record<string, string>
        }

        it.each<LlmConfigCase>([
            {
                case: "a router key is saved",
                supported: ["OpenAI", "LLM Router"],
                saved: ["LLM Router"],
                routerUrl: ROUTER_URL,
                expected: {
                    [LLM_PROVIDER_DEFINITIONS["LLM Router"].keyField]: "LLM Router key",
                    [LLM_PROVIDER_DEFINITIONS["LLM Router"].baseUrlField]: ROUTER_URL,
                },
            },
            {
                case: "OpenAI and router keys are both saved",
                supported: ["OpenAI", "LLM Router"],
                saved: ["OpenAI", "LLM Router"],
                routerUrl: ROUTER_URL,
                expected: {[LLM_PROVIDER_DEFINITIONS.OpenAI.keyField]: "OpenAI key"},
            },
            {
                case: "a router key is saved without its URL",
                supported: ["OpenAI", "LLM Router"],
                saved: ["LLM Router"],
                expected: {},
            },
            {
                case: "keys are saved for providers the network doesn't take",
                supported: ["Anthropic"],
                saved: ["Anthropic", "Google"],
                expected: {[LLM_PROVIDER_DEFINITIONS.Anthropic.keyField]: "Anthropic key"},
            },
        ])("sends the right llm_config when $case", ({expected, routerUrl, saved, supported}) => {
            expect(buildLlmConfig(new Set(supported), savedKeys(saved), {"LLM Router": routerUrl})).toStrictEqual(
                expected
            )
        })
    })
})
