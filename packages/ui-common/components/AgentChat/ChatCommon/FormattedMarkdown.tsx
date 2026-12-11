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

import Box from "@mui/material/Box"
import {SxProps, Theme} from "@mui/material/styles"
import {motion, useReducedMotion} from "motion/react"
import {JSX as ReactJSX, ReactNode} from "react"
import ReactMarkdown from "react-markdown"
import SyntaxHighlighter, {SyntaxHighlighterProps} from "react-syntax-highlighter"
import rehypeRaw from "rehype-raw"
import rehypeSlug from "rehype-slug"
import remarkGfm from "remark-gfm"

import {hashString} from "../../../utils/text"

/**
 * The props for the FormattedMarkdown component.
 */
interface FormattedMarkdownProps {
    /**
     * The id for the div that will contain the formatted Markdown.
     */
    readonly id: string

    /**
     * The list of nodes to format. Each node can be a string or a React node.
     */
    readonly nodesList: ReactNode[]

    /**
     * The style to use for the syntax highlighter. @see SyntaxHighlighterThemes
     */
    readonly style: SyntaxHighlighterProps["style"]

    /**
     * Optional styles for the container. Aggregated Markdown blocks are wrapped in elements with the
     * `formatted-markdown-block` class, and code blocks carry a `data-language` attribute, so they can be targeted.
     */
    readonly sx?: SxProps<Theme>

    /**
     * Whether to wrap long lines in the Markdown.
     */
    readonly wrapLongLines: boolean

    /**
     * Whether the LLM response is still streaming into the last Markdown block. That block gets the `is-streaming`
     * class, so a caret can be painted at the end of its text.
     */
    readonly isAwaitingLlm?: boolean
}

// Spring for message entrances; layout animations use it too, so earlier messages glide as the list grows
const MESSAGE_SPRING = {type: "spring", stiffness: 380, damping: 30, mass: 0.8} as const

/**
 * Format the output to ensure that text nodes are formatted as Markdown but other nodes are passed along as-is.
 *
 * @param props The props for the component. @see FormattedMarkdownProps
 * @returns The formatted output. Consecutive string nodes will be aggregated and wrapped in a Markdown component,
 * while other nodes will be passed along as-is.
 */
export const FormattedMarkdown = ({
    id,
    nodesList,
    style,
    sx,
    wrapLongLines = false,
    isAwaitingLlm = false,
}: FormattedMarkdownProps): ReactJSX.Element => {
    const reduceMotion = useReducedMotion()
    const entrance = reduceMotion ? {opacity: 0} : {opacity: 0, y: 14, scale: 0.98}

    /**
     * Get the formatted output for a given string. The string is assumed to be in Markdown format.
     * @param stringToFormat The string to format.
     * @param index The index of the string in the nodes list. Used as "salt" to generate a unique key.
     * @returns The formatted Markdown.
     */
    const getFormattedMarkdown = (stringToFormat: string, index: number): ReactJSX.Element => (
        <ReactMarkdown
            key={`${hashString(stringToFormat)}-${index}`}
            rehypePlugins={[rehypeRaw, rehypeSlug]}
            remarkPlugins={[remarkGfm]}
            components={{
                code: (codeProps) => {
                    const {children, className, ...rest} = codeProps
                    const match = /language-(?<language>\w+)/u.exec(className || "")
                    return match ? (
                        <SyntaxHighlighter
                            PreTag="div"
                            data-language={match.groups["language"]}
                            id={`syntax-highlighter-${match.groups["language"]}`}
                            language={match.groups["language"]}
                            style={style}
                            wrapLongLines={wrapLongLines}
                        >
                            {String(children).replace(/\n$/u, "")}
                        </SyntaxHighlighter>
                    ) : (
                        <code
                            id={`code-${className}`}
                            {...rest}
                            className={className}
                            style={wrapLongLines ? {whiteSpace: "pre-wrap", wordBreak: "break-word"} : {}}
                        >
                            {children}
                        </code>
                    )
                },
                // Handle links specially since we want them to open in a new tab
                a: ({...codeProps}) => (
                    <a
                        {...codeProps}
                        id="reference-link"
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        {codeProps.children}
                    </a>
                ),
            }}
        >
            {stringToFormat}
        </ReactMarkdown>
    )

    const getNodeKey = (node: ReactNode, index: number): string => {
        // If it has a key, use that
        if (typeof node === "object" && node !== null && "key" in node && node.key !== null) {
            return `${node.key}-${index}`
        }

        // If not, do our best to synthesize a key
        return `${hashString(node?.toString() || "")}-${index}`
    }

    if (!nodesList || nodesList.length === 0) {
        return null
    }

    // Walk through the nodes list. If we encounter a string node, we'll aggregate it with other string nodes.
    const formattedOutput: ReactNode[] = []
    let currentTextNodes: string[] = []

    // Wrap each aggregated Markdown block in an element with a stable key (its ordinal), so that a block being
    // streamed into doesn't remount (and re-run its entrance animation) every time its text changes.
    let blockCount = 0
    let lastIsMarkdown = false
    const pushMarkdownBlock = (text: string, index: number, isLast: boolean) => {
        formattedOutput.push(
            <motion.div
                animate={{opacity: 1, y: 0, scale: 1}}
                className={`formatted-markdown-block${isLast && isAwaitingLlm ? " is-streaming" : ""}`}
                initial={entrance}
                key={`formatted-markdown-block-${blockCount}`}
                layout={reduceMotion ? false : "position"}
                transition={MESSAGE_SPRING}
            >
                {getFormattedMarkdown(text, index)}
            </motion.div>
        )
        blockCount += 1
        lastIsMarkdown = isLast
    }

    for (const [i, node] of nodesList.entries()) {
        // If it's a string node, aggregate it with other string nodes
        if (typeof node === "string") {
            currentTextNodes.push(node)
        } else {
            // Not a string node. Process any aggregated text nodes
            if (currentTextNodes.length > 0) {
                pushMarkdownBlock(currentTextNodes.join(""), i, false)
                currentTextNodes = []
            }

            // Not a string node. Add the node as-is
            const key = getNodeKey(node, i)

            formattedOutput.push(
                <motion.div
                    animate={{opacity: 1, y: 0, scale: 1}}
                    className="formatted-node"
                    initial={entrance}
                    key={key}
                    layout={reduceMotion ? false : "position"}
                    transition={MESSAGE_SPRING}
                >
                    {node}
                </motion.div>
            )
        }
    }

    // Process any remaining text nodes
    if (currentTextNodes.length > 0) {
        pushMarkdownBlock(currentTextNodes.join(""), nodesList.length, true)
    }

    return (
        <Box
            data-streaming={isAwaitingLlm && lastIsMarkdown ? "true" : undefined}
            id={id}
            sx={sx}
        >
            {formattedOutput}
        </Box>
    )
}
