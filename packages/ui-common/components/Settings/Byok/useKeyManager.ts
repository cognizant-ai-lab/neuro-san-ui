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

import AltRouteIcon from "@mui/icons-material/AltRoute"
import {useColorScheme, useTheme} from "@mui/material/styles"
import {useCallback, useEffect, useMemo, useRef, useState} from "react"

import {
    isAnthropicKeyValid,
    isGoogleKeyValid,
    isKeyValidationFailure,
    isOpenAIKeyValid,
    KeyValidationFailure,
    KeyValidationResult,
} from "../../../controller/llm/Providers"
import {
    API_KEYS_TTL_MS,
    getApiKey,
    isLlmRouter,
    LLM_PROVIDER_DEFINITIONS,
    LLMProvider,
    useSettingsStore,
} from "../../../state/Settings"
import {isDarkMode} from "../../../Theme/Theme"
import {useCheckmarkFade} from "../FadingCheckmark"
import {KeyFailure} from "./ErrorBanner"
import {ProviderLogo} from "./KeyInput"

type CheckmarkFade = ReturnType<typeof useCheckmarkFade>
export type ApiKeysMap = Parameters<typeof getApiKey>[0]
export type ApiEndpointsMap = ReturnType<typeof useSettingsStore.getState>["settings"]["apiEndpoints"]

/**
 * Saves an API key, plus its endpoint URL for providers that have one. Tests the key first unless `allowUnverified`.
 */
export type PersistKey = (
    vendor: LLMProvider,
    key: string,
    endpoint: string,
    checkmark: CheckmarkFade,
    now: number,
    allowUnverified?: boolean
) => Promise<boolean>

interface LLMProviderDefinition {
    readonly endpointTooltip?: string
    readonly getLogo: (darkMode: boolean) => ProviderLogo
    readonly idSuffix: string
    readonly onTest: (key: string, endpoint?: string) => Promise<KeyValidationResult>
    readonly placeholder: string
    readonly tooltip: string
    readonly vendor: LLMProvider
}

const PROVIDER_DEFINITIONS: readonly LLMProviderDefinition[] = [
    {
        getLogo: (darkMode) => (darkMode ? "/OpenAI-white.png" : "/OpenAI-black.png"),
        idSuffix: "openai",
        onTest: isOpenAIKeyValid,
        placeholder: "sk-...",
        tooltip: "API key for OpenAI.",
        vendor: "OpenAI",
    },
    {
        getLogo: () => "/claude.png",
        idSuffix: "anthropic",
        onTest: isAnthropicKeyValid,
        placeholder: "sk-ant-...",
        tooltip: "API key for Anthropic.",
        vendor: "Anthropic",
    },
    {
        getLogo: () => "/gemini.svg",
        idSuffix: "google",
        onTest: isGoogleKeyValid,
        placeholder: "AQ....",
        tooltip: "API key for Google.",
        vendor: "Google",
    },
    {
        getLogo: () => AltRouteIcon,
        idSuffix: "llm-router",
        onTest: isOpenAIKeyValid,
        placeholder: "sk-...",
        endpointTooltip: "Base URL of the LLM router, ending in the API version, like /v1.",
        tooltip:
            "API key for an LLM router that uses the OpenAI API format, such as LiteLLM, OpenRouter, or Otari. " +
            "If an OpenAI key is also saved, the OpenAI key is used.",
        vendor: "LLM Router",
    },
]

export interface ProviderItem {
    /** Checkmark fade controller for save indicator. */
    readonly checkmark: CheckmarkFade
    /** Text shown when hovering the endpoint URL's info icon. */
    readonly endpointTooltip?: string
    /** Whether the provider has an endpoint URL, saved with its key. */
    readonly hasEndpoint: boolean
    /** Unique DOM ID suffix for the provider. */
    readonly idSuffix: string
    /** Provider logo asset URL, or an icon. */
    readonly logo: ProviderLogo
    /** Test handler for validating keys, against the endpoint URL when one is given. */
    readonly onTest: (key: string, endpoint?: string) => Promise<KeyValidationResult>
    /** Input placeholder text. */
    readonly placeholder: string
    /** Text shown when hovering the info icon. */
    readonly tooltip: string
    /** LLM provider identifier. */
    readonly vendor: LLMProvider
}

export interface UseKeyManagerProps {
    /** Callback invoked when the parent dialog closes. */
    readonly onClose?: () => void
    /** Optional filter for supported providers. */
    readonly supportedProviders?: ReadonlySet<LLMProvider>
}

export interface UseKeyManagerReturn {
    /** Active provider input configurations. */
    readonly activeConfigs: readonly ProviderItem[]
    /** Persisted endpoint URLs from settings store. */
    readonly apiEndpoints: ApiEndpointsMap
    /** Persisted API keys from settings store. */
    readonly apiKeys: ApiKeysMap | undefined
    /** Handler for closing the dialog, prompting confirmation if unsaved edits exist. */
    readonly handleClose: () => void
    /** Handler for discarding unsaved changes and closing the dialog. */
    readonly clearDrafts: () => void
    readonly handleDiscard: () => void
    /** Handler for updating draft endpoint URLs when inputs change. */
    readonly handleEndpointChange: (vendor: LLMProvider, value: string) => void
    /** Handler for updating validation failure results for a vendor. */
    readonly handleKeyResultChange: (vendor: LLMProvider, result: KeyValidationFailure | null) => void
    /** Handler for saving all unsaved changes and closing the dialog. */
    readonly handleSave: () => Promise<void>
    /** Handler for updating draft key values when inputs change. */
    readonly handleValueChange: (vendor: LLMProvider, value: string) => void
    /** Current validation failures for active providers. */
    readonly keyFailures: readonly KeyFailure[]
    /** Persists a single API key, and its endpoint URL, to settings store. */
    readonly persistKey: PersistKey
    /** Whether the unsaved changes confirmation modal is currently visible. */
    readonly showUnsavedChangesModal: boolean
}

/**
 * Custom hook managing the state, validation, and lifecycle for Bring Your Own Key (BYOK) inputs.
 * Tracks unsaved drafts and prompts before closing when unpersisted changes exist.
 *
 * @param props Hook options
 * @param props.onClose Callback invoked when the parent dialog closes
 * @param props.supportedProviders Optional filter for supported providers
 * @return State and callbacks for managing BYOK inputs and confirmation modal
 */
export const useKeyManager = ({onClose, supportedProviders}: UseKeyManagerProps): UseKeyManagerReturn => {
    const theme = useTheme()
    const {mode, systemMode} = useColorScheme()
    const openAIKeyCheckmark = useCheckmarkFade()
    const anthropicKeyCheckmark = useCheckmarkFade()
    const googleCheckmark = useCheckmarkFade()
    const llmRouterCheckmark = useCheckmarkFade()

    const apiKeys = useSettingsStore((state) => state.settings.apiKeys)
    const apiEndpoints = useSettingsStore((state) => state.settings.apiEndpoints)
    const updateSettings = useSettingsStore((state) => state.updateSettings)

    const [keyTestResults, setKeyTestResults] = useState<Partial<Record<LLMProvider, KeyFailure | null>>>({})
    const currentDraftsRef = useRef<Record<string, string>>({})
    const currentEndpointDraftsRef = useRef<Record<string, string>>({})
    const savingKeysRef = useRef(
        new Map<LLMProvider, {endpoint: string; id: symbol; key: string; result: Promise<boolean>}>()
    )
    const [draftKeys, setDraftKeys] = useState<Record<string, string>>({})
    const [draftEndpoints, setDraftEndpoints] = useState<Record<string, string>>({})
    const [showUnsavedChangesModal, setShowUnsavedChangesModal] = useState<boolean>(false)

    useEffect(
        () => () => {
            // Invalidate pending validation so it cannot save a key after this dialog unmounts.
            savingKeysRef.current.clear()
            currentDraftsRef.current = {}
            currentEndpointDraftsRef.current = {}
        },
        []
    )

    const checkmarks = useMemo(
        (): Record<LLMProvider, CheckmarkFade> => ({
            Anthropic: anthropicKeyCheckmark,
            OpenAI: openAIKeyCheckmark,
            Google: googleCheckmark,
            "LLM Router": llmRouterCheckmark,
        }),
        [anthropicKeyCheckmark, googleCheckmark, llmRouterCheckmark, openAIKeyCheckmark]
    )

    const darkMode = isDarkMode(mode ?? theme.palette.mode, systemMode)

    const providerItems: readonly ProviderItem[] = useMemo(
        () =>
            PROVIDER_DEFINITIONS.map((def) => ({
                checkmark: checkmarks[def.vendor],
                endpointTooltip: def.endpointTooltip,
                hasEndpoint: isLlmRouter(def.vendor),
                idSuffix: def.idSuffix,
                logo: def.getLogo(darkMode),
                onTest: def.onTest,
                placeholder: def.placeholder,
                tooltip: def.tooltip,
                vendor: def.vendor,
            })),
        [checkmarks, darkMode]
    )

    const activeConfigs = useMemo(() => {
        const shown = supportedProviders ? providerItems.filter((c) => supportedProviders.has(c.vendor)) : providerItems
        // A provider that a shown router yields to says so in its info icon
        return shown.map((item) => {
            const router = shown.find(({vendor}) => {
                const definition = LLM_PROVIDER_DEFINITIONS[vendor]
                return definition.kind === "router" && definition.yieldsTo === item.vendor
            })
            return router
                ? {...item, tooltip: `${item.tooltip} Used instead of an ${router.vendor} key when both are saved.`}
                : item
        })
    }, [providerItems, supportedProviders])

    const persistKey: PersistKey = useCallback(
        async (vendor, key, endpoint, checkmark, now, allowUnverified = false) => {
            // A router key is never tested or saved without its URL
            if (key && isLlmRouter(vendor) && !endpoint) {
                return false
            }
            const id = Symbol("BYOK save")
            const isCurrentDraft = () =>
                currentDraftsRef.current[vendor] === key &&
                (!isLlmRouter(vendor) || currentEndpointDraftsRef.current[vendor] === endpoint)
            const save = async (): Promise<boolean> => {
                if (key && !allowUnverified) {
                    const result = await PROVIDER_DEFINITIONS.find((def) => def.vendor === vendor).onTest(key, endpoint)
                    // An edit or discard while testing invalidates this save.
                    if (savingKeysRef.current.get(vendor)?.id !== id || !isCurrentDraft()) {
                        return false
                    }
                    setKeyTestResults((prev) => ({
                        ...prev,
                        [vendor]: isKeyValidationFailure(result) ? {vendor, result, canSaveUnverified: true} : null,
                    }))
                    if (!result.ok) {
                        return false
                    }
                }
                updateSettings({
                    apiKeys: {
                        [vendor]: {
                            value: key,
                            expiresAt: key ? now + API_KEYS_TTL_MS : 0,
                        },
                    },
                    // Forgetting a key keeps its endpoint URL, like other settings
                    ...(key && isLlmRouter(vendor) ? {apiEndpoints: {[vendor]: endpoint}} : {}),
                })
                const {[vendor]: _savedDraft, ...remainingDrafts} = currentDraftsRef.current
                currentDraftsRef.current = remainingDrafts
                const {[vendor]: _savedEndpoint, ...remainingEndpointDrafts} = currentEndpointDraftsRef.current
                currentEndpointDraftsRef.current = remainingEndpointDrafts
                checkmark.trigger()
                setDraftKeys((prev) => {
                    const {[vendor]: _, ...rest} = prev
                    return rest
                })
                setDraftEndpoints((prev) => {
                    const {[vendor]: _, ...rest} = prev
                    return rest
                })
                return true
            }

            if (!key) {
                savingKeysRef.current.delete(vendor)
                return save()
            }

            const existing = savingKeysRef.current.get(vendor)
            if (existing?.key === key && existing.endpoint === endpoint) {
                return existing.result
            }

            const canSaveUnverified = keyTestResults[vendor]?.canSaveUnverified && isCurrentDraft()
            if (existing || (allowUnverified && !canSaveUnverified)) {
                return false
            }

            const pending = {endpoint, id, key, result: Promise.resolve().then(save)}
            savingKeysRef.current.set(vendor, pending)
            try {
                return await pending.result
            } finally {
                if (savingKeysRef.current.get(vendor) === pending) {
                    savingKeysRef.current.delete(vendor)
                }
            }
        },
        [keyTestResults, updateSettings]
    )

    const handleValueChange = useCallback((vendor: LLMProvider, value: string) => {
        currentDraftsRef.current[vendor] = value
        setDraftKeys((prev) => ({...prev, [vendor]: value}))
    }, [])

    const handleEndpointChange = useCallback((vendor: LLMProvider, value: string) => {
        currentEndpointDraftsRef.current[vendor] = value
        setDraftEndpoints((prev) => ({...prev, [vendor]: value}))
    }, [])

    const handleKeyResultChange = useCallback((vendor: LLMProvider, result: KeyValidationFailure | null) => {
        setKeyTestResults((prev) => ({
            ...prev,
            [vendor]: result ? {result, vendor} : null,
        }))
    }, [])

    const keyFailures: readonly KeyFailure[] = useMemo(
        () =>
            activeConfigs.flatMap(({vendor}) => {
                const failure = keyTestResults[vendor]
                return failure ? [failure] : []
            }),
        [activeConfigs, keyTestResults]
    )

    const getUnsavedRows = useCallback(
        () =>
            activeConfigs.filter(({vendor}) => {
                const key = draftKeys[vendor]
                const endpoint = draftEndpoints[vendor]
                const keyChanged = key !== undefined && key !== (getApiKey(apiKeys, vendor) ?? "")
                // An endpoint URL is only saved with a key
                const endpointChanged =
                    isLlmRouter(vendor) &&
                    Boolean(key) &&
                    endpoint !== undefined &&
                    endpoint !== (apiEndpoints[vendor] ?? "")
                return keyChanged || endpointChanged
            }),
        [activeConfigs, apiEndpoints, apiKeys, draftEndpoints, draftKeys]
    )

    const clearDrafts = useCallback(() => {
        savingKeysRef.current.clear()
        setKeyTestResults({})
        currentDraftsRef.current = {}
        currentEndpointDraftsRef.current = {}
        setDraftKeys({})
        setDraftEndpoints({})
        setShowUnsavedChangesModal(false)
    }, [])

    const handleDiscard = useCallback(() => {
        clearDrafts()
        onClose?.()
    }, [clearDrafts, onClose])

    const handleClose = useCallback(() => {
        if (getUnsavedRows().length > 0) {
            setShowUnsavedChangesModal(true)
        } else {
            onClose?.()
        }
    }, [getUnsavedRows, onClose])

    const handleSave = useCallback(async () => {
        const now = Date.now()
        const drafts = getUnsavedRows().map(({checkmark, vendor}) => ({
            checkmark,
            endpoint: draftEndpoints[vendor] ?? "",
            key: draftKeys[vendor],
            vendor,
        }))
        setShowUnsavedChangesModal(false)
        const saved = await Promise.all(
            drafts.map(({checkmark, endpoint, key, vendor}) => persistKey(vendor, key, endpoint, checkmark, now))
        )
        const {settings} = useSettingsStore.getState()
        const isSaved = (draft: string | undefined, savedValue: string | undefined) =>
            draft === undefined || draft === savedValue
        if (
            saved.every(Boolean) &&
            activeConfigs.every(
                ({vendor}) =>
                    isSaved(currentDraftsRef.current[vendor], getApiKey(settings.apiKeys, vendor) ?? "") &&
                    (!isLlmRouter(vendor) ||
                        !getApiKey(settings.apiKeys, vendor) ||
                        isSaved(currentEndpointDraftsRef.current[vendor], settings.apiEndpoints[vendor]))
            )
        ) {
            setDraftKeys({})
            setDraftEndpoints({})
            onClose?.()
        }
    }, [activeConfigs, getUnsavedRows, draftEndpoints, draftKeys, persistKey, onClose])

    return {
        activeConfigs,
        apiEndpoints,
        apiKeys,
        handleClose,
        clearDrafts,
        handleDiscard,
        handleEndpointChange,
        handleKeyResultChange,
        handleSave,
        handleValueChange,
        keyFailures,
        persistKey,
        showUnsavedChangesModal,
    }
}
