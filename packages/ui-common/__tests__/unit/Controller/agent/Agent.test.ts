/*
Copyright 2025 Cognizant Technology Solutions Corp, www.cognizant.com.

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

import {LIST_NETWORKS_RESPONSE, TEST_AGENT_MATH_GUY} from "../../../../../../__tests__/common/NetworksListMock"
import {withStrictMocks} from "../../../../../../__tests__/common/strictMocks"
import {mockFetch} from "../../../../../../__tests__/common/TestUtils"
import {AgentNetworkDefinitionEntry, TEMPORARY_NETWORK_FOLDER} from "../../../../components/MultiAgentAccelerator/const"
import {
    getAgentFunction,
    getAgentNetworks,
    getConnectivity,
    HEALTH_CHECK_PATH,
    HealthCheckResponse,
    sendChatQuery,
    sendNetworkDesignerRequest,
    testConnection,
    TestConnectionResult,
} from "../../../../controller/agent/Agent"
import {sendLlmRequest, StreamingUnit} from "../../../../controller/llm/LlmChat"
import {
    ApiPaths,
    // eslint-disable-next-line camelcase
    ChatFilterChat_filter_type,
    ChatHistory,
    ChatMessageType,
    ChatRequest,
} from "../../../../generated/neuro-san/NeuroSanClient"

vi.mock("../../../../controller/llm/LlmChat")

const NEURO_SAN_EXAMPLE_URL = "https://neuro-san.example.com"

const TEST_USERNAME = "test-username"

let oldFetch: typeof global.fetch

describe("Controller/Agent/testConnection", () => {
    withStrictMocks()

    beforeEach(() => {
        oldFetch = global.fetch
    })

    afterEach(() => {
        global.fetch = oldFetch
    })

    const EXAMPLE_URL = "https://www.example.com"
    const FALLBACK_URL = `${EXAMPLE_URL}${HEALTH_CHECK_PATH}`
    const HEALTHY_RESPONSE = {
        versions: {"neuro-san": "1.2.3", "neuro-san-studio": "4.5.6"},
        service: "Neuro SAN studio service",
        status: "ok",
    } satisfies HealthCheckResponse

    const okResponse = (data: HealthCheckResponse): Response => Response.json(data)

    const errorResponse = (statusCode: number, statusText: string): Response =>
        new Response(null, {status: statusCode, statusText})

    it("Should succeed using the supplied URL without trying the fallback", async () => {
        global.fetch = vi.fn().mockResolvedValue(okResponse(HEALTHY_RESPONSE))

        const result: TestConnectionResult = await testConnection(EXAMPLE_URL)

        expect(result.success).toBe(true)
        expect(result.healthCheckResponse).toEqual(HEALTHY_RESPONSE)
        expect(global.fetch).toHaveBeenCalledTimes(1)
        expect(global.fetch).toHaveBeenCalledWith(EXAMPLE_URL, expect.anything())
    })

    it.each([
        ["returns a non-ok status", () => Promise.resolve(errorResponse(httpStatus.NOT_FOUND, "Not Found"))],
        ["reports an unhealthy status", () => Promise.resolve(okResponse({status: "unhealthy"}))],
        ["throws", () => Promise.reject(new Error("Fetch failed"))],
    ])("Should fall back to the health check path when the supplied URL %s", async (_case, firstFetch) => {
        global.fetch = vi.fn().mockImplementationOnce(firstFetch).mockResolvedValueOnce(okResponse(HEALTHY_RESPONSE))

        const result: TestConnectionResult = await testConnection(EXAMPLE_URL)

        expect(result.success).toBe(true)
        expect(result.healthCheckResponse).toEqual(HEALTHY_RESPONSE)
        expect(global.fetch).toHaveBeenNthCalledWith(1, EXAMPLE_URL, expect.anything())
        expect(global.fetch).toHaveBeenNthCalledWith(2, FALLBACK_URL, expect.anything())
    })

    it("Should not double the slash when the supplied URL ends with one", async () => {
        global.fetch = vi
            .fn()
            .mockResolvedValueOnce(errorResponse(httpStatus.NOT_FOUND, "Not Found"))
            .mockResolvedValueOnce(okResponse(HEALTHY_RESPONSE))

        await testConnection(`${EXAMPLE_URL}/`)

        expect(global.fetch).toHaveBeenNthCalledWith(2, FALLBACK_URL, expect.anything())
    })

    it("Should fail and report the fallback error when both checks fail", async () => {
        global.fetch = vi
            .fn()
            .mockResolvedValueOnce(errorResponse(httpStatus.NOT_FOUND, "Not Found"))
            .mockResolvedValueOnce(errorResponse(httpStatus.SERVICE_UNAVAILABLE, "Service Unavailable"))

        const result: TestConnectionResult = await testConnection(EXAMPLE_URL)

        expect(result).toEqual({httpStatus: 503, statusText: "Service Unavailable", success: false})
        expect(global.fetch).toHaveBeenCalledTimes(2)
    })

    it("Should fail when both checks throw", async () => {
        global.fetch = vi.fn().mockRejectedValue(new Error("Fetch failed"))

        const result: TestConnectionResult = await testConnection(EXAMPLE_URL)

        expect(result).toEqual({statusText: "Fetch failed", success: false})
        expect(global.fetch).toHaveBeenCalledTimes(2)
    })

    it("Should abort each check and report failure when requests exceed the timeout", async () => {
        vi.useFakeTimers()

        // A fetch that only settles when its AbortSignal fires: simulates a hung request.
        global.fetch = vi.fn(
            (_url, options) =>
                new Promise<Response>((_resolve, reject) => {
                    options?.signal?.addEventListener("abort", () =>
                        reject(new DOMException("The operation was aborted", "AbortError"))
                    )
                })
        )

        const resultPromise = testConnection("https://slow.example.com")

        // Fire the 2.5s timeout for the root check, then for the fallback check.
        await vi.advanceTimersByTimeAsync(2500)
        await vi.advanceTimersByTimeAsync(2500)

        const result = await resultPromise
        expect(result.success).toBe(false)
        expect(result.statusText).toContain("aborted")
        expect(global.fetch).toHaveBeenNthCalledWith(
            2,
            `https://slow.example.com${HEALTH_CHECK_PATH}`,
            expect.anything()
        )
    })
})

describe("Controller/Agent/getAgentNetworks", () => {
    withStrictMocks()

    beforeEach(() => {
        oldFetch = global.fetch
    })

    afterEach(() => {
        global.fetch = oldFetch
    })

    it("Should fetch and return agent network names", async () => {
        const agents = LIST_NETWORKS_RESPONSE
        global.fetch = mockFetch({agents})
        const result = await getAgentNetworks(NEURO_SAN_EXAMPLE_URL)
        expect(result).toEqual(LIST_NETWORKS_RESPONSE)
        expect(global.fetch).toHaveBeenCalledExactlyOnceWith(
            `${NEURO_SAN_EXAMPLE_URL}${ApiPaths.ConciergeService_List}`
        )
    })
})

describe("Controller/Agent/sendChatQuery", () => {
    withStrictMocks()

    beforeEach(() => {
        oldFetch = global.fetch
    })

    afterEach(() => {
        global.fetch = oldFetch
    })

    const testQuery = "test query with special characters: !@#$%^&*()_+"
    const testUser = "test user"
    const chatContext = {chat_histories: [] as ChatHistory[]}
    const slyData = {login: testUser}

    const expectedRequestParams: ChatRequest = {
        chat_context: chatContext,
        // eslint-disable-next-line camelcase
        chat_filter: {chat_filter_type: ChatFilterChat_filter_type.MAXIMAL},
        user_message: {
            type: ChatMessageType.HUMAN,
            text: testQuery,
        },
        sly_data: slyData,
    }

    const runSentChatQueryTest = async (username: string | null, mockChunks: boolean) => {
        const abortSignal = new AbortController().signal
        const callbackMock = vi.fn()

        if (mockChunks) {
            vi.mocked(sendLlmRequest).mockImplementation(async (callback) => {
                callback("line 1 of mocked chunk data\nline 2 of mocked chunk data\n")
            })
        }

        await sendChatQuery(
            NEURO_SAN_EXAMPLE_URL,
            abortSignal,
            testQuery,
            TEST_AGENT_MATH_GUY,
            callbackMock,
            chatContext,
            slyData,
            username
        )

        expect(sendLlmRequest).toHaveBeenCalledTimes(1)
        expect(sendLlmRequest).toHaveBeenCalledWith(
            expect.any(Function),
            abortSignal,
            expect.stringMatching(new RegExp(`${TEST_AGENT_MATH_GUY}.*streaming_chat`, "u")),
            expectedRequestParams,
            null,
            null,
            username,
            StreamingUnit.Chunk
        )

        if (mockChunks) {
            expect(callbackMock).toHaveBeenCalledTimes(2)
            expect(callbackMock).toHaveBeenCalledWith("line 1 of mocked chunk data")
            expect(callbackMock).toHaveBeenCalledWith("line 2 of mocked chunk data")
        }

        return true
    }

    it.each([
        ["should correctly construct and send a request", TEST_USERNAME, true],
        ["should correctly send a request without a user ID", null, false],
    ])("%s", async (_desc, username, mockChunks) => {
        expect(await runSentChatQueryTest(username, mockChunks)).toBe(true)
    })
})

describe("Controller/Agent/getConnectivity", () => {
    withStrictMocks()

    beforeEach(() => {
        oldFetch = global.fetch
    })

    afterEach(() => {
        global.fetch = oldFetch
    })

    it("Should fetch and return connectivity info", async () => {
        const mockConnectivity = {connections: [{id: "foo"}]}
        global.fetch = mockFetch(mockConnectivity)
        const result = await getConnectivity(NEURO_SAN_EXAMPLE_URL, TEST_AGENT_MATH_GUY, TEST_USERNAME)
        expect(result).toEqual(mockConnectivity)
        expect(global.fetch).toHaveBeenCalledExactlyOnceWith(
            expect.stringContaining(TEST_AGENT_MATH_GUY),
            expect.objectContaining({
                method: "GET",
                headers: expect.objectContaining({
                    "Content-Type": "application/json",
                    user_id: TEST_USERNAME,
                }),
            })
        )
    })

    it("Should throw on non-ok response", async () => {
        const errorSpy = vi.spyOn(console, "error").mockImplementation(vi.fn())
        global.fetch = vi.fn(() =>
            Promise.resolve({
                ok: false,
                statusText: "Not Found",
                json: () => Promise.resolve({}),
            } as unknown as Response)
        )
        await expect(getConnectivity(NEURO_SAN_EXAMPLE_URL, TEST_AGENT_MATH_GUY, TEST_USERNAME)).rejects.toThrow(
            "Failed to send connectivity request: Not Found"
        )

        // Make sure getConnectivity logged the error to the console
        expect(errorSpy).toHaveBeenCalled()
    })

    it("Should strip the temporary/ prefix from the network name before calling the server", async () => {
        global.fetch = mockFetch({connections: []})

        await getConnectivity(
            NEURO_SAN_EXAMPLE_URL,
            `${TEMPORARY_NETWORK_FOLDER}/${TEST_AGENT_MATH_GUY}`,
            TEST_USERNAME
        )

        // The server doesn't know about the "temporary/" UI convention, so it must be removed from the path.
        expect(global.fetch).toHaveBeenCalledExactlyOnceWith(
            expect.stringContaining(TEST_AGENT_MATH_GUY),
            expect.anything()
        )
        expect(global.fetch).not.toHaveBeenCalledWith(
            expect.stringContaining(`${TEMPORARY_NETWORK_FOLDER}/`),
            expect.anything()
        )
    })
})

describe("Controller/Agent/getAgentFunction", () => {
    withStrictMocks()

    beforeEach(() => {
        oldFetch = global.fetch
    })

    afterEach(() => {
        global.fetch = oldFetch
    })

    it("Should fetch and return agent function info", async () => {
        const mockFunction = {description: "Does math"}
        global.fetch = mockFetch(mockFunction)
        const result = await getAgentFunction(NEURO_SAN_EXAMPLE_URL, TEST_AGENT_MATH_GUY, TEST_USERNAME)
        expect(result).toEqual(mockFunction)
        expect(global.fetch).toHaveBeenCalledExactlyOnceWith(
            expect.stringContaining(TEST_AGENT_MATH_GUY),
            expect.objectContaining({
                method: "GET",
                headers: expect.objectContaining({
                    "Content-Type": "application/json",
                    user_id: TEST_USERNAME,
                }),
            })
        )
    })

    it("Should fetch and return agent function info without user id", async () => {
        const mockFunction = {description: "Does math"}
        global.fetch = mockFetch(mockFunction)
        const result = await getAgentFunction(NEURO_SAN_EXAMPLE_URL, TEST_AGENT_MATH_GUY, null)
        expect(result).toEqual(mockFunction)
        expect(global.fetch).toHaveBeenCalledExactlyOnceWith(
            expect.stringContaining(TEST_AGENT_MATH_GUY),
            expect.objectContaining({
                method: "GET",
                headers: expect.objectContaining({
                    "Content-Type": "application/json",
                }),
            })
        )
    })

    it("Should throw on non-ok response", async () => {
        global.fetch = vi.fn(() =>
            Promise.resolve({
                ok: false,
                statusText: "Bad Request",
                json: () => Promise.resolve({}),
            } as unknown as Response)
        )
        await expect(getAgentFunction(NEURO_SAN_EXAMPLE_URL, TEST_AGENT_MATH_GUY, TEST_USERNAME)).rejects.toThrow(
            "Failed to send agent function request: Bad Request"
        )
    })
})

describe("Controller/Agent/sendNetworkDesignerRequest", () => {
    withStrictMocks()

    it("calls sendChatQuery with the designer agent ID and correct sly_data", async () => {
        const signal = new AbortController().signal
        const onChunk = vi.fn()
        const updated: AgentNetworkDefinitionEntry[] = [{origin: "myAgent", tools: [], instructions: "Do stuff."}]

        const sendRequestMock = vi.mocked(sendLlmRequest).mockImplementation(async (callback) => {
            callback("chunk1")
        })

        await sendNetworkDesignerRequest(
            NEURO_SAN_EXAMPLE_URL,
            signal,
            "myAgent",
            updated,
            "my_network",
            TEST_USERNAME,
            onChunk
        )

        expect(sendLlmRequest).toHaveBeenCalledTimes(1)
        const callArgs = sendRequestMock.mock.calls[0]
        const fetchUrl = callArgs[2]
        const requestBody = callArgs[3]
        expect(fetchUrl).toContain("agent_network_designer")
        expect(requestBody).toMatchObject({
            sly_data: expect.objectContaining({
                agent_network_definition: updated,
                agent_network_name: "my_network",
                skip_designer: true,
            }),
        })
        expect(onChunk).toHaveBeenCalledWith("chunk1")
    })

    it("omits agent_network_name from sly_data when not provided", async () => {
        const signal = new AbortController().signal
        const updated: AgentNetworkDefinitionEntry[] = [{origin: "myAgent", tools: []}]

        const sendLlmRequestMock = vi.mocked(sendLlmRequest).mockResolvedValue(undefined)

        await sendNetworkDesignerRequest(
            NEURO_SAN_EXAMPLE_URL,
            signal,
            "myAgent",
            updated,
            undefined,
            TEST_USERNAME,
            vi.fn()
        )

        const requestParams = sendLlmRequestMock.mock.calls[0][3]
        expect(requestParams).toHaveProperty("sly_data")
        expect(requestParams["sly_data"]).not.toHaveProperty("agent_network_name")
    })
})
