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

import {createTheme, ThemeProvider, useColorScheme} from "@mui/material/styles"
import {act, render, screen, waitFor, within} from "@testing-library/react"
import {userEvent, UserEvent} from "@testing-library/user-event"
import {JSX as ReactJSX, useState} from "react"

import {withStrictMocks} from "../../../../../../__tests__/common/strictMocks"
import {mockFetch} from "../../../../../../__tests__/common/TestUtils"
import {Dialog} from "../../../../components/Settings/Byok/Dialog"
import {getApiKey, LLMProvider, useSettingsStore} from "../../../../state/Settings"

// Fading checkmark behavior is covered by FadingCheckmark.test.tsx.
vi.mock("../../../../components/Settings/FadingCheckmark", () => ({
    FadingCheckmark: (): null => null,
    useCheckmarkFade: () => ({show: false, trigger: vi.fn()}),
}))

const TEST_API_KEY = "test-api-key-123"
const ROUTER_ENDPOINT = "https://router.example.com/v1"

const ByokThemeControls = (): ReactJSX.Element => {
    const {mode, setMode} = useColorScheme()
    const [isOpen, setIsOpen] = useState<boolean>(false)
    return (
        <>
            <button
                type="button"
                onClick={() => setMode(mode === "dark" ? "light" : "dark")}
            >
                Toggle theme
            </button>
            <button
                type="button"
                onClick={() => setIsOpen(true)}
            >
                Open API keys
            </button>
            <Dialog
                id="test-byok-theme-dialog"
                isOpen={isOpen}
                onClose={() => setIsOpen(false)}
            />
        </>
    )
}

describe("Dialog", () => {
    withStrictMocks()

    let user: UserEvent
    let originalFetch: typeof global.fetch

    beforeEach(() => {
        useSettingsStore.getState().resetSettings()
        user = userEvent.setup()
        originalFetch = global.fetch
    })

    afterEach(() => {
        global.fetch = originalFetch
    })

    it("renders Dialog with API key inputs", () => {
        render(<Dialog id="test-byok-dialog" />)

        expect(screen.getByText("API Keys")).toBeInTheDocument()
        expect(screen.getByTestId("test-byok-dialog-openai-input")).toBeInTheDocument()
        expect(screen.getByTestId("test-byok-dialog-anthropic-input")).toBeInTheDocument()
    })

    it("shows help while hovering each info icon, including the router's base URL", async () => {
        render(<Dialog id="test-byok-dialog" />)
        // One per provider, plus one for the router's base URL
        const infoIcons = screen.getAllByLabelText("setting information")
        expect(infoIcons).toHaveLength(5)

        for (const infoIcon of infoIcons) {
            await user.hover(infoIcon)
            await screen.findByRole("tooltip")
            await user.unhover(infoIcon)
            await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument())
        }
    })

    it("allows user to input and save API keys", async () => {
        global.fetch = mockFetch({}, true)

        render(
            <Dialog
                id="test-byok-dialog"
                isOpen={true}
            />
        )

        const apiKeyInput = screen.getByTestId("test-byok-dialog-openai-input")
        const inputBox = within(apiKeyInput).getByPlaceholderText("sk-...")

        await user.click(inputBox)
        await user.paste(TEST_API_KEY)

        const saveButton = within(apiKeyInput).getByRole("button", {name: "Save"})
        await user.click(saveButton)

        expect(getApiKey(useSettingsStore.getState().settings.apiKeys, "OpenAI")).toBe(TEST_API_KEY)
    })

    describe("LLM Router", () => {
        interface MissingUrlCase {
            readonly case: string
            /** Leaves the router row with a key but no URL */
            readonly setup: () => Promise<void>
            readonly savedKey: string | undefined
            readonly savedEndpoint: string | undefined
        }

        interface SaveUrlCase {
            readonly path: string
            /** Saves the edited URL */
            readonly save: () => Promise<void>
            /** Whether saving also closes the dialog */
            readonly closes: boolean
        }

        interface ShownUrlCase {
            readonly case: string
            readonly saved: boolean
            /** What the base URL field shows */
            readonly value: string
        }

        const ROUTER_KEY = "router-key"
        const getRouterRow = () => screen.getByTestId("test-byok-dialog-llm-router-input")

        const getRouterUrlInput = () => within(getRouterRow()).getByRole("textbox", {name: "Base URL"})

        const enterRouter = async (key: string, url: string) => {
            const routerRow = getRouterRow()
            const keyInput = within(routerRow).getByPlaceholderText("sk-...")

            await user.click(keyInput)
            await user.paste(key)
            await user.click(getRouterUrlInput())
            await user.paste(url)
        }

        const saveRouter = async (key: string, url: string) => {
            await enterRouter(key, url)
            const saveButton = within(getRouterRow()).getByRole("button", {name: "Save"})
            await user.click(saveButton)
        }

        const storeKey = (provider: LLMProvider) =>
            useSettingsStore.getState().updateSettings({
                ...(provider === "LLM Router" && {apiEndpoints: {"LLM Router": ROUTER_ENDPOINT}}),
                apiKeys: {[provider]: {value: TEST_API_KEY, expiresAt: Date.now() + 60000}},
            })

        it("tests the router key against its URL and saves both", async () => {
            global.fetch = mockFetch({}, true)
            render(<Dialog id="test-byok-dialog" />)

            await saveRouter(ROUTER_KEY, ROUTER_ENDPOINT)

            expect(global.fetch).toHaveBeenCalledWith(`${ROUTER_ENDPOINT}/models`, expect.anything())
            const {settings} = useSettingsStore.getState()
            expect(getApiKey(settings.apiKeys, "LLM Router")).toBe(ROUTER_KEY)
            expect(settings.apiEndpoints["LLM Router"]).toBe(ROUTER_ENDPOINT)
        })

        it("trims spaces but keeps a trailing slash on the router URL when leaving the field", async () => {
            global.fetch = mockFetch({}, true)
            render(<Dialog id="test-byok-dialog" />)

            await saveRouter(ROUTER_KEY, `  ${ROUTER_ENDPOINT}/  `)

            expect(getRouterUrlInput()).toHaveValue(`${ROUTER_ENDPOINT}/`)
            expect(useSettingsStore.getState().settings.apiEndpoints["LLM Router"]).toBe(`${ROUTER_ENDPOINT}/`)
        })

        // A router key with no URL to save it with, set up in each of these ways
        const MISSING_URL_CASES: readonly MissingUrlCase[] = [
            {
                case: "a new router key has no URL",
                setup: async () => {
                    const keyInput = within(getRouterRow()).getByPlaceholderText("sk-...")
                    await user.click(keyInput)
                    await user.paste(ROUTER_KEY)
                },
                savedKey: undefined,
                savedEndpoint: undefined,
            },
            {
                case: "a saved router's URL is cleared",
                setup: async () => {
                    const clearButton = within(getRouterRow()).getByRole("button", {name: "Clear LLM Router base URL"})
                    await user.click(clearButton)
                },
                savedKey: TEST_API_KEY,
                savedEndpoint: ROUTER_ENDPOINT,
            },
        ]

        it.each(MISSING_URL_CASES)("won't test or save from the row when $case", async ({setup, savedKey}) => {
            if (savedKey) {
                storeKey("LLM Router")
            }
            render(<Dialog id="test-byok-dialog" />)

            await setup()

            expect(within(getRouterRow()).getByRole("button", {name: "Test"})).toBeDisabled()
            expect(within(getRouterRow()).getByRole("button", {name: "Save"})).toBeDisabled()
        })

        it("shows the error and saves nothing when the router rejects the key", async () => {
            // The router answers the key test with a 401
            global.fetch = mockFetch({error: {message: "Invalid API key"}}, false, 401)
            render(<Dialog id="test-byok-dialog" />)

            await saveRouter(ROUTER_KEY, ROUTER_ENDPOINT)

            await screen.findByText("Invalid API key")
            const {settings} = useSettingsStore.getState()
            expect(getApiKey(settings.apiKeys, "LLM Router")).toBeUndefined()
            expect(settings.apiEndpoints["LLM Router"]).toBeUndefined()
            // The URL stays in the field so the user can fix the key and try again
            expect(getRouterUrlInput()).toHaveValue(ROUTER_ENDPOINT)
        })

        it.each<SaveUrlCase>([
            {
                path: "the row's Save button",
                save: () => user.click(within(getRouterRow()).getByRole("button", {name: "Save"})),
                closes: false,
            },
            {
                path: "the unsaved changes prompt",
                save: async () => {
                    await user.click(screen.getByRole("button", {name: "close"}))
                    await user.click(screen.getByRole("button", {name: "Save changes"}))
                },
                closes: true,
            },
        ])("saves an edited URL for a saved router key from $path", async ({save, closes}) => {
            const NEW_ENDPOINT = "https://other-router.example.com/v1"
            global.fetch = mockFetch({}, true)
            const onCloseMock = vi.fn()
            storeKey("LLM Router")
            render(
                <Dialog
                    id="test-byok-dialog"
                    onClose={onCloseMock}
                />
            )
            const clearButton = within(getRouterRow()).getByRole("button", {name: "Clear LLM Router base URL"})

            await user.click(clearButton)
            await user.click(getRouterUrlInput())
            await user.paste(NEW_ENDPOINT)
            await save()

            await waitFor(() =>
                expect(useSettingsStore.getState().settings.apiEndpoints["LLM Router"]).toBe(NEW_ENDPOINT)
            )
            expect(global.fetch).toHaveBeenCalledWith(`${NEW_ENDPOINT}/models`, expect.anything())
            expect(onCloseMock).toHaveBeenCalledTimes(closes ? 1 : 0)
        })

        it.each<ShownUrlCase>([
            {case: "the saved router URL", saved: true, value: ROUTER_ENDPOINT},
            {case: "nothing when no router URL is saved", saved: false, value: ""},
        ])("shows $case in the base URL field", ({saved, value}) => {
            if (saved) {
                storeKey("LLM Router")
            }
            render(<Dialog id="test-byok-dialog" />)

            expect(getRouterUrlInput()).toHaveValue(value)
        })

        it.each(MISSING_URL_CASES)(
            "won't test or save from the unsaved changes prompt when $case",
            async ({setup, savedKey, savedEndpoint}) => {
                global.fetch = mockFetch({}, true)
                const onCloseMock = vi.fn()
                if (savedKey) {
                    storeKey("LLM Router")
                }
                render(
                    <Dialog
                        id="test-byok-dialog"
                        onClose={onCloseMock}
                    />
                )
                const closeButton = screen.getByRole("button", {name: "close"})

                await setup()
                await user.click(closeButton)
                const saveChangesButton = screen.getByRole("button", {name: "Save changes"})
                await user.click(saveChangesButton)

                expect(global.fetch).not.toHaveBeenCalled()
                const {settings} = useSettingsStore.getState()
                expect(getApiKey(settings.apiKeys, "LLM Router")).toBe(savedKey)
                expect(settings.apiEndpoints["LLM Router"]).toBe(savedEndpoint)
                expect(onCloseMock).not.toHaveBeenCalled()
            }
        )

        it("closes after saving another key from the prompt when no LLM router is saved", async () => {
            global.fetch = mockFetch({}, true)
            const onCloseMock = vi.fn()
            storeKey("OpenAI")
            render(
                <Dialog
                    id="test-byok-dialog"
                    onClose={onCloseMock}
                />
            )
            const anthropicKeyInput = screen.getByPlaceholderText("sk-ant-...")
            const closeButton = screen.getByRole("button", {name: "close"})

            await user.click(anthropicKeyInput)
            await user.paste("anthropic-key")
            await user.click(closeButton)
            const saveChangesButton = screen.getByRole("button", {name: "Save changes"})
            await user.click(saveChangesButton)

            await waitFor(() => expect(onCloseMock).toHaveBeenCalledTimes(1))
            expect(getApiKey(useSettingsStore.getState().settings.apiKeys, "Anthropic")).toBe("anthropic-key")
        })

        const typeOpenAIKey = async () => {
            const openAIRow = screen.getByTestId("test-byok-dialog-openai-input")
            await user.click(within(openAIRow).getByPlaceholderText("sk-..."))
            await user.paste(TEST_API_KEY)
        }

        it("saves an OpenAI key and a router key together", async () => {
            global.fetch = mockFetch({}, true)
            render(<Dialog id="test-byok-dialog" />)
            const openAIRow = screen.getByTestId("test-byok-dialog-openai-input")

            await typeOpenAIKey()
            await user.click(within(openAIRow).getByRole("button", {name: "Save"}))
            await saveRouter(ROUTER_KEY, ROUTER_ENDPOINT)

            const {apiKeys} = useSettingsStore.getState().settings
            expect(getApiKey(apiKeys, "OpenAI")).toBe(TEST_API_KEY)
            expect(getApiKey(apiKeys, "LLM Router")).toBe(ROUTER_KEY)
        })

        it("closes without asking and saves nothing when a router URL is typed with no key", async () => {
            global.fetch = mockFetch({}, true)
            const onCloseMock = vi.fn()
            render(
                <Dialog
                    id="test-byok-dialog"
                    onClose={onCloseMock}
                />
            )

            await user.click(getRouterUrlInput())
            await user.paste(ROUTER_ENDPOINT)
            await user.click(screen.getByRole("button", {name: "close"}))

            expect(onCloseMock).toHaveBeenCalledTimes(1)
            expect(screen.queryByText("Unsaved Changes")).not.toBeInTheDocument()
            expect(global.fetch).not.toHaveBeenCalled()
            expect(useSettingsStore.getState().settings.apiEndpoints["LLM Router"]).toBeUndefined()
        })

        it("asks before closing when OpenAI, router and Anthropic keys are typed, then saves all three", async () => {
            // The key tests stay pending until the end, so both saves are in flight at the same time
            const pendingTests: ((response: Response) => void)[] = []
            global.fetch = vi.fn(
                () =>
                    new Promise<Response>((resolve) => {
                        pendingTests.push(resolve)
                    })
            )
            const onCloseMock = vi.fn()
            render(
                <Dialog
                    id="test-byok-dialog"
                    onClose={onCloseMock}
                />
            )

            await typeOpenAIKey()
            await enterRouter(ROUTER_KEY, ROUTER_ENDPOINT)
            await user.click(screen.getByPlaceholderText("sk-ant-..."))
            await user.paste("anthropic-key")
            await user.click(screen.getByRole("button", {name: "close"}))

            expect(onCloseMock).not.toHaveBeenCalled()
            screen.getByText("Unsaved Changes")

            await user.click(screen.getByRole("button", {name: "Save changes"}))
            await act(async () => {
                pendingTests.forEach((resolve) => resolve(Response.json({})))
            })

            const {apiKeys} = useSettingsStore.getState().settings
            expect(getApiKey(apiKeys, "OpenAI")).toBe(TEST_API_KEY)
            expect(getApiKey(apiKeys, "LLM Router")).toBe(ROUTER_KEY)
            expect(getApiKey(apiKeys, "Anthropic")).toBe("anthropic-key")
            await waitFor(() => expect(onCloseMock).toHaveBeenCalledTimes(1))
        })
    })

    it("triggers onClose directly when closing with no unsaved changes", async () => {
        const onCloseMock = vi.fn()

        render(
            <Dialog
                id="test-byok-dialog"
                isOpen={true}
                onClose={onCloseMock}
            />
        )

        const closeButton = screen.getByRole("button", {name: "close"})
        await user.click(closeButton)

        expect(onCloseMock).toHaveBeenCalledTimes(1)
        expect(screen.queryByText("Unsaved Changes")).not.toBeInTheDocument()
    })

    it("shows unsaved changes modal when closing with unsaved API key changes", async () => {
        const onCloseMock = vi.fn()

        render(
            <Dialog
                id="test-byok-dialog"
                isOpen={true}
                onClose={onCloseMock}
            />
        )

        const apiKeyInput = screen.getByTestId("test-byok-dialog-openai-input")
        const inputBox = within(apiKeyInput).getByPlaceholderText("sk-...")

        await user.click(inputBox)
        await user.paste(TEST_API_KEY)

        const closeButton = screen.getByRole("button", {name: "close"})
        await user.click(closeButton)

        expect(onCloseMock).not.toHaveBeenCalled()
        expect(screen.getByText("Unsaved Changes")).toBeInTheDocument()
        expect(
            screen.getByText("You have unsaved edits. Would you like to save your changes, or discard them?")
        ).toBeInTheDocument()
    })

    it("discards unsaved API key changes and closes dialog when Discard changes is clicked", async () => {
        const onCloseMock = vi.fn()

        render(
            <Dialog
                id="test-byok-dialog"
                isOpen={true}
                onClose={onCloseMock}
            />
        )

        const apiKeyInput = screen.getByTestId("test-byok-dialog-openai-input")
        const inputBox = within(apiKeyInput).getByPlaceholderText("sk-...")

        await user.click(inputBox)
        await user.paste(TEST_API_KEY)

        const closeButton = screen.getByRole("button", {name: "close"})
        await user.click(closeButton)

        const discardChangesButton = screen.getByRole("button", {name: "Discard changes"})
        await user.click(discardChangesButton)

        expect(onCloseMock).toHaveBeenCalledTimes(1)
        expect(getApiKey(useSettingsStore.getState().settings.apiKeys, "OpenAI")).toBeFalsy()
    })

    it("saves unsaved API key changes and closes dialog when Save changes is clicked", async () => {
        global.fetch = mockFetch({}, true)
        const onCloseMock = vi.fn()

        render(
            <Dialog
                id="test-byok-dialog"
                isOpen={true}
                onClose={onCloseMock}
            />
        )

        const apiKeyInput = screen.getByTestId("test-byok-dialog-openai-input")
        const inputBox = within(apiKeyInput).getByPlaceholderText("sk-...")

        await user.click(inputBox)
        await user.paste(TEST_API_KEY)

        const closeButton = screen.getByRole("button", {name: "close"})
        await user.click(closeButton)

        const saveChangesButton = screen.getByRole("button", {name: "Save changes"})
        await user.click(saveChangesButton)

        await waitFor(() => expect(onCloseMock).toHaveBeenCalledTimes(1))
        expect(getApiKey(useSettingsStore.getState().settings.apiKeys, "OpenAI")).toBe(TEST_API_KEY)
    })

    it("filters providers when supportedProviders prop is passed", () => {
        render(
            <Dialog
                id="test-byok-dialog"
                isOpen={true}
                supportedProviders={new Set(["Anthropic"])}
            />
        )

        expect(screen.queryByTestId("test-byok-dialog-openai-input")).not.toBeInTheDocument()
        expect(screen.getByTestId("test-byok-dialog-anthropic-input")).toBeInTheDocument()
    })

    it("forgets a saved API key when Forget is clicked and confirmed", async () => {
        global.fetch = mockFetch({}, true)

        render(
            <Dialog
                id="test-byok-dialog"
                isOpen={true}
            />
        )

        const apiKeyInput = screen.getByTestId("test-byok-dialog-openai-input")
        const inputBox = within(apiKeyInput).getByPlaceholderText("sk-...")

        await user.click(inputBox)
        await user.paste(TEST_API_KEY)

        const saveButton = within(apiKeyInput).getByRole("button", {name: "Save"})
        await user.click(saveButton)

        expect(getApiKey(useSettingsStore.getState().settings.apiKeys, "OpenAI")).toBe(TEST_API_KEY)

        const forgetButton = within(apiKeyInput).getByRole("button", {name: "Forget"})
        await user.click(forgetButton)

        const confirmButton = screen.getByRole("button", {name: "Yes, forget key"})
        await user.click(confirmButton)

        expect(getApiKey(useSettingsStore.getState().settings.apiKeys, "OpenAI")).toBeFalsy()
    })

    it("displays and associates the key error with the failing field", async () => {
        global.fetch = mockFetch({error: {message: "Invalid API key"}}, false, 401)

        render(
            <Dialog
                id="test-byok-dialog"
                isOpen={true}
            />
        )

        const apiKeyInput = screen.getByTestId("test-byok-dialog-openai-input")
        const inputBox = within(apiKeyInput).getByPlaceholderText("sk-...")

        await user.click(inputBox)
        await user.paste(TEST_API_KEY)

        const testButton = within(apiKeyInput).getByRole("button", {name: "Test"})
        await user.click(testButton)

        expect(within(apiKeyInput).getByRole("alert")).toHaveTextContent("Invalid API key")
        expect(inputBox).toHaveAccessibleDescription(/Invalid API key/u)
        expect(inputBox).toBeInvalid()
    })

    describe("retesting a saved key", () => {
        interface RetestCase {
            readonly vendor: LLMProvider
            readonly rowSuffix: string
            /** Where the key is tested */
            readonly testUrl: string
        }

        const RETEST_CASES: readonly RetestCase[] = [
            {vendor: "OpenAI", rowSuffix: "openai", testUrl: "https://api.openai.com/v1/models"},
            {vendor: "Anthropic", rowSuffix: "anthropic", testUrl: "https://api.anthropic.com/v1/models"},
        ]

        const openWithSavedKey = ({vendor, rowSuffix}: RetestCase) => {
            useSettingsStore.getState().updateSettings({
                apiKeys: {[vendor]: {value: TEST_API_KEY, expiresAt: Date.now() + 60000}},
            })
            render(<Dialog id="retest" />)
            return screen.getByTestId(`retest-${rowSuffix}-input`)
        }

        it.each(RETEST_CASES)("tests an unchanged saved $vendor key again", async (retestCase) => {
            global.fetch = mockFetch({}, true)
            const row = openWithSavedKey(retestCase)

            expect(within(row).getByRole("button", {name: "Save"})).toBeDisabled()
            await user.click(within(row).getByRole("button", {name: "Test"}))

            expect(global.fetch).toHaveBeenCalledWith(retestCase.testUrl, expect.anything())
            expect(within(row).getByTestId(`retest-${retestCase.rowSuffix}-status-light`)).toHaveAttribute(
                "data-status",
                "green"
            )
            expect(within(row).getByRole("button", {name: "Test"})).toBeEnabled()
            expect(within(row).getByRole("button", {name: "Save"})).toBeDisabled()
        })

        it.each(RETEST_CASES)(
            "shows the error but keeps the saved $vendor key when testing it again fails",
            async (retestCase) => {
                global.fetch = mockFetch({error: {message: "Key expired"}}, false, 401)
                const row = openWithSavedKey(retestCase)

                await user.click(within(row).getByRole("button", {name: "Test"}))

                expect(await within(row).findByRole("alert")).toHaveTextContent("Key expired")
                expect(within(row).getByTestId(`retest-${retestCase.rowSuffix}-status-light`)).toHaveAttribute(
                    "data-status",
                    "red"
                )
                expect(screen.queryByRole("button", {name: "Save anyway"})).not.toBeInTheDocument()
                expect(within(row).getByRole("button", {name: "Save"})).toBeDisabled()
                expect(getApiKey(useSettingsStore.getState().settings.apiKeys, retestCase.vendor)).toBe(TEST_API_KEY)
            }
        )
    })

    it.each(["Save", "Save changes"])("retains a saved key when %s validation fails", async (action) => {
        useSettingsStore
            .getState()
            .updateSettings({apiKeys: {OpenAI: {value: "old-key", expiresAt: Date.now() + 60000}}})
        global.fetch = mockFetch({error: {message: "Invalid replacement key"}}, false, 401)
        const onClose = vi.fn()
        render(
            <Dialog
                id="invalid-key"
                onClose={onClose}
            />
        )
        const row = screen.getByTestId("invalid-key-openai-input")
        const input = within(row).getByPlaceholderText("sk-...")
        await user.clear(input)
        await user.click(input)
        await user.paste("sk-proj-invalid")
        if (action === "Save changes") {
            await user.click(screen.getByRole("button", {name: "close"}))
            await user.click(screen.getByRole("button", {name: action}))
        } else {
            await user.click(within(row).getByRole("button", {name: action}))
        }
        expect(await within(row).findByRole("alert")).toHaveTextContent("Invalid replacement key")
        expect(input).toHaveAccessibleDescription(/Invalid replacement key/u)
        await user.click(within(row).getByRole("button", {name: "Keep editing"}))
        expect(within(row).queryByRole("button", {name: "Save anyway"})).not.toBeInTheDocument()
        expect(within(row).queryByRole("alert")).not.toBeInTheDocument()
        expect(input).not.toBeInvalid()
        expect(getApiKey(useSettingsStore.getState().settings.apiKeys, "OpenAI")).toBe("old-key")
        expect(input).toHaveValue("sk-proj-invalid")
        expect(onClose).not.toHaveBeenCalled()
    })

    it("does not save a key when validation finishes after the dialog unmounts", async () => {
        let resolveRequest: (response: Response) => void
        global.fetch = vi.fn(
            () =>
                new Promise<Response>((resolve) => {
                    resolveRequest = resolve
                })
        )
        const {unmount} = render(<Dialog id="unmounted-key" />)
        const row = screen.getByTestId("unmounted-key-openai-input")
        await user.click(within(row).getByPlaceholderText("sk-..."))
        await user.paste("sk-proj-example")
        await user.click(within(row).getByRole("button", {name: "Save"}))
        unmount()
        await act(async () => {
            resolveRequest(Response.json({}))
        })

        expect(getApiKey(useSettingsStore.getState().settings.apiKeys, "OpenAI")).toBeFalsy()
    })

    it("does not save a draft changed while validation is pending", async () => {
        let resolveRequest: (response: Response) => void
        global.fetch = vi.fn(
            () =>
                new Promise<Response>((resolve) => {
                    resolveRequest = resolve
                })
        )
        const onClose = vi.fn()
        render(
            <Dialog
                id="pending-key"
                onClose={onClose}
            />
        )
        const row = screen.getByTestId("pending-key-openai-input")
        const input = within(row).getByPlaceholderText("sk-...")
        await user.click(input)
        await user.paste("sk-proj-first")
        await user.click(within(row).getByRole("button", {name: "Save"}))
        await user.clear(input)
        await user.click(input)
        await user.paste("sk-proj-second")
        await user.click(screen.getByRole("button", {name: "close"}))
        await user.click(screen.getByRole("button", {name: "Save changes"}))
        await act(async () => {
            resolveRequest(new Response("{}", {status: 200}))
        })
        await waitFor(() => expect(within(row).getByRole("button", {name: "Save"})).toBeEnabled())
        expect(onClose).not.toHaveBeenCalled()
        expect(global.fetch).toHaveBeenCalledTimes(1)
        expect(input).toHaveValue("sk-proj-second")
        expect(getApiKey(useSettingsStore.getState().settings.apiKeys, "OpenAI")).toBeFalsy()
    })

    it.each([
        ["anthropic", "sk-ant-...", "sk-ant-firstsk-ant-second"],
        ["google", "AQ....", "google-example-key"],
    ])("checks %s keys when saving", async (provider, placeholder, key) => {
        global.fetch = mockFetch({}, true)
        render(<Dialog id="provider-key" />)
        const row = screen.getByTestId(`provider-key-${provider}-input`)
        await user.click(within(row).getByPlaceholderText(placeholder))
        await user.paste(key)
        await user.click(within(row).getByRole("button", {name: "Save"}))
        await waitFor(() => expect(within(row).getByRole("button", {name: "Forget"})).toBeEnabled())
        expect(global.fetch).toHaveBeenCalledTimes(1)
    })

    it("ignores a test result after the user changes the key", async () => {
        let resolveRequest: (response: Response) => void
        global.fetch = vi.fn(
            () =>
                new Promise<Response>((resolve) => {
                    resolveRequest = resolve
                })
        )
        render(<Dialog id="stale-test" />)
        const row = screen.getByTestId("stale-test-openai-input")
        const input = within(row).getByPlaceholderText("sk-...")
        await user.click(input)
        await user.paste("sk-proj-first")
        await user.click(within(row).getByRole("button", {name: "Test"}))
        await user.clear(input)
        await user.click(input)
        await user.paste("sk-proj-second")
        await act(async () => {
            resolveRequest(Response.json({error: {message: "Old key rejected"}}, {status: 401}))
        })
        await waitFor(() => expect(within(row).getByRole("button", {name: "Test"})).toBeEnabled())
        expect(screen.queryByText("Old key rejected")).not.toBeInTheDocument()
        expect(input).toHaveValue("sk-proj-second")
    })

    it.each(["key", "URL"] as const)("resets a pending test when the router %s is edited", async (field) => {
        const requests: ((response: Response) => void)[] = []
        global.fetch = vi.fn(
            () =>
                new Promise<Response>((resolve) => {
                    requests.push(resolve)
                })
        )
        render(<Dialog id="replace-test" />)
        const row = screen.getByTestId("replace-test-llm-router-input")
        const key = within(row).getByPlaceholderText("sk-...")
        const url = within(row).getByRole("textbox", {name: "Base URL"})
        const testButton = within(row).getByRole("button", {name: "Test"})
        const statusLight = within(row).getByTestId("replace-test-llm-router-status-light")
        await user.click(key)
        await user.paste(TEST_API_KEY)
        await user.click(url)
        await user.paste(ROUTER_ENDPOINT)
        await user.click(testButton)
        expect(requests).toHaveLength(1)

        const input = field === "key" ? key : url
        await user.clear(input)
        await user.click(input)
        // Even re-entering the same value invalidates the older test.
        await user.paste(field === "key" ? TEST_API_KEY : ROUTER_ENDPOINT)
        expect(statusLight).toHaveAttribute("data-status", "unknown")
        expect(testButton).toBeEnabled()
        await user.click(testButton)
        expect(requests).toHaveLength(2)

        if (field === "key") {
            await act(async () => {
                requests[0](Response.json({error: {message: "Stale test rejected"}}, {status: 401}))
            })
            expect(testButton).toBeDisabled()
            expect(statusLight).toHaveAttribute("data-status", "unknown")
        }
        await act(async () => {
            requests[1](Response.json({}))
        })
        if (field === "URL") {
            await act(async () => {
                requests[0](Response.json({error: {message: "Stale test rejected"}}, {status: 401}))
            })
        }

        expect(statusLight).toHaveAttribute("data-status", "green")
        expect(within(row).queryByRole("alert")).not.toBeInTheDocument()
        expect(testButton).toBeEnabled()
    })

    it("closes after reusing a pending save without another request", async () => {
        let resolveRequest: (response: Response) => void
        global.fetch = vi.fn(
            () =>
                new Promise<Response>((resolve) => {
                    resolveRequest = resolve
                })
        )
        const onClose = vi.fn()
        render(
            <Dialog
                id="duplicate-save"
                onClose={onClose}
            />
        )
        const row = screen.getByTestId("duplicate-save-openai-input")
        await user.click(within(row).getByPlaceholderText("sk-..."))
        await user.paste("sk-proj-example")
        await user.click(within(row).getByRole("button", {name: "Save"}))
        await user.click(screen.getByRole("button", {name: "close"}))
        await user.click(screen.getByRole("button", {name: "Save changes"}))
        expect(global.fetch).toHaveBeenCalledTimes(1)
        expect(onClose).not.toHaveBeenCalled()
        await act(async () => {
            resolveRequest(new Response("{}", {status: 200}))
        })
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
        expect(global.fetch).toHaveBeenCalledTimes(1)
        expect(getApiKey(useSettingsStore.getState().settings.apiKeys, "OpenAI")).toBe("sk-proj-example")
    })

    it("forgets the saved key while a replacement is being validated", async () => {
        useSettingsStore.getState().updateSettings({
            apiKeys: {OpenAI: {value: "old-key", expiresAt: Date.now() + 60000}},
        })
        let resolveRequest: (response: Response) => void
        global.fetch = vi.fn(
            () =>
                new Promise<Response>((resolve) => {
                    resolveRequest = resolve
                })
        )
        render(<Dialog id="forget-pending" />)
        const row = screen.getByTestId("forget-pending-openai-input")
        const input = within(row).getByPlaceholderText("sk-...")
        await user.clear(input)
        await user.click(input)
        await user.paste("sk-proj-replacement")
        await user.click(screen.getByRole("button", {name: "close"}))
        await user.click(screen.getByRole("button", {name: "Save changes"}))
        await user.click(await within(row).findByRole("button", {name: "Forget"}))
        await user.click(screen.getByRole("button", {name: "Yes, forget key"}))
        expect(within(row).getByRole("button", {name: "Forget"})).toBeDisabled()
        await act(async () => {
            resolveRequest(Response.json({}))
        })
        expect(input).toHaveValue("")
        expect(getApiKey(useSettingsStore.getState().settings.apiKeys, "OpenAI")).toBeFalsy()
    })

    it.each(["Save", "Save changes"])(
        "offers Save anyway after provider validation fails through %s",
        async (action) => {
            global.fetch = mockFetch({error: {message: "Key rejected"}}, false, 401)
            render(<Dialog id="restricted-key" />)
            const row = screen.getByTestId("restricted-key-openai-input")
            const key = "sk-proj-example-sk-payload"
            await user.click(within(row).getByPlaceholderText("sk-..."))
            await user.paste(key)
            if (action === "Save changes") {
                await user.click(screen.getByRole("button", {name: "close"}))
                await user.click(screen.getByRole("button", {name: action}))
            } else {
                await user.click(within(row).getByRole("button", {name: action}))
            }

            const saveUnverified = await within(row).findByRole("button", {name: "Save anyway"})
            expect(within(row).getByRole("alert")).toHaveTextContent(/The key could not be verified/u)
            expect(within(row).getByRole("button", {name: "Forget"})).toBeDisabled()
            await user.click(saveUnverified)
            expect(within(row).getByRole("button", {name: "Forget"})).toBeEnabled()
            expect(getApiKey(useSettingsStore.getState().settings.apiKeys, "OpenAI")).toBe(key)
            expect(global.fetch).toHaveBeenCalledTimes(1)
        }
    )

    it.each(["light", "dark"] as const)("shows the OpenAI logo for a %s single-theme provider", (mode) => {
        const theme = createTheme({palette: {mode}})
        render(
            <ThemeProvider theme={theme}>
                <Dialog id="test-byok-dark-dialog" />
            </ThemeProvider>
        )

        expect(screen.getByRole("img", {name: "OpenAI logo"})).toHaveAttribute(
            "src",
            mode === "dark" ? "/OpenAI-white.png" : "/OpenAI-black.png"
        )
    })

    it.each(["light", "dark"] as const)("keeps the OpenAI logo in sync with a saved %s appearance", async (mode) => {
        localStorage.setItem("mui-mode", mode)
        const theme = createTheme({
            cssVariables: {colorSchemeSelector: "data-mui-color-scheme"},
            defaultColorScheme: "dark",
            colorSchemes: {light: true, dark: true},
        })
        render(
            <ThemeProvider
                theme={theme}
                defaultMode="dark"
                noSsr={true}
            >
                <ByokThemeControls />
            </ThemeProvider>
        )

        await user.click(screen.getByRole("button", {name: "Open API keys"}))
        const initialLogo = mode === "dark" ? "/OpenAI-white.png" : "/OpenAI-black.png"
        const toggledLogo = mode === "dark" ? "/OpenAI-black.png" : "/OpenAI-white.png"
        await waitFor(() => expect(screen.getByRole("img", {name: "OpenAI logo"})).toHaveAttribute("src", initialLogo))

        await user.click(screen.getByRole("button", {name: "close"}))
        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
        await user.click(screen.getByRole("button", {name: "Toggle theme"}))
        await user.click(screen.getByRole("button", {name: "Open API keys"}))
        expect(screen.getByRole("img", {name: "OpenAI logo"})).toHaveAttribute("src", toggledLogo)

        await user.click(screen.getByRole("button", {name: "close"}))
        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
        await user.click(screen.getByRole("button", {name: "Toggle theme"}))
        await user.click(screen.getByRole("button", {name: "Open API keys"}))
        expect(screen.getByRole("img", {name: "OpenAI logo"})).toHaveAttribute("src", initialLogo)
    })
})
