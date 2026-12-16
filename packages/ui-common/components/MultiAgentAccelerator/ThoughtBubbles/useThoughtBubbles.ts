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

/**
 * State and behavior for the thought bubbles overlay: which bubbles are shown, their entrance timing, hover and
 * truncation state, and the coordinates of the lines connecting each bubble to its agents. The components in this
 * folder only render what this hook returns.
 */
import {useCallback, useEffect, useMemo, useRef, useState} from "react"

import {ChatMessageType, ConnectivityInfo} from "../../../generated/neuro-san/NeuroSanClient"
import {AgentConversation} from "../AgentConversations"
import {getFrontman} from "../AgentFlow/GraphStructure"

//#region: Types

/**
 * A conversation shown as a thought bubble, with the time it was added (used for expiry and eviction).
 */
export interface ThoughtBubbleEntry {
    readonly conversation: AgentConversation
    readonly addedAt: number
}

/**
 * Endpoints (viewport px) of a line from a bubble to one of its agents.
 */
interface ConnectingLine {
    readonly key: string
    readonly x1: number
    readonly y1: number
    readonly x2: number
    readonly y2: number
}

/**
 * Everything needed to render one bubble and its connecting lines.
 */
interface RenderableThoughtBubble {
    readonly id: string
    readonly text: string
    readonly index: number
    readonly animationDelay: number
    readonly isHovered: boolean
    readonly isTruncated: boolean
    /** Lines to draw, or empty when lines are not (yet) shown for this bubble. */
    readonly lines: ConnectingLine[]
}

interface UseThoughtBubblesOptions {
    readonly agentsInNetwork: readonly ConnectivityInfo[]
    readonly conversations?: AgentConversation[] | null
    readonly isAwaitingLlm?: boolean
}

interface UseThoughtBubblesResult {
    readonly bubbles: RenderableThoughtBubble[]
    readonly onHoverChange: (bubbleId: string | null) => void
    readonly registerLineRef: (lineKey: string, element: SVGLineElement | null) => void
    readonly registerTextRef: (bubbleId: string, element: HTMLDivElement | null) => void
}

//#endregion: Types

//#region: Constants

export const MAX_THOUGHT_BUBBLES = 5

// How long a bubble stays up (while streaming and not hovered)
export const THOUGHT_BUBBLE_TIMEOUT_MS = 10_000

// Layout of the bubble stack; used for the line fallback position when a bubble's DOM element is not found
export const BUBBLE_DISTANCE_FROM_RIGHT_EDGE = 20
export const BUBBLE_HEIGHT = 78
export const BUBBLE_HEIGHT_PLUS_SPACING = BUBBLE_HEIGHT + 10
export const BUBBLE_STACK_OFFSET_TOP = 70
export const BUBBLE_WIDTH = 260

// Delay between each bubble's entrance animation start
const LAYOUT_BUBBLES_ANIMATION_DELAY_MS = 120

// Delay before clearing the hover state when the mouse leaves, to prevent accidental unhover
const HOVER_CLEAR_DELAY_MS = 200

// How often to refresh the clock used for animation timing
const TICK_INTERVAL_MS = 250

// How often to check for expired bubbles
const EXPIRY_CHECK_INTERVAL_MS = 1000

//#endregion: Constants

//#region: Helpers

/**
 * DOM id of the bubble for a conversation.
 */
export const getBubbleId = (conversation: AgentConversation): string => `thought-bubble-${conversation.id}`

/**
 * Adds a bubble for each new conversation that has text and at least two agents. Skips conversations already
 * processed (by id) and conversations whose text matches an existing bubble. Keeps at most MAX_THOUGHT_BUBBLES,
 * dropping the oldest.
 * @param entries Current bubbles
 * @param conversations Incoming conversations
 * @param processedIds Conversation ids already turned into bubbles. Updated in place.
 * @param now Timestamp to record for added bubbles
 * @return The updated bubbles, or `entries` itself if nothing was added
 */
export const addConversations = (
    entries: readonly ThoughtBubbleEntry[],
    conversations: readonly AgentConversation[],
    processedIds: Set<string>,
    now: number
): readonly ThoughtBubbleEntry[] => {
    const processedText = new Set(entries.map(({conversation}) => conversation.text?.trim()).filter(Boolean))

    const added: ThoughtBubbleEntry[] = []
    for (const conversation of conversations) {
        const text = conversation.text?.trim()
        if (text && conversation.agents.size >= 2 && !processedText.has(text) && !processedIds.has(conversation.id)) {
            processedIds.add(conversation.id)
            processedText.add(text)
            added.push({conversation, addedAt: now})
        }
    }

    if (added.length === 0) return entries

    // Stable sort keeps insertion order for equal timestamps, so the oldest are at the front
    return [...entries, ...added].sort((a, b) => a.addedAt - b.addedAt).slice(-MAX_THOUGHT_BUBBLES)
}

/**
 * Removes bubbles older than THOUGHT_BUBBLE_TIMEOUT_MS, except the hovered one.
 * @return The remaining bubbles, or `entries` itself if none expired
 */
export const removeExpired = (
    entries: readonly ThoughtBubbleEntry[],
    hoveredBubbleId: string | null,
    now: number
): readonly ThoughtBubbleEntry[] => {
    const remaining = entries.filter(
        ({conversation, addedAt}) =>
            getBubbleId(conversation) === hoveredBubbleId || now - addedAt < THOUGHT_BUBBLE_TIMEOUT_MS
    )
    return remaining.length === entries.length ? entries : remaining
}

/**
 * Orders bubbles whose first two agents include the frontman first, keeping the relative order otherwise.
 */
export const sortFrontmanFirst = (
    conversations: readonly AgentConversation[],
    frontmanId: string | undefined
): AgentConversation[] => {
    if (!frontmanId) return [...conversations]
    const involvesFrontman = (conversation: AgentConversation) =>
        [...conversation.agents].slice(0, 2).includes(frontmanId)
    return [
        ...conversations.filter((conversation) => involvesFrontman(conversation)),
        ...conversations.filter((conversation) => !involvesFrontman(conversation)),
    ]
}

/**
 * Agents taking part in any current conversation. Lines are only drawn to these.
 */
export const getActiveAgentIds = (conversations: readonly AgentConversation[] | null | undefined): Set<string> =>
    new Set((conversations ?? []).flatMap((conversation) => [...conversation.agents]))

/**
 * Measures the lines from a bubble (left edge, vertical center) to the center of each of its active agents' nodes.
 * HUMAN bubbles get no lines.
 */
const measureLines = (
    conversation: AgentConversation,
    bubbleIndex: number,
    activeAgentIds: Set<string>
): ConnectingLine[] => {
    if (conversation.type === ChatMessageType.HUMAN) return []

    const bubbleId = getBubbleId(conversation)
    const bubbleElement = document.querySelector(`[data-bubble-id="${CSS.escape(bubbleId)}"]`)
    let bubbleX: number
    let bubbleY: number
    if (bubbleElement) {
        const bubbleRect = bubbleElement.getBoundingClientRect()
        bubbleX = Math.round(bubbleRect.left)
        bubbleY = Math.round(bubbleRect.top + bubbleRect.height / 2)
    } else {
        // Fallback: approximate viewport position
        bubbleX = window.innerWidth - BUBBLE_DISTANCE_FROM_RIGHT_EDGE - BUBBLE_WIDTH
        bubbleY = BUBBLE_STACK_OFFSET_TOP + bubbleIndex * BUBBLE_HEIGHT_PLUS_SPACING + BUBBLE_HEIGHT / 2
    }

    // Agents with no node on the graph (e.g. not in the displayed network) get no line
    return [...conversation.agents]
        .filter((agentId) => activeAgentIds.has(agentId))
        .flatMap((agentId) => {
            const agentElement = document.querySelector(`[data-id="${CSS.escape(agentId)}"].react-flow__node`)
            if (!agentElement) return []

            const agentRect = agentElement.getBoundingClientRect()
            return [
                {
                    key: `${bubbleId}-${agentId}`,
                    x1: bubbleX,
                    y1: bubbleY,
                    x2: Math.round(agentRect.left + agentRect.width / 2),
                    y2: Math.round(agentRect.top + agentRect.height / 2),
                },
            ]
        })
}

//#endregion: Helpers

/**
 * Turns the current agent conversations into thought bubbles. See the module comment.
 */
export const useThoughtBubbles = ({
    agentsInNetwork,
    conversations,
    isAwaitingLlm = false,
}: UseThoughtBubblesOptions): UseThoughtBubblesResult => {
    //#region: Bubble list

    const [entries, setEntries] = useState<readonly ThoughtBubbleEntry[]>([])

    // Conversation ids already turned into bubbles, so expired bubbles are not re-added
    const processedIdsRef = useRef<Set<string>>(new Set())

    // Once all bubbles are gone, allow their conversations to show again. Declared before the add effect so that on
    // mount it runs first and does not wipe the ids the add effect has just recorded.
    useEffect(() => {
        if (entries.length === 0) {
            processedIdsRef.current.clear()
        }
    }, [entries.length])

    // Add bubbles for incoming conversations
    useEffect(() => {
        if (!conversations?.length) return
        const now = Date.now()
        setEntries((prev) => addConversations(prev, conversations, processedIdsRef.current, now))
    }, [conversations])

    // Clear the bubbles when streaming ends
    const wasAwaitingLlmRef = useRef(isAwaitingLlm)
    useEffect(() => {
        if (wasAwaitingLlmRef.current && !isAwaitingLlm) {
            setEntries([])
        }
        wasAwaitingLlmRef.current = isAwaitingLlm
    }, [isAwaitingLlm])

    //#endregion: Bubble list

    //#region: Hover

    const [hoveredBubbleId, setHoveredBubbleId] = useState<string | null>(null)
    const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

    const onHoverChange = useCallback((bubbleId: string | null) => {
        if (hoverTimeoutRef.current) {
            clearTimeout(hoverTimeoutRef.current)
            hoverTimeoutRef.current = null
        }

        if (bubbleId === null) {
            hoverTimeoutRef.current = setTimeout(() => setHoveredBubbleId(null), HOVER_CLEAR_DELAY_MS)
        } else {
            setHoveredBubbleId(bubbleId)
        }
    }, [])

    //#endregion: Hover

    //#region: Expiry

    // Refs so the expiry interval is created once and reads the latest values
    const isAwaitingLlmRef = useRef(isAwaitingLlm)
    const hoveredBubbleIdRef = useRef(hoveredBubbleId)
    useEffect(() => {
        isAwaitingLlmRef.current = isAwaitingLlm
        hoveredBubbleIdRef.current = hoveredBubbleId
    })

    // Remove expired bubbles while streaming; the hovered bubble never expires
    useEffect(() => {
        const interval = setInterval(() => {
            if (!isAwaitingLlmRef.current) return
            const now = Date.now()
            setEntries((prev) => removeExpired(prev, hoveredBubbleIdRef.current, now))
        }, EXPIRY_CHECK_INTERVAL_MS)

        return () => clearInterval(interval)
    }, [])

    //#endregion: Expiry

    //#region: Entrance

    // A clock that can be read during render (Date.now() is impure). Refreshed on an interval.
    const [time, setTime] = useState(() => Date.now())
    useEffect(() => {
        const interval = setInterval(() => setTime(Date.now()), TICK_INTERVAL_MS)
        return () => clearInterval(interval)
    }, [])

    const frontmanId = useMemo(() => getFrontman(agentsInNetwork)?.origin, [agentsInNetwork])

    const sortedConversations = useMemo(
        () =>
            sortFrontmanFirst(
                entries.map(({conversation}) => conversation),
                frontmanId
            ),
        [entries, frontmanId]
    )

    // When each bubble entered, by bubble id. Insertion order is the display order, and enteredAt holds back the
    // connecting lines until the bubble's entrance delay has passed.
    const [enteredAt, setEnteredAt] = useState<ReadonlyMap<string, number>>(() => new Map())

    useEffect(() => {
        const currentIds = new Set(sortedConversations.map((conversation) => getBubbleId(conversation)))

        setEnteredAt((prev) => {
            // Keep the bubbles still present (in their order), then append new ones entering now
            const next = new Map([...prev].filter(([id]) => currentIds.has(id)))
            currentIds.forEach((id) => {
                if (!next.has(id)) next.set(id, time)
            })
            const isUnchanged = next.size === prev.size && [...next.keys()].every((id) => prev.has(id))
            return isUnchanged ? prev : next
        })
    }, [sortedConversations, time])

    // Clear a pending hover timeout on unmount
    useEffect(
        () => () => {
            if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current)
        },
        []
    )

    // Bubbles to render, in display order
    const renderableConversations = useMemo(
        () =>
            [...enteredAt.keys()]
                .map((id) => sortedConversations.find((conversation) => getBubbleId(conversation) === id))
                .filter((conversation) => conversation !== undefined),
        [enteredAt, sortedConversations]
    )

    //#endregion: Entrance

    //#region: Truncation

    // Text elements by bubble id, measured to see whether their text overflows the collapsed bubble
    const textElementsRef = useRef<Map<string, HTMLDivElement>>(new Map())
    const registerTextRef = useCallback((bubbleId: string, element: HTMLDivElement | null) => {
        if (element) {
            textElementsRef.current.set(bubbleId, element)
        } else {
            textElementsRef.current.delete(bubbleId)
        }
    }, [])

    const [truncatedBubbles, setTruncatedBubbles] = useState<Set<string>>(() => new Set())

    // Measure once the bubbles have rendered, only when nothing is hovered (so expanded bubbles are not measured)
    useEffect(() => {
        if (hoveredBubbleId !== null) return

        const newTruncated = new Set<string>()
        textElementsRef.current.forEach((element, bubbleId) => {
            if (element.scrollHeight > element.clientHeight) {
                newTruncated.add(bubbleId)
            }
        })

        setTruncatedBubbles((prev) =>
            prev.size === newTruncated.size && [...newTruncated].every((id) => prev.has(id)) ? prev : newTruncated
        )
    }, [hoveredBubbleId, renderableConversations])

    //#endregion: Truncation

    //#region: Connecting lines

    const activeAgentIds = useMemo(() => getActiveAgentIds(conversations), [conversations])

    // Lines are shown once the bubble's entrance delay has passed
    const shouldShowLines = useCallback(
        (bubbleId: string, index: number, now: number) =>
            now - (enteredAt.get(bubbleId) ?? 0) >= index * LAYOUT_BUBBLES_ANIMATION_DELAY_MS,
        [enteredAt]
    )

    // Line elements by key, so positions can be updated without re-rendering
    const lineElementsRef = useRef<Map<string, SVGLineElement>>(new Map())
    const registerLineRef = useCallback((lineKey: string, element: SVGLineElement | null) => {
        if (element) {
            lineElementsRef.current.set(lineKey, element)
        } else {
            lineElementsRef.current.delete(lineKey)
        }
    }, [])

    // Re-measure all lines and write the positions straight to the line elements
    const updateAllLines = useCallback(() => {
        try {
            renderableConversations.forEach((conversation, index) => {
                const bubbleId = getBubbleId(conversation)
                if (!shouldShowLines(bubbleId, index, time)) return

                measureLines(conversation, index, activeAgentIds).forEach(({key, x1, y1, x2, y2}) => {
                    const lineElement = lineElementsRef.current.get(key)
                    if (lineElement) {
                        lineElement.setAttribute("x1", String(x1))
                        lineElement.setAttribute("y1", String(y1))
                        lineElement.setAttribute("x2", String(x2))
                        lineElement.setAttribute("y2", String(y2))
                    }
                })
            })
        } catch (error) {
            // Don't let a DOM measurement error break the app
            console.error("ThoughtBubbles: updateAllLines error", error)
        }
    }, [activeAgentIds, renderableConversations, shouldShowLines, time])

    // Update lines after paint and on resize. While streaming, keep them in sync every frame.
    useEffect(() => {
        let isMounted = true
        let scheduledFrame: number | null = null
        let streamingFrame: number | null = null

        const schedule = () => {
            if (scheduledFrame != null) return
            scheduledFrame = requestAnimationFrame(() => {
                scheduledFrame = null
                if (isMounted) updateAllLines()
            })
        }

        schedule()

        const resizeObserver = new ResizeObserver(schedule)
        resizeObserver.observe(document.body)
        window.addEventListener("resize", schedule)

        if (isAwaitingLlm) {
            const loop = () => {
                updateAllLines()
                streamingFrame = requestAnimationFrame(loop)
            }
            streamingFrame = requestAnimationFrame(loop)
        }

        return () => {
            isMounted = false
            if (scheduledFrame != null) cancelAnimationFrame(scheduledFrame)
            if (streamingFrame != null) cancelAnimationFrame(streamingFrame)
            resizeObserver.disconnect()
            window.removeEventListener("resize", schedule)
        }
    }, [isAwaitingLlm, updateAllLines])

    //#endregion: Connecting lines

    const bubbles: RenderableThoughtBubble[] = renderableConversations.map((conversation, index) => {
        const id = getBubbleId(conversation)
        return {
            id,
            text: conversation.text,
            index,
            animationDelay: index * LAYOUT_BUBBLES_ANIMATION_DELAY_MS,
            isHovered: hoveredBubbleId === id,
            isTruncated: truncatedBubbles.has(id),
            lines: shouldShowLines(id, index, time) ? measureLines(conversation, index, activeAgentIds) : [],
        }
    })

    return {bubbles, onHoverChange, registerLineRef, registerTextRef}
}
