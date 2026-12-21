// @ts-check

// enables IDEs to type check this config file.
// See: https://nextjs.org/docs/basic-features/typescript

import path from "node:path"

/* eslint-disable no-shadow */
const __dirname = import.meta.dirname
/* eslint-enable no-shadow */

// Next.js (Turbopack) inlines a per-page bootstrap script, so inline scripts must be allowed without a hash or nonce.
// The dev server also needs eval for React debugging and Fast Refresh.
const contentSecurityPolicy = Object.entries({
    "default-src": "'self'",
    "script-src": `'self' 'unsafe-inline' https://www.googletagmanager.com${
        process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""
    }`,
    // Emotion (MUI) injects <style> tags at runtime
    "style-src": "'self' 'unsafe-inline'",
    // Chat Markdown, avatars and logos show images from arbitrary hosts
    "img-src": "'self' data: blob: https:",
    "font-src": "'self' data:",
    // The Neuro SAN server URL can be changed in Settings, so any host can be the target
    "connect-src": "'self' https: http: wss: ws:",
    "object-src": "'none'",
    "base-uri": "'self'",
    "form-action": "'self'",
    "frame-ancestors": "'self'",
})
    .map(([directive, sources]) => `${directive} ${sources}`)
    .join("; ")

// Extra headers to be returned
// Gleaned from here: https://nextjs.org/docs/advanced-features/security-headers
const securityHeaders = [
    {
        key: "Strict-Transport-Security",
        value: "max-age=63072000; includeSubDomains; preload",
    },
    {
        key: "X-Content-Type-Options",
        value: "nosniff",
    },
    {
        key: "X-Frame-Options",
        value: "SAMEORIGIN",
    },
    {
        key: "X-XSS-Protection",
        value: "1; mode=block",
    },
    {
        key: "Content-Security-Policy",
        value: contentSecurityPolicy,
    },
]

const nextConfig: import("next").NextConfig = {
    transpilePackages: ["@cognizant-ai-lab/ui-common"],

    typescript: {
        // We check this elsewhere so disable during build
        ignoreBuildErrors: true,
    },

    output: "standalone",

    images: {
        // See: https://nextjs.org/docs/app/api-reference/components/image#remotepatterns
        remotePatterns: [
            {
                protocol: "https",
                hostname: "**avatars.githubusercontent.com",
                port: "",
            },
            {
                protocol: "https",
                hostname: "**gravatar.com",
                port: "",
            },
        ],
    },

    poweredByHeader: false,

    // Disable dev tools icon
    devIndicators: false,

    headers: async () => [
        {
            // Apply these headers to all routes in the application.
            source: "/:path*",
            headers: securityHeaders,
        },
    ],

    sassOptions: {
        includePaths: [path.join(__dirname, "styles")],
    },
}

// Seems to need to be exported for Next.js to pick it up
export default nextConfig
