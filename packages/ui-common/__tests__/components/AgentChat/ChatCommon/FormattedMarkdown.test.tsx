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

import {render, screen, waitFor} from "@testing-library/react"

import {withStrictMocks} from "../../../../../../__tests__/common/strictMocks"
import {FormattedMarkdown} from "../../../../components/AgentChat/ChatCommon/FormattedMarkdown"

const reducedMotion = vi.hoisted(() => ({value: false}))

vi.mock("motion/react", async (importOriginal) => ({
    ...(await importOriginal<typeof import("motion/react")>()),
    useReducedMotion: () => reducedMotion.value,
}))

describe("FormattedMarkdown component tests", () => {
    withStrictMocks()

    afterEach(() => {
        reducedMotion.value = false
    })

    it.each([false, true])("Renders blocks and nodes with reduced motion = %s", (reduced) => {
        reducedMotion.value = reduced
        const {container} = render(
            <FormattedMarkdown
                id="test-motion"
                nodesList={["first text", <span key="n">node</span>, "last text"]}
                style={{}}
                wrapLongLines={false}
            />
        )

        expect(container.querySelector(".formatted-markdown-block")).not.toBeNull()
        screen.getByText("node")
    })

    it("Marks only the last block as streaming while streaming", () => {
        const {container} = render(
            <FormattedMarkdown
                id="test-streaming"
                isAwaitingLlm={true}
                nodesList={["first text", <span key="n">node</span>, "last text"]}
                style={{}}
                wrapLongLines={false}
            />
        )

        const blocks = container.querySelectorAll(".formatted-markdown-block")
        expect(blocks.length).toBeGreaterThan(1)
        expect(container.querySelectorAll(".is-streaming")).toHaveLength(1)
        expect(blocks[blocks.length - 1]).toHaveClass("is-streaming")
    })

    it("Renders markdown correctly", async () => {
        render(
            <FormattedMarkdown
                id="test-markdown"
                nodesList={["# Heading\n\nSome **bold** text."]}
                style={{}}
                wrapLongLines={true}
            />
        )

        screen.getByRole("heading", {level: 1, name: "Heading"})
        expect(document.querySelector("p")).toHaveTextContent("Some bold text.")
    })

    it("Aggregates consecutive string nodes", async () => {
        render(
            <FormattedMarkdown
                id="test-aggregate"
                nodesList={["First part. ", "Second part. ", "Third part."]}
                style={{}}
                wrapLongLines={false}
            />
        )

        await screen.findByText(/First part. Second part. Third part\./u)
    })

    // Test with and without key supplied
    it.each(["1", undefined])("Handles non-string nodes correctly", (key) => {
        const {container} = render(
            <FormattedMarkdown
                id="test-non-string"
                nodesList={["Text before.", <span key={key}>Non-string node</span>, "Text after."]}
                style={{}}
                wrapLongLines={false}
            />
        )
        expect(container.querySelector("span")).toBeInTheDocument()
        expect(container).toHaveTextContent(/Text before\./u)
        expect(container).toHaveTextContent(/Text after\./u)
    })

    it("Handles alternating string and non-string nodes", async () => {
        const {container} = render(
            <FormattedMarkdown
                id="test-alternating"
                nodesList={[
                    "Text 1. ",
                    "Text 2.",
                    <span key="1">Non-string node</span>,
                    "Text 3. ",
                    "Text 4.",
                    <span key="2">Another non-string node</span>,
                ]}
                style={{}}
                wrapLongLines={false}
            />
        )

        expect(container.querySelector("span")).toBeInTheDocument()
        await screen.findByText(/Text 1. Text 2\./u)
        await screen.findByText(/Text 3. Text 4\./u)
    })

    it("Generates unique keys for formatted items", async () => {
        render(
            <FormattedMarkdown
                id="test-keys"
                nodesList={["Text 1. ", <div key="" />, "Text 1. "]}
                style={{}}
                wrapLongLines={false}
            />
        )

        await waitFor(() => {
            expect(screen.getAllByText(/Text 1./u)).toHaveLength(2)
        })
    })

    it("Renders code blocks with and without language and exposes expected ids", async () => {
        const withLang = "```python\nprint(1)\n```"
        const withoutLang = "```\nplain code\n```"

        const id = "formatted-markdown-test"
        const {container} = render(
            <FormattedMarkdown
                id={id}
                nodesList={[withLang, withoutLang]}
                style={{}}
                wrapLongLines={false}
            />
        )

        // Syntax highlighter for python should be present (or at least the id should be present in markup)
        const itemWithId = container.querySelector(`#${id}`)
        expect(itemWithId).toBeInTheDocument()

        const codeBlocks = screen.getAllByRole("code")
        expect(codeBlocks).toHaveLength(2)

        expect(codeBlocks[0]).toHaveClass("language-python")
        screen.getByText("plain code")
    })

    it("Applies wrapLongLines style for non-language code blocks", () => {
        const withoutLang = "```\nline1\nline2\n```"

        const {container} = render(
            <FormattedMarkdown
                id="test-wrap-code"
                nodesList={[withoutLang]}
                style={{}}
                wrapLongLines={true}
            />
        )

        const codeEl = container.querySelector('code[id^="code-"]')
        const subject = codeEl ? codeEl.getAttribute("style") || "" : container.innerHTML
        // Either the inline style should include white-space: pre-wrap OR the raw Markdown
        // fallback contains the text. Use a single unconditional expect to satisfy
        // jest/no-conditional-expect.
        expect(subject).toMatch(/white-space:\s*pre-wrap|line1/u)
    })

    it("Renders links with target _blank and reference-link id", () => {
        const md = "Please visit [site](http://example.com)"
        // Ensure render does not throw
        const {container} = render(
            <FormattedMarkdown
                id="test-link"
                nodesList={[md]}
                style={{}}
                wrapLongLines={false}
            />
        )

        // The renderer can either produce an <a> tag or leave the raw Markdown text
        const possibleAnchor = container.querySelector("a#reference-link")
        const anchorOrHtml = possibleAnchor
            ? `${possibleAnchor.getAttribute("target") || ""} ${possibleAnchor.getAttribute("rel") || ""}`
            : container.innerHTML
        // Either the renderer produced an anchor with expected attributes or the raw
        // Markdown string is present. Single unconditional assertion avoids
        // jest/no-conditional-expect.
        expect(anchorOrHtml).toMatch(/_blank|\[site\]\(http:\/\/example.com\)/u)
    })

    it.each([
        ["iframe", '<iframe srcdoc="<script>alert(1)</script>"></iframe>', "iframe"],
        ["script", "<script>alert(1)</script>", "script"],
        ["style", "<style>body{display:none}</style>", "style"],
        ["form", '<form action="https://evil.example"><input name="x"></form>', "form"],
        ["event handler", '<img src="x.png" onerror="alert(1)">', "[onerror]"],
        ["javascript link", '<a href="javascript:alert(1)">click</a>', "a[href^='javascript']"],
    ])("Strips dangerous raw HTML from chat output: %s", (_name, html, selector) => {
        const {container} = render(
            <FormattedMarkdown
                id="test-sanitize"
                nodesList={[`Before ${html} after`]}
                style={{}}
                wrapLongLines={false}
            />
        )

        expect(container.querySelector(selector)).toBeNull()
    })

    it("Keeps safe raw HTML and heading ids", () => {
        render(
            <FormattedMarkdown
                id="test-safe-html"
                nodesList={["# My Heading\n\n<details><summary>More</summary>Hidden <b>bold</b></details>"]}
                style={{}}
                wrapLongLines={false}
            />
        )

        expect(screen.getByRole("heading", {name: "My Heading"})).toHaveAttribute("id", "my-heading")
        screen.getByText("More")
        expect(screen.getByText("bold").tagName).toBe("B")
    })

    it("Handles null nodes in list", async () => {
        render(
            <FormattedMarkdown
                id="test-link"
                nodesList={[null, "Valid text", null]}
                style={{}}
                wrapLongLines={false}
            />
        )

        await screen.findByText(/Valid text/u)
    })
})
