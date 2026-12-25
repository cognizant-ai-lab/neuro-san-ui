//#region: Types and Interfaces

interface KeyValidationSuccess {
    ok: true
}

/** A failed key test; {@link status} and {@link message} carry whatever detail could be recovered. */
export interface KeyValidationFailure {
    ok: false
    status?: number
    message?: string
}

/** Result of testing an API key: success, or a failure carrying whatever detail could be recovered. */
export type KeyValidationResult = KeyValidationSuccess | KeyValidationFailure

/** The parts of the provider error body we read; both OpenAI and Anthropic nest it as `{error: {message}}`. */
interface ProviderErrorBody {
    error?: {message?: string}
}

//#endregion: Types and Interfaces

/**
 * Narrow a {@link KeyValidationResult} to its failure variant. Checking `!result.ok` inline should
 * be enough, but doesn't narrow while `strictNullChecks` is off; this guard bridges that gap.
 */
export const isKeyValidationFailure = (result: KeyValidationResult): result is KeyValidationFailure => !result.ok

/**
 * Read the provider's error message from a failed response, tolerating empty or non-JSON
 * bodies (which cause {@link Response.json} to reject).
 * @param res The failed response.
 * @return The provider's error message, or `undefined` if none could be parsed.
 */
const extractErrorMessage = async (res: Response): Promise<string | undefined> => {
    try {
        const body: ProviderErrorBody | null = await res.json()
        return body?.error?.message
    } catch {
        return undefined
    }
}

/**
 * Validate an API key by calling a provider's authenticated "list models" endpoint. The status is
 * all we need: a 2xx means the key works; any other response is a failure whose status and message
 * we surface. A thrown error (network failure, CORS rejection) is likewise reported as a failure.
 * @param url The provider's "list models" endpoint.
 * @param headers Request headers, including authentication for the supplied key.
 * @return A {@link KeyValidationResult} describing the outcome.
 */
const validateKey = async (url: string, headers: HeadersInit): Promise<KeyValidationResult> => {
    try {
        const res = await fetch(url, {method: "GET", headers})
        if (res.ok) {
            return {ok: true}
        }
        return {ok: false, status: res.status, message: await extractErrorMessage(res)}
    } catch (e) {
        console.error("Error validating API key:", e)
        return {ok: false, message: e instanceof Error ? e.message : String(e)}
    }
}

// OpenAI's API base URL, used when no custom endpoint is set
export const OPENAI_DEFAULT_ENDPOINT = "https://api.openai.com/v1"

/**
 * Validate an OpenAI key, or the key for an OpenAI-compatible endpoint such as an LLM router.
 * @param key The API key.
 * @param endpoint The API base URL. Defaults to OpenAI's.
 */
export const isOpenAIKeyValid = (key: string, endpoint?: string): Promise<KeyValidationResult> =>
    // Drops trailing slashes from the base URL, so "https://router/v1/" calls "https://router/v1/models"
    validateKey(`${(endpoint || OPENAI_DEFAULT_ENDPOINT).replace(/\/+$/u, "")}/models`, {
        Accept: "application/json",
        Authorization: `Bearer ${key}`,
    })

export const isAnthropicKeyValid = (key: string): Promise<KeyValidationResult> =>
    validateKey("https://api.anthropic.com/v1/models", {
        Accept: "application/json",
        "anthropic-version": "2023-06-01",
        "X-Api-Key": key,
        // Anthropic rejects direct browser-origin requests unless this header is present.
        // https://simonwillison.net/2024/Aug/23/anthropic-dangerous-direct-browser-access/
        "anthropic-dangerous-direct-browser-access": "true",
    })

export const isGoogleKeyValid = (key: string): Promise<KeyValidationResult> =>
    validateKey("https://generativelanguage.googleapis.com/v1beta/models", {
        Accept: "application/json",
        "x-goog-api-key": key,
    })
