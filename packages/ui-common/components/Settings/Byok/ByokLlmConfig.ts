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

import {getApiKey, LLM_PROVIDER_DEFINITIONS, LLM_PROVIDERS, LLMProvider} from "../../../state/Settings"
import {BYOK} from "../../MultiAgentAccelerator/Schema/SlyData"
import {ApiEndpointsMap, ApiKeysMap} from "./useByokKeyManager"

/**
 * The llm_config fields a network has to take for a provider's key to be sent.
 * @param provider The LLM provider
 * @returns The key field, plus the base URL field for a router, since without it neuro-san would send the router's key
 * to the provider whose API the router speaks
 */
const getRequiredFields = (provider: LLMProvider): readonly string[] => {
    const definition = LLM_PROVIDER_DEFINITIONS[provider]
    return definition.kind === "router" ? [definition.keyField, definition.baseUrlField] : [definition.keyField]
}

/**
 * Given a network's sly_data schema, returns the LLM providers the network takes BYOK keys for.
 * @param slyDataSchema The network's sly_data_schema, if any. Its `llm_config` property lists the BYOK fields.
 * @returns The LLM providers the network takes keys for. Empty if the network doesn't require `llm_config`.
 * @note Semantics are "oneOf": a key must be supplied for at least one of the providers.
 */
export const getSupportedLlmProviders = (slyDataSchema: unknown): ReadonlySet<LLMProvider> => {
    const parsed = BYOK.safeParse(slyDataSchema)
    if (!parsed.success) {
        return new Set()
    }

    // The llm_config fields the network takes, like ["openai_api_key", "openai_api_base", "anthropic_api_key"]
    const fields = Object.keys(parsed.data.properties?.llm_config?.properties ?? {})

    return new Set(
        LLM_PROVIDERS.filter((provider) => getRequiredFields(provider).every((field) => fields.includes(field)))
    )
}

/**
 * Whether the network takes BYOK keys and the user hasn't saved a key for any of them.
 * @param supportedProviders The LLM providers the network takes keys for
 * @param apiKeys The saved API keys
 * @returns True if the user needs to save a key before using the network
 */
export const isMissingApiKey = (supportedProviders: ReadonlySet<LLMProvider>, apiKeys: ApiKeysMap): boolean =>
    supportedProviders.size > 0 && ![...supportedProviders].some((provider) => getApiKey(apiKeys, provider))

/**
 * Builds the `llm_config` sly_data to send with each request, from the keys the user saved for the providers the
 * network takes.
 * @param supportedProviders The LLM providers the network takes keys for
 * @param apiKeys The saved API keys
 * @param apiEndpoints The saved endpoint URLs, like the LLM Router's base URL
 * @returns The `llm_config` fields, like {openai_api_key: "<router key>", openai_api_base: "<router URL>"}
 */
export const buildLlmConfig = (
    supportedProviders: ReadonlySet<LLMProvider>,
    apiKeys: ApiKeysMap,
    apiEndpoints: ApiEndpointsMap
): Record<string, string> => {
    const savedProviders = [...supportedProviders].filter((provider) => getApiKey(apiKeys, provider))

    return Object.fromEntries(
        savedProviders.flatMap((provider): [string, string][] => {
            const definition = LLM_PROVIDER_DEFINITIONS[provider]
            const key = getApiKey(apiKeys, provider)
            if (definition.kind === "direct") {
                return [[definition.keyField, key]]
            }
            const baseUrl = apiEndpoints[provider]
            // A router sends nothing when the provider it shares a key field with has a key, or without its base URL,
            // since neuro-san would then send the router's key to that provider
            return savedProviders.includes(definition.yieldsTo) || !baseUrl
                ? []
                : [
                      [definition.keyField, key],
                      [definition.baseUrlField, baseUrl],
                  ]
        })
    )
}
