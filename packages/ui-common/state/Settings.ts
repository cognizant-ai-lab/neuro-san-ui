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
import {merge} from "lodash-es"
import {create} from "zustand"
import {persist} from "zustand/middleware"

import {PALETTES} from "../Theme/Palettes"

//#region Interfaces and Types

/**
 * A utility type that makes all properties in T deeply optional, since TypeScript's built-in Partial<T>
 * only makes the top-level properties optional.
 *
 * We use it in conjunction with `lodash.merge` to allow partial updates to nested settings objects. TypeScript doesn't
 * know that `lodash.merge` will fill in the missing properties at runtime, so we need this shim to avoid type errors.
 */
type DeepPartial<T> = {
    [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P]
}

// "LLM Router" is an LLM router that uses the OpenAI API format, such as LiteLLM or OpenRouter
export const LLM_PROVIDERS = ["OpenAI", "Anthropic", "Google", "LLM Router"] as const

export type LLMProvider = (typeof LLM_PROVIDERS)[number]

export type LogoSource = "none" | "generic" | "auto"

// Type representing the API key field name for a given LLM provider, derived from the mapping above.
// Not to be confused: API "key" vs. the "key" in the map.
export type ByokKeyField = (typeof LLM_PROVIDER_API_KEY_FIELD)[LLMProvider]

interface ApiKeyEntry {
    readonly value: string
    readonly expiresAt: number
}

type ApiKeys = Partial<Record<LLMProvider, ApiKeyEntry>>

// Endpoint URLs, for providers that have one
type ApiEndpoints = Partial<Record<LLMProvider, string>>

export type PaletteKey = keyof typeof PALETTES | "brand"

export type Layout = "radial" | "linear"

export type GraphColoringOption = "depth" | "heatmap"

/**
 * User preference settings
 */
interface Settings {
    readonly appearance: {
        readonly agentIconColor: string
        readonly agentNodeColor: string
        readonly autoAgentIconColor: boolean
        readonly graphColoringOption: GraphColoringOption
        readonly layout: Layout
        readonly plasmaColor: string
        readonly rangePalette: PaletteKey
        readonly showRadialGuides: boolean
        readonly showThoughtBubbles: boolean
        readonly useNativeNames: boolean
    }
    readonly branding: {
        readonly customer: string | null
        readonly primary: string | null
        readonly secondary: string | null
        readonly background: string | null
        readonly rangePalette: string[] | null
        readonly iconSuggestion: string | null
        readonly logoSource: LogoSource
    }
    readonly behavior: {
        readonly enableZenMode: boolean
    }
    readonly apiKeys: ApiKeys
    readonly apiEndpoints: ApiEndpoints
    readonly externalServices: {
        neuroSanUrl: string | null
    }
    readonly publish: {
        /** Publish server that networks are published to. Overrides the default from the environment when set. */
        readonly serverUrl: string | null
        /** Sent as org_name with every publish. Required to publish. */
        readonly orgName: string | null
    }
}

/**
 * Zustand state store for user preferences/Settings
 */
interface SettingsStore {
    readonly settings: Settings
    readonly updateSettings: (updates: DeepPartial<Settings>) => void
    readonly resetSettings: () => void
}

//#endregion Interfaces and Types

//#region Constants

// Mapping of LLM providers to their corresponding API key field names in the settings store.
export const LLM_PROVIDER_API_KEY_FIELD = {
    OpenAI: "openai_api_key",
    Anthropic: "anthropic_api_key",
    Google: "google_api_key",
    // The router and OpenAI keys both go in `openai_api_key`, and a request to neuro-san can only have one, so only
    // let the user save one of them.
    "LLM Router": "openai_api_key",
} as const satisfies Record<LLMProvider, string>

// Which LLM providers need a base URL, and the sly_data field it's sent in. Only the LLM Router has one right now.
export const LLM_PROVIDER_ENDPOINT_FIELD = {
    "LLM Router": "openai_api_base",
} as const satisfies Partial<Record<LLMProvider, string>>

/**
 * Returns the sly_data field a provider's endpoint URL is sent in, or `undefined` if the provider has no endpoint URL.
 */
export const getEndpointField = (provider: LLMProvider): string | undefined => {
    const endpointFields: Partial<Record<LLMProvider, string>> = LLM_PROVIDER_ENDPOINT_FIELD
    return endpointFields[provider]
}

/**
 * Default settings, used on first load and on reset
 */
export const DEFAULT_SETTINGS: Settings = {
    appearance: {
        // CSS variables don't work here: these values feed <input type="color"> and canvas drawing.
        agentIconColor: "#FFFFFF",
        agentNodeColor: "#9D7BFF",
        autoAgentIconColor: true,
        graphColoringOption: "depth",
        layout: "radial",
        plasmaColor: "#9D7BFF",
        rangePalette: "sheen",
        showRadialGuides: true,
        showThoughtBubbles: true,
        useNativeNames: false,
    },
    branding: {
        background: null,
        customer: null,
        iconSuggestion: null,
        logoSource: "none",
        primary: null,
        rangePalette: null,
        secondary: null,
    },
    behavior: {
        enableZenMode: true,
    },
    apiKeys: {},
    apiEndpoints: {},
    externalServices: {
        neuroSanUrl: null,
    },
    publish: {
        serverUrl: null,
        orgName: null,
    },
}

// Appearance defaults from before the "sheen" reskin. Persisted values still equal to these were never customized by
// the user, so they are upgraded to the new defaults on rehydration.
export const LEGACY_APPEARANCE_DEFAULTS: Partial<Settings["appearance"]> = {
    agentIconColor: "black",
    agentNodeColor: "#2db81f",
    plasmaColor: "#2db81f",
    rangePalette: "blue",
}

// Name for key where main app settings are saved
export const APP_SETTINGS_STORAGE_KEY = "app-settings"

// Name for key where API keys are saved in sessionStorage.
// Version of the persisted settings shape. Bump it (and handle the old version in `migrate`) for one-off upgrades.
// 0: pre-reskin, 1: reskin (legacy appearance defaults dropped)
const SETTINGS_STORAGE_VERSION = 1

export const SESSION_API_KEYS_STORAGE_KEY = "app-settings-api-keys"

// TTL for API keys in sessionStorage. After this time, the keys will be cleared from sessionStorage.
// This is a backstop for cases where users rarely close their browser or tabs
export const API_KEYS_TTL_MS = 7 * 24 * 60 * 60 * 1000

//#endregion Constants

const hasPersistedSettings = (state: unknown): state is {settings: DeepPartial<Settings>} =>
    typeof state === "object" &&
    state !== null &&
    "settings" in state &&
    typeof state.settings === "object" &&
    state.settings !== null

/**
 * Drops persisted appearance values that still match the pre-reskin defaults, so the new defaults apply.
 * Values the user explicitly changed are kept. Runs once, when migrating settings saved before the reskin (version 0),
 * so legacy values chosen afterwards are left alone.
 */
const upgradeLegacyAppearance = (settings: DeepPartial<Settings>): DeepPartial<Settings> => {
    if (!settings.appearance) {
        return settings
    }
    const appearance = Object.fromEntries(
        Object.entries(settings.appearance).filter(
            ([key, value]) => LEGACY_APPEARANCE_DEFAULTS[key as keyof Settings["appearance"]] !== value
        )
    )
    return {...settings, appearance}
}

/**
 * Purges any persisted API keys from localStorage. This cleans up from previous versions of the code.
 * Once we are "reasonably sure" that no users are on old versions, we can remove this function.
 */
const purgePersistedApiKeys = () => {
    const persisted = JSON.parse(localStorage.getItem(APP_SETTINGS_STORAGE_KEY) ?? "{}")

    if (persisted.state?.settings) {
        delete persisted.state.settings.apiKeys
        localStorage.setItem(APP_SETTINGS_STORAGE_KEY, JSON.stringify(persisted))
    }
}

/**
 * Function to determine if an API key entry is valid (i.e., exists and is not expired).
 * @param entry The API key entry to validate
 * @returns True if the entry exists and is not expired, false otherwise
 */
const isApiKeyValid = (entry?: ApiKeyEntry): boolean => Boolean(entry) && entry.expiresAt > Date.now()

/**
 * Returns the API key for the given provider if it exists and is not expired, otherwise returns undefined.
 * This helper should be used to retrieve API keys from the settings store, rather than accessing the store directly,
 * to ensure that expired keys are not returned.
 * @param apiKeys Set of API keys stored in the settings store
 * @param provider The LLM provider for which to retrieve the API key
 */
export const getApiKey = (apiKeys: ApiKeys, provider: LLMProvider) => {
    const entry = apiKeys[provider]

    return isApiKeyValid(entry) ? entry.value : undefined
}

/**
 * Returns the saved endpoint URL for a provider, or "" if none is saved.
 */
export const getEndpoint = (apiEndpoints: ApiEndpoints, provider: LLMProvider): string => apiEndpoints[provider] ?? ""

/**
 * The hook that lets apps use the store
 */
export const useSettingsStore = create<SettingsStore>()(
    persist(
        (set) => ({
            settings: DEFAULT_SETTINGS,
            updateSettings: (updates) =>
                set((state) => {
                    const nextSettings = merge({}, state.settings, updates)

                    // Side effect: persist API keys in sessionStorage, unlike other Settings items which are persisted
                    // to localStorage (zustand default)
                    // Timestamp the API keys so we can purge them after a TTL.
                    if (updates.apiKeys) {
                        sessionStorage.setItem(SESSION_API_KEYS_STORAGE_KEY, JSON.stringify(nextSettings.apiKeys))
                    }

                    return {
                        settings: nextSettings,
                    }
                }),
            resetSettings: () => {
                sessionStorage.removeItem(SESSION_API_KEYS_STORAGE_KEY)
                set({settings: DEFAULT_SETTINGS})
            },
        }),
        {
            name: APP_SETTINGS_STORAGE_KEY,
            version: SETTINGS_STORAGE_VERSION,

            // One-off upgrades of settings persisted by older versions of the app. The migrated state is written back
            // with the current version, so this doesn't run again.
            migrate: (persistedState, version) =>
                version < 1 && hasPersistedSettings(persistedState)
                    ? {...persistedState, settings: upgradeLegacyAppearance(persistedState.settings)}
                    : persistedState,

            // We don't want to persist API keys in localStorage, so we remove them before saving the state.
            partialize: (state) => {
                const {apiKeys: _apiKeys, ...settingsWithoutApiKeys} = state.settings

                return {
                    ...state,
                    settings: settingsWithoutApiKeys,
                }
            },

            merge: (persistedState, currentState) => {
                // This is the hook that runs when the store is rehydrated from localStorage.
                // We use it to purge any persisted API keys from previous versions of the code.
                purgePersistedApiKeys()

                // Now we can read the API keys from sessionStorage and filter out any expired keys.
                const storedApiKeys = JSON.parse(
                    sessionStorage.getItem(SESSION_API_KEYS_STORAGE_KEY) ?? "{}"
                ) as ApiKeys

                const sessionApiKeys = Object.fromEntries(
                    Object.entries(storedApiKeys).filter(([, entry]) => isApiKeyValid(entry))
                )

                sessionStorage.setItem(SESSION_API_KEYS_STORAGE_KEY, JSON.stringify(sessionApiKeys))

                const persistedSettings = hasPersistedSettings(persistedState) ? persistedState.settings : {}

                // Merge persisted settings with defaults to fill in any missing fields,
                // then explicitly replace apiKeys with sessionStorage-backed keys.
                return {
                    ...currentState,
                    settings: {
                        ...merge({}, DEFAULT_SETTINGS, persistedSettings),
                        apiKeys: sessionApiKeys,
                    },
                }
            },
        }
    )
)

/**
 * Custom hook to get the current color palette based on user settings.
 * If the user has selected custom branding, it will return the palette for that.
 * Otherwise, it will return one of the predefined palettes from the PALETTES object based on the user's selection.
 *
 * @returns An array of color hex codes representing the current color palette.
 */
export const usePalette = () => {
    const brandPalette = useSettingsStore((state: SettingsStore) => state.settings.branding.rangePalette)
    const paletteKey = useSettingsStore((state: SettingsStore) => state.settings.appearance.rangePalette)

    if (paletteKey === "brand" && brandPalette) {
        return brandPalette
    } else {
        return PALETTES[paletteKey as keyof typeof PALETTES]
    }
}
