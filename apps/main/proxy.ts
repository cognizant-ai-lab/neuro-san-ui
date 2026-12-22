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

import {NextRequest, NextResponse} from "next/server"

import {NEURO_SAN_DEV_COOKIE_ENV_VAR, NEURO_SAN_DEV_PROXY_PATH, NEURO_SAN_SERVER_URL_ENV_VAR} from "./Const"

/**
 * Reads the dev proxy's settings. The proxy is on only under `next dev`, and only when both values are set.
 * @returns The Neuro SAN server URL and the session cookie to send to it, or null when the proxy is off
 */
export const getNeuroSanDevProxySettings = (): {serverUrl: string; cookie: string} | null => {
    const serverUrl = process.env[NEURO_SAN_SERVER_URL_ENV_VAR]
    const cookie = process.env[NEURO_SAN_DEV_COOKIE_ENV_VAR]
    return process.env.NODE_ENV === "development" && serverUrl && cookie ? {serverUrl, cookie} : null
}

/**
 * Dev-only: forwards `/neuro-san-proxy/<path>` to `<NEURO_SAN_SERVER_URL>/<path>` with the ALB session cookie from
 * NEURO_SAN_DEV_COOKIE added. The request leaves from the server, so CORS and the browser's cookie rules don't apply.
 * When the proxy is off, the path isn't handled and gets a 404.
 */
export const proxy = (request: NextRequest): NextResponse => {
    const settings = getNeuroSanDevProxySettings()
    if (!settings) {
        return NextResponse.next()
    }

    const serverUrl = new URL(settings.serverUrl)
    const path = request.nextUrl.pathname.slice(NEURO_SAN_DEV_PROXY_PATH.length)
    const target = new URL(`${serverUrl.pathname.replace(/\/$/u, "")}${path}${request.nextUrl.search}`, serverUrl)

    // Shows each forwarded call in the `yarn dev` output. Never log the cookie.
    console.info(`Neuro SAN dev proxy: ${request.method} ${target.href}`)

    const headers = new Headers(request.headers)
    headers.set("cookie", settings.cookie)

    return NextResponse.rewrite(target, {request: {headers}})
}

// Must be a literal: Next.js reads it at build time. Keep in step with NEURO_SAN_DEV_PROXY_PATH.
export const config = {
    matcher: "/neuro-san-proxy/:path*",
}
