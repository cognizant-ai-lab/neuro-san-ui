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

import httpStatus from "http-status"

import {KeyValidationFailure} from "../../../controller/llm/Providers"
import {LLMProvider} from "../../../state/Settings"

export interface KeyFailure {
    readonly canSaveUnverified?: boolean
    readonly vendor: LLMProvider
    readonly result: KeyValidationFailure
}

/**
 * The field error title: `<vendor> — <reason phrase> (<status>)`, using
 * `Unknown status` for unrecognized status codes or `Request failed` when no status is supplied.
 */
export const errorTitle = ({vendor, result: {status: statusCode}}: KeyFailure): string =>
    statusCode !== undefined
        ? `${vendor} — ${httpStatus[statusCode] ?? "Unknown status"} (${statusCode})`
        : `${vendor} — Request failed`
