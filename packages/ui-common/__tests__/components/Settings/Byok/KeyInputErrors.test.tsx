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

import {render, screen, within} from "@testing-library/react"
import httpStatus from "http-status"

import {withStrictMocks} from "../../../../../../__tests__/common/strictMocks"
import {errorTitle, KeyFailure} from "../../../../components/Settings/Byok/KeyFailure"
import {KeyInput} from "../../../../components/Settings/Byok/KeyInput"
import {KeyValidationFailure} from "../../../../controller/llm/Providers"
import {LLMProvider} from "../../../../state/Settings"

// Base result reused across the 401 cases.
const BASE_401_RESULT: KeyValidationFailure = {ok: false, status: httpStatus.UNAUTHORIZED}

const ANTHROPIC_INVALID_KEY_MESSAGE = "Anthropic invalid key error message"
const ANTHROPIC_INVALID_KEY_FAILURE: KeyFailure = {
    vendor: "Anthropic",
    result: {...BASE_401_RESULT, message: ANTHROPIC_INVALID_KEY_MESSAGE},
}
const ANTHROPIC_CORS_MESSAGE = "Anthropic CORS error message"
const ANTHROPIC_CORS_FAILURE: KeyFailure = {
    vendor: "Anthropic",
    result: {...BASE_401_RESULT, message: ANTHROPIC_CORS_MESSAGE},
}
const ANTHROPIC_NO_MESSAGE_FAILURE: KeyFailure = {vendor: "Anthropic", result: BASE_401_RESULT}

const OPENAI_INVALID_KEY_MESSAGE = "OpenAI invalid key error message"
const OPENAI_INVALID_KEY_FAILURE: KeyFailure = {
    vendor: "OpenAI",
    result: {...BASE_401_RESULT, message: OPENAI_INVALID_KEY_MESSAGE},
}

// A thrown network/CORS error yields a failure with no status (see validateKey's catch).
const OPENAI_NETWORK_ERROR_MESSAGE = "Failed to fetch"
const OPENAI_NETWORK_FAILURE: KeyFailure = {
    vendor: "OpenAI",
    result: {ok: false, message: OPENAI_NETWORK_ERROR_MESSAGE},
}

const ANTHROPIC_AUTH_FAILED_TITLE = errorTitle(ANTHROPIC_INVALID_KEY_FAILURE)
const OPENAI_AUTH_FAILED_TITLE = errorTitle(OPENAI_INVALID_KEY_FAILURE)
const OPENAI_NETWORK_TITLE = errorTitle(OPENAI_NETWORK_FAILURE)

const VENDORS = ["Anthropic", "OpenAI"] as const

const renderFields = (failures: readonly KeyFailure[]) =>
    render(
        <>
            {VENDORS.map((vendor) => (
                <KeyInput
                    apiKey="saved-key"
                    checkmark={{show: false, trigger: vi.fn()}}
                    failure={failures.find((failure) => failure.vendor === vendor)}
                    forgetKey={vi.fn()}
                    hasEndpoint={false}
                    id={vendor.toLowerCase()}
                    key={vendor}
                    logo="/logo.png"
                    onSave={async () => true}
                    onTest={async () => ({ok: true})}
                    placeholder="API key"
                    tooltip="Provider help"
                    vendor={vendor}
                />
            ))}
        </>
    )

const row = (vendor: LLMProvider) => within(screen.getByTestId(`${vendor.toLowerCase()}-input`))
const getField = (vendor: LLMProvider) => row(vendor).getByLabelText(vendor, {selector: "input"})

describe("Key input errors", () => {
    withStrictMocks()

    it("shows no field errors when there are no failures", () => {
        renderFields([])
        expect(screen.queryByRole("alert")).not.toBeInTheDocument()
        VENDORS.forEach((vendor) => {
            expect(getField(vendor)).not.toBeInvalid()
            expect(getField(vendor)).not.toHaveAccessibleDescription()
        })
    })

    it.each([
        [ANTHROPIC_INVALID_KEY_FAILURE, ANTHROPIC_AUTH_FAILED_TITLE, ANTHROPIC_INVALID_KEY_MESSAGE],
        [ANTHROPIC_CORS_FAILURE, ANTHROPIC_AUTH_FAILED_TITLE, ANTHROPIC_CORS_MESSAGE],
        [OPENAI_INVALID_KEY_FAILURE, OPENAI_AUTH_FAILED_TITLE, OPENAI_INVALID_KEY_MESSAGE],
        [OPENAI_NETWORK_FAILURE, OPENAI_NETWORK_TITLE, OPENAI_NETWORK_ERROR_MESSAGE],
    ] as const)("describes the failing field with its status and message", (failure, title, message) => {
        renderFields([failure])
        const {vendor} = failure
        const fieldAlert = row(vendor).getByRole("alert")
        expect(within(fieldAlert).getByText(title)).toBeInTheDocument()
        expect(within(fieldAlert).getByText(message)).toBeInTheDocument()
        expect(getField(vendor)).toHaveAccessibleDescription(`${title} ${message}`)
        expect(getField(vendor)).toBeInvalid()

        const otherVendor = vendor === "Anthropic" ? "OpenAI" : "Anthropic"
        expect(getField(otherVendor)).not.toBeInvalid()
        expect(row(otherVendor).queryByRole("alert")).not.toBeInTheDocument()
    })

    it("shows only the title when the failure has no supplied message", () => {
        renderFields([ANTHROPIC_NO_MESSAGE_FAILURE])
        const field = getField("Anthropic")
        expect(field).toHaveAccessibleDescription(ANTHROPIC_AUTH_FAILED_TITLE)
        expect(row("Anthropic").getByRole("alert")).toHaveTextContent(ANTHROPIC_AUTH_FAILED_TITLE)
    })

    it("describes multiple failures on their own fields", () => {
        renderFields([ANTHROPIC_INVALID_KEY_FAILURE, OPENAI_INVALID_KEY_FAILURE])
        expect(getField("Anthropic")).toHaveAccessibleDescription(
            `${ANTHROPIC_AUTH_FAILED_TITLE} ${ANTHROPIC_INVALID_KEY_MESSAGE}`
        )
        expect(getField("OpenAI")).toHaveAccessibleDescription(
            `${OPENAI_AUTH_FAILED_TITLE} ${OPENAI_INVALID_KEY_MESSAGE}`
        )
        expect(row("Anthropic").queryByText(OPENAI_INVALID_KEY_MESSAGE)).not.toBeInTheDocument()
        expect(row("OpenAI").queryByText(ANTHROPIC_INVALID_KEY_MESSAGE)).not.toBeInTheDocument()
    })

    it("includes save-unverified guidance in the associated field description", () => {
        renderFields([{...OPENAI_INVALID_KEY_FAILURE, canSaveUnverified: true}])
        expect(getField("OpenAI")).toHaveAccessibleDescription(/keep editing or save it anyway/u)
    })
})

describe("errorTitle", () => {
    it("falls back to 'Unknown status' when the status has no reason phrase", () => {
        const failure: KeyFailure = {vendor: "OpenAI", result: {ok: false, status: 0}}
        expect(errorTitle(failure)).toBe("OpenAI — Unknown status (0)")
    })
})
