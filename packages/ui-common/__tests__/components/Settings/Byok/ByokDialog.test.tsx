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
import {ByokDialog} from "../../../../components/Settings/Byok/ByokDialog"
import {getApiKey, LLMProvider, useSettingsStore} from "../../../../state/Settings"

// Fading checkmark behavior is covered by FadingCheckmark.test.tsx.
vi.mock("../../../../components/Settings/FadingCheckmark", () => ({
    FadingCheckmark: (): null => null,
    useCheckmarkFade: () => ({show: false, trigger: vi.fn()}),
}))

const TEST_API_KEY = "test-api-key-123"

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
            <ByokDialog
                id="test-byok-theme-dialog"
                isOpen={isOpen}
                onClose={() => setIsOpen(false)}
            />
        </>
    )
}

describe("ByokDialog", () => {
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

    it("renders ByokDialog with API key inputs", () => {
        render(<ByokDialog id="test-byok-dialog" />)

        expect(screen.getByText("API Keys")).toBeInTheDocument()
        expect(screen.getByTestId("test-byok-dialog-openai-input")).toBeInTheDocument()
        expect(screen.getByTestId("test-byok-dialog-anthropic-input")).toBeInTheDocument()
    })

    it("allows user to input and save API keys", async () => {
        global.fetch = mockFetch({}, true)

        render(
            <ByokDialog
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

    it("triggers onClose directly when closing with no unsaved changes", async () => {
        const onCloseMock = vi.fn()

        render(
            <ByokDialog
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
            <ByokDialog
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
            <ByokDialog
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
            <ByokDialog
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
            <ByokDialog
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
            <ByokDialog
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

    it("displays error banner when key validation fails", async () => {
        global.fetch = mockFetch({error: {message: "Invalid API key"}}, false, 401)

        render(
            <ByokDialog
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

        expect(screen.getByRole("alert")).toBeInTheDocument()
        expect(screen.getByText("Invalid API key")).toBeInTheDocument()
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
            render(<ByokDialog id="retest" />)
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

                expect(await screen.findByText("Key expired")).toBeVisible()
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
            <ByokDialog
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
        expect(await screen.findByText("Invalid replacement key")).toBeVisible()
        await user.click(screen.getByRole("button", {name: "Keep editing"}))
        expect(screen.queryByRole("button", {name: "Save anyway"})).not.toBeInTheDocument()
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
        const {unmount} = render(<ByokDialog id="unmounted-key" />)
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
            <ByokDialog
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
        render(<ByokDialog id="provider-key" />)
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
        render(<ByokDialog id="stale-test" />)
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
            <ByokDialog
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
        render(<ByokDialog id="forget-pending" />)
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
            render(<ByokDialog id="restricted-key" />)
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

            const saveUnverified = await screen.findByRole("button", {name: "Save anyway"})
            expect(screen.getByText(/The key could not be verified/u)).toBeVisible()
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
                <ByokDialog id="test-byok-dark-dialog" />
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
