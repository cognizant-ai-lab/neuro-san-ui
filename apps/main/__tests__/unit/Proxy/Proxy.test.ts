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

import {NextRequest} from "next/server"

import {withStrictMocks} from "../../../../../__tests__/common/strictMocks"
import {NEURO_SAN_DEV_COOKIE_ENV_VAR, NEURO_SAN_DEV_PROXY_PATH, NEURO_SAN_SERVER_URL_ENV_VAR} from "../../../Const"
import {config, proxy} from "../../../proxy"

const COOKIE = "AWSELBAuthSessionCookie-0=abc; AWSELBAuthSessionCookie-1=def"

const makeRequest = (path: string): NextRequest =>
    new NextRequest(`http://localhost:3000${NEURO_SAN_DEV_PROXY_PATH}${path}`, {headers: {cookie: "browser=1"}})

describe("Neuro SAN dev proxy", () => {
    withStrictMocks()

    beforeEach(() => {
        vi.stubEnv("NODE_ENV", "development")
        vi.stubEnv(NEURO_SAN_SERVER_URL_ENV_VAR, "https://neuro-san.example.com")
        vi.stubEnv(NEURO_SAN_DEV_COOKIE_ENV_VAR, COOKIE)
    })

    afterEach(() => {
        vi.unstubAllEnvs()
    })

    it("only handles the proxy path", () => {
        expect(config.matcher).toBe(`${NEURO_SAN_DEV_PROXY_PATH}/:path*`)
    })

    it("forwards the request to the Neuro SAN server with the session cookie and logs it", () => {
        vi.spyOn(console, "info").mockImplementation(vi.fn())

        const response = proxy(makeRequest("/api/v1/list?x=1"))

        expect(response.headers.get("x-middleware-rewrite")).toBe("https://neuro-san.example.com/api/v1/list?x=1")
        expect(response.headers.get("x-middleware-request-cookie")).toBe(COOKIE)
        expect(console.info).toHaveBeenCalledExactlyOnceWith(
            "Neuro SAN dev proxy: GET https://neuro-san.example.com/api/v1/list?x=1"
        )
        expect(console.info).not.toHaveBeenCalledWith(expect.stringContaining("abc"))
    })

    it("keeps a path that is part of the server URL", () => {
        vi.spyOn(console, "info").mockImplementation(vi.fn())
        vi.stubEnv(NEURO_SAN_SERVER_URL_ENV_VAR, "https://example.com/neuro-san/")

        const response = proxy(makeRequest("/api/v1/healthz"))

        expect(response.headers.get("x-middleware-rewrite")).toBe("https://example.com/neuro-san/api/v1/healthz")
    })

    it.each([
        ["not running under next dev", "NODE_ENV", "production"],
        ["no cookie is set", NEURO_SAN_DEV_COOKIE_ENV_VAR, ""],
        ["no server URL is set", NEURO_SAN_SERVER_URL_ENV_VAR, ""],
    ])("passes the request through when %s", (_description, envVar, value) => {
        vi.stubEnv(envVar, value)

        const response = proxy(makeRequest("/api/v1/list"))

        expect(response.headers.get("x-middleware-rewrite")).toBeNull()
        expect(response.headers.get("x-middleware-next")).toBe("1")
    })
})
