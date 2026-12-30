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

import {act, renderHook} from "@testing-library/react"

import {withStrictMocks} from "../../../../../../__tests__/common/strictMocks"
import {AgentConversation} from "../../../../components/MultiAgentAccelerator/AgentConversations"
import {
    addConversations,
    getActiveAgentIds,
    getBubbleId,
    MAX_THOUGHT_BUBBLES,
    removeExpired,
    sortFrontmanFirst,
    THOUGHT_BUBBLE_TIMEOUT_MS,
    ThoughtBubbleEntry,
    useThoughtBubbles,
} from "../../../../components/MultiAgentAccelerator/ThoughtBubbles/useThoughtBubbles"
import {ChatMessageType, ConnectivityInfo} from "../../../../generated/neuro-san/NeuroSanClient"

const FRONTMAN = "frontman"
const AGENT_1 = "agent1"
const AGENT_2 = "agent2"
const AGENT_3 = "agent3"

// Matches the hook's private constants
const HOVER_CLEAR_DELAY_MS = 200
const EXPIRY_CHECK_INTERVAL_MS = 1000
const BUBBLE_ANIMATION_DELAY_MS = 120

const AGENTS_IN_NETWORK: ConnectivityInfo[] = [
    {origin: FRONTMAN, tools: [AGENT_1, AGENT_2]},
    {origin: AGENT_1, tools: [AGENT_3]},
    {origin: AGENT_2},
    {origin: AGENT_3},
]

const makeConversation = (
    id: string,
    text: string | undefined = `Message ${id}`,
    agents: string[] = [AGENT_1, AGENT_2],
    type: ChatMessageType = ChatMessageType.AGENT
): AgentConversation => ({
    id,
    agents: new Set(agents),
    startedAt: new Date(),
    text,
    type,
})

const makeEntry = (conversation: AgentConversation, addedAt: number): ThoughtBubbleEntry => ({conversation, addedAt})

const getConversationIds = (entries: readonly ThoughtBubbleEntry[]): string[] =>
    entries.map(({conversation}) => conversation.id)

describe("useThoughtBubbles helpers", () => {
    withStrictMocks()

    describe("getBubbleId", () => {
        it("Should derive the bubble id from the conversation id", () => {
            expect(getBubbleId(makeConversation("conv-1"))).toBe("thought-bubble-conv-1")
        })
    })

    describe("addConversations", () => {
        it.each<[string, AgentConversation]>([
            ["no text", {...makeConversation("c"), text: undefined}],
            ["empty text", makeConversation("c", "")],
            ["whitespace-only text", makeConversation("c", "   \n\t  ")],
            ["a single agent", makeConversation("c", "Hello", [AGENT_1])],
            ["no agents", makeConversation("c", "Hello", [])],
        ])("Should ignore a conversation with %s", (_description, conversation) => {
            const entries: ThoughtBubbleEntry[] = []
            const processedIds = new Set<string>()

            const result = addConversations(entries, [conversation], processedIds, 0)

            expect(result).toBe(entries)
            expect(processedIds.size).toBe(0)
        })

        it("Should add a conversation with text and at least two agents, and record it as processed", () => {
            const conversation = makeConversation("c1", "Hello", [AGENT_1, AGENT_2, AGENT_3])
            const processedIds = new Set<string>()

            const result = addConversations([], [conversation], processedIds, 42)

            expect(result).toEqual([{conversation, addedAt: 42}])
            expect(processedIds).toEqual(new Set(["c1"]))
        })

        it("Should skip conversations whose trimmed text matches an existing bubble or one in the same batch", () => {
            const existing = makeEntry(makeConversation("c1", "Same text"), 0)

            const result = addConversations(
                [existing],
                [
                    makeConversation("c2", "  Same text  "),
                    makeConversation("c3", "New text"),
                    makeConversation("c4", "New text\n"),
                ],
                new Set(["c1"]),
                1
            )

            expect(getConversationIds(result)).toEqual(["c1", "c3"])
        })

        it("Should treat text case as significant when deduplicating", () => {
            const result = addConversations(
                [],
                [makeConversation("c1", "TEST MESSAGE"), makeConversation("c2", "test message")],
                new Set(),
                0
            )

            expect(getConversationIds(result)).toEqual(["c1", "c2"])
        })

        it("Should skip conversations already processed, even with different text", () => {
            const conversation = makeConversation("c1", "Hello")
            const entries: ThoughtBubbleEntry[] = []

            const result = addConversations(entries, [conversation, conversation], new Set(["c1"]), 0)

            expect(result).toBe(entries)
        })

        it("Should add the same conversation only once when it appears twice in a batch", () => {
            const conversation = makeConversation("c1", "Hello")

            const result = addConversations([], [conversation, conversation], new Set(), 0)

            expect(getConversationIds(result)).toEqual(["c1"])
        })

        it(`Should keep at most ${MAX_THOUGHT_BUBBLES} bubbles, dropping the oldest`, () => {
            const entries = Array.from({length: MAX_THOUGHT_BUBBLES}, (_, index) =>
                makeEntry(makeConversation(`old-${index}`), MAX_THOUGHT_BUBBLES - index)
            )

            const result = addConversations(entries, [makeConversation("new")], new Set(), 100)

            expect(result).toHaveLength(MAX_THOUGHT_BUBBLES)
            // old-4 has the smallest timestamp, so it is the one dropped; the rest are sorted oldest first
            expect(getConversationIds(result)).toEqual(["old-3", "old-2", "old-1", "old-0", "new"])
        })

        it("Should drop the earliest conversations of a batch that exceeds the limit", () => {
            const conversations = Array.from({length: MAX_THOUGHT_BUBBLES + 1}, (_, index) =>
                makeConversation(`c${index}`)
            )

            const result = addConversations([], conversations, new Set(), 0)

            expect(getConversationIds(result)).toEqual(["c1", "c2", "c3", "c4", "c5"])
        })
    })

    describe("removeExpired", () => {
        const fresh = makeEntry(makeConversation("fresh"), THOUGHT_BUBBLE_TIMEOUT_MS)
        const expired = makeEntry(makeConversation("expired"), 0)

        it("Should remove bubbles that have been shown for the timeout or longer", () => {
            expect(getConversationIds(removeExpired([fresh, expired], null, THOUGHT_BUBBLE_TIMEOUT_MS))).toEqual([
                "fresh",
            ])
        })

        it("Should keep the hovered bubble even when it has expired", () => {
            const result = removeExpired([fresh, expired], getBubbleId(expired.conversation), THOUGHT_BUBBLE_TIMEOUT_MS)

            expect(getConversationIds(result)).toEqual(["fresh", "expired"])
        })

        it("Should return the same list when nothing expired", () => {
            const entries = [fresh, expired]

            expect(removeExpired(entries, null, THOUGHT_BUBBLE_TIMEOUT_MS - 1)).toBe(entries)
        })
    })

    describe("sortFrontmanFirst", () => {
        const notFrontman = makeConversation("not-frontman", "a", [AGENT_1, AGENT_2])
        const frontmanFirst = makeConversation("frontman-first", "b", [FRONTMAN, AGENT_1])
        const frontmanSecond = makeConversation("frontman-second", "c", [AGENT_2, FRONTMAN])
        const frontmanThird = makeConversation("frontman-third", "d", [AGENT_1, AGENT_3, FRONTMAN])

        it("Should put conversations involving the frontman as one of the first two agents first", () => {
            const result = sortFrontmanFirst([notFrontman, frontmanFirst, frontmanThird, frontmanSecond], FRONTMAN)

            expect(result.map(({id}) => id)).toEqual([
                "frontman-first",
                "frontman-second",
                "not-frontman",
                "frontman-third",
            ])
        })

        it("Should keep the order when there is no frontman", () => {
            const conversations = [notFrontman, frontmanFirst]

            const result = sortFrontmanFirst(conversations, undefined)

            expect(result).toEqual(conversations)
            expect(result).not.toBe(conversations)
        })
    })

    describe("getActiveAgentIds", () => {
        it.each<{conversations: AgentConversation[] | null | undefined}>([
            {conversations: null},
            {conversations: undefined},
            {conversations: []},
        ])("Should return no agents for $conversations", ({conversations}) => {
            expect(getActiveAgentIds(conversations)).toEqual(new Set())
        })

        it("Should return every agent in any conversation", () => {
            const result = getActiveAgentIds([
                makeConversation("c1", "a", [AGENT_1, AGENT_2]),
                makeConversation("c2", "b", [AGENT_2, AGENT_3]),
            ])

            expect(result).toEqual(new Set([AGENT_1, AGENT_2, AGENT_3]))
        })
    })
})

describe("useThoughtBubbles", () => {
    withStrictMocks()

    interface HookProps {
        readonly agentsInNetwork?: ConnectivityInfo[]
        readonly conversations?: AgentConversation[] | null
        readonly isAwaitingLlm?: boolean
    }

    const renderThoughtBubbles = (initialProps: HookProps) =>
        renderHook(
            ({agentsInNetwork = [], conversations, isAwaitingLlm}: HookProps) =>
                useThoughtBubbles({agentsInNetwork, conversations, isAwaitingLlm}),
            {initialProps}
        )

    const advance = (ms: number) =>
        act(() => {
            vi.advanceTimersByTime(ms)
        })

    beforeEach(() => {
        vi.useFakeTimers()
    })

    it("Should show a bubble for each conversation with text and at least two agents", () => {
        const {result} = renderThoughtBubbles({
            conversations: [
                makeConversation("c1", "First"),
                makeConversation("c2", ""),
                makeConversation("c3", "Lonely", [AGENT_1]),
                makeConversation("c4", "Second", [AGENT_2, AGENT_3]),
            ],
        })

        expect(result.current.bubbles).toEqual([
            expect.objectContaining({id: "thought-bubble-c1", text: "First", index: 0, animationDelay: 0}),
            expect.objectContaining({
                id: "thought-bubble-c4",
                text: "Second",
                index: 1,
                animationDelay: BUBBLE_ANIMATION_DELAY_MS,
            }),
        ])
    })

    it.each<{conversations: AgentConversation[] | null | undefined}>([
        {conversations: null},
        {conversations: undefined},
        {conversations: []},
    ])("Should show no bubbles when conversations is $conversations", ({conversations}) => {
        const {result} = renderThoughtBubbles({conversations})

        expect(result.current.bubbles).toEqual([])
    })

    it("Should add bubbles as new conversations arrive, deduplicating by text", () => {
        const first = makeConversation("c1", "Hello")
        const {result, rerender} = renderThoughtBubbles({conversations: [first]})

        rerender({conversations: [first, makeConversation("c2", " Hello "), makeConversation("c3", "World")]})

        expect(result.current.bubbles.map(({text}) => text)).toEqual(["Hello", "World"])
    })

    it("Should keep bubbles when conversations go away", () => {
        const {result, rerender} = renderThoughtBubbles({conversations: [makeConversation("c1")], isAwaitingLlm: true})

        rerender({conversations: null, isAwaitingLlm: true})

        expect(result.current.bubbles).toHaveLength(1)
    })

    it(`Should show at most ${MAX_THOUGHT_BUBBLES} bubbles, dropping the oldest`, () => {
        const conversations = Array.from({length: MAX_THOUGHT_BUBBLES}, (_, index) => makeConversation(`c${index}`))
        const {result, rerender} = renderThoughtBubbles({conversations})

        advance(1)
        rerender({conversations: [...conversations, makeConversation("newest")]})

        expect(result.current.bubbles.map(({id}) => id)).toEqual([
            "thought-bubble-c1",
            "thought-bubble-c2",
            "thought-bubble-c3",
            "thought-bubble-c4",
            "thought-bubble-newest",
        ])
    })

    it("Should expire bubbles after the timeout while streaming", () => {
        const {result} = renderThoughtBubbles({conversations: [makeConversation("c1")], isAwaitingLlm: true})

        advance(THOUGHT_BUBBLE_TIMEOUT_MS - EXPIRY_CHECK_INTERVAL_MS)
        expect(result.current.bubbles).toHaveLength(1)

        advance(EXPIRY_CHECK_INTERVAL_MS)
        expect(result.current.bubbles).toHaveLength(0)
    })

    it("Should not expire bubbles while not streaming", () => {
        const {result} = renderThoughtBubbles({conversations: [makeConversation("c1")], isAwaitingLlm: false})

        advance(THOUGHT_BUBBLE_TIMEOUT_MS * 3)

        expect(result.current.bubbles).toHaveLength(1)
    })

    it("Should not expire the hovered bubble, and expire it once the hover clears", () => {
        const {result} = renderThoughtBubbles({
            conversations: [makeConversation("hovered", "Hovered"), makeConversation("other", "Other")],
            isAwaitingLlm: true,
        })
        const hoveredId = getBubbleId(makeConversation("hovered"))

        act(() => result.current.onHoverChange(hoveredId))
        advance(THOUGHT_BUBBLE_TIMEOUT_MS * 2)

        expect(result.current.bubbles).toEqual([expect.objectContaining({id: hoveredId, isHovered: true})])

        act(() => result.current.onHoverChange(null))
        advance(HOVER_CLEAR_DELAY_MS)
        advance(EXPIRY_CHECK_INTERVAL_MS)

        expect(result.current.bubbles).toEqual([])
    })

    it("Should clear the hover state only after a short delay", () => {
        const {result} = renderThoughtBubbles({conversations: [makeConversation("c1")]})
        const bubbleId = result.current.bubbles[0].id

        act(() => result.current.onHoverChange(bubbleId))
        expect(result.current.bubbles[0].isHovered).toBe(true)

        act(() => result.current.onHoverChange(null))
        advance(HOVER_CLEAR_DELAY_MS - 1)
        expect(result.current.bubbles[0].isHovered).toBe(true)

        advance(1)
        expect(result.current.bubbles[0].isHovered).toBe(false)
    })

    it("Should stay hovered when the mouse comes back before the hover clears", () => {
        const {result} = renderThoughtBubbles({conversations: [makeConversation("c1")]})
        const bubbleId = result.current.bubbles[0].id

        act(() => result.current.onHoverChange(bubbleId))
        act(() => result.current.onHoverChange(null))
        advance(HOVER_CLEAR_DELAY_MS / 2)
        act(() => result.current.onHoverChange(bubbleId))
        advance(HOVER_CLEAR_DELAY_MS * 2)

        expect(result.current.bubbles[0].isHovered).toBe(true)
    })

    it("Should not re-add expired conversations while other bubbles remain", () => {
        const early = makeConversation("early", "Early")
        const late = makeConversation("late", "Late")
        // Conversations arrive after mount, as they do in the app
        const {result, rerender} = renderThoughtBubbles({conversations: null, isAwaitingLlm: true})
        rerender({conversations: [early], isAwaitingLlm: true})

        advance(THOUGHT_BUBBLE_TIMEOUT_MS / 2)
        rerender({conversations: [early, late], isAwaitingLlm: true})
        advance(THOUGHT_BUBBLE_TIMEOUT_MS / 2)

        // The early bubble expired; a new conversations list containing it must not bring it back
        expect(result.current.bubbles.map(({text}) => text)).toEqual(["Late"])
        rerender({conversations: [early, late], isAwaitingLlm: true})
        expect(result.current.bubbles.map(({text}) => text)).toEqual(["Late"])
    })

    it("Should not re-add expired conversations when mounted with conversations already present", () => {
        const early = makeConversation("early", "Early")
        const late = makeConversation("late", "Late")
        const {result, rerender} = renderThoughtBubbles({conversations: [early], isAwaitingLlm: true})

        advance(THOUGHT_BUBBLE_TIMEOUT_MS / 2)
        rerender({conversations: [early, late], isAwaitingLlm: true})
        advance(THOUGHT_BUBBLE_TIMEOUT_MS / 2)
        rerender({conversations: [early, late], isAwaitingLlm: true})

        expect(result.current.bubbles.map(({text}) => text)).toEqual(["Late"])
    })

    it("Should allow conversations to show again once all bubbles are gone", () => {
        const conversation = makeConversation("c1", "Again")
        const {result, rerender} = renderThoughtBubbles({conversations: [conversation], isAwaitingLlm: true})

        advance(THOUGHT_BUBBLE_TIMEOUT_MS)
        expect(result.current.bubbles).toHaveLength(0)

        rerender({conversations: [conversation], isAwaitingLlm: true})

        expect(result.current.bubbles.map(({text}) => text)).toEqual(["Again"])
    })

    it("Should clear the bubbles when streaming ends", () => {
        const conversations = [makeConversation("c1")]
        const {result, rerender} = renderThoughtBubbles({conversations, isAwaitingLlm: true})
        expect(result.current.bubbles).toHaveLength(1)

        rerender({conversations, isAwaitingLlm: false})

        expect(result.current.bubbles).toHaveLength(0)
    })

    it("Should keep the bubbles when streaming starts", () => {
        const conversations = [makeConversation("c1")]
        const {result, rerender} = renderThoughtBubbles({conversations, isAwaitingLlm: false})

        rerender({conversations, isAwaitingLlm: true})

        expect(result.current.bubbles).toHaveLength(1)
    })

    it("Should show bubbles involving the frontman first", () => {
        const {result} = renderThoughtBubbles({
            agentsInNetwork: AGENTS_IN_NETWORK,
            conversations: [
                makeConversation("workers", "Workers", [AGENT_1, AGENT_3]),
                makeConversation("frontman-third", "Frontman third", [AGENT_1, AGENT_2, FRONTMAN]),
                makeConversation("frontman", "Frontman", [AGENT_2, FRONTMAN]),
            ],
        })

        expect(result.current.bubbles.map(({text}) => text)).toEqual(["Frontman", "Workers", "Frontman third"])
    })

    it("Should keep existing bubbles in place when a frontman bubble arrives later", () => {
        const workers = makeConversation("workers", "Workers", [AGENT_1, AGENT_3])
        const {result, rerender} = renderThoughtBubbles({
            agentsInNetwork: AGENTS_IN_NETWORK,
            conversations: [workers],
        })

        rerender({
            agentsInNetwork: AGENTS_IN_NETWORK,
            conversations: [workers, makeConversation("frontman", "Frontman", [FRONTMAN, AGENT_1])],
        })

        expect(result.current.bubbles.map(({text}) => text)).toEqual(["Workers", "Frontman"])
    })

    describe("Connecting lines", () => {
        const agentElements: HTMLElement[] = []

        const addAgentNode = (agentId: string, x: number, y: number) => {
            const element = document.createElement("div")
            element.className = "react-flow__node"
            element.dataset["id"] = agentId
            vi.spyOn(element, "getBoundingClientRect").mockReturnValue({
                left: x,
                top: y,
                width: 40,
                height: 20,
                right: x + 40,
                bottom: y + 20,
                x,
                y,
                toJSON: () => ({}),
            })
            document.body.append(element)
            agentElements.push(element)
        }

        afterEach(() => {
            agentElements.splice(0).forEach((element) => element.remove())
        })

        it("Should draw a line from the bubble to each of its agents", () => {
            addAgentNode(AGENT_1, 100, 200)
            addAgentNode(AGENT_2, 300, 400)
            const {result} = renderThoughtBubbles({conversations: [makeConversation("c1", "Hi", [AGENT_1, AGENT_2])]})

            const bubbleX = window.innerWidth - 20 - 260
            const bubbleY = 70 + 78 / 2
            expect(result.current.bubbles[0].lines).toEqual([
                {key: "thought-bubble-c1-agent1", x1: bubbleX, y1: bubbleY, x2: 120, y2: 210},
                {key: "thought-bubble-c1-agent2", x1: bubbleX, y1: bubbleY, x2: 320, y2: 410},
            ])
        })

        it("Should draw no line to an agent that has no node on the graph", () => {
            addAgentNode(AGENT_1, 100, 200)
            const {result} = renderThoughtBubbles({conversations: [makeConversation("c1", "Hi", [AGENT_1, AGENT_2])]})

            expect(result.current.bubbles[0].lines.map(({key}) => key)).toEqual(["thought-bubble-c1-agent1"])
        })

        it("Should draw no lines for HUMAN messages", () => {
            const {result} = renderThoughtBubbles({
                conversations: [makeConversation("c1", "Hi", [AGENT_1, AGENT_2], ChatMessageType.HUMAN)],
            })

            expect(result.current.bubbles[0].lines).toEqual([])
        })

        it("Should only draw lines to agents in a current conversation", () => {
            addAgentNode(AGENT_1, 100, 200)
            addAgentNode(AGENT_2, 300, 400)
            const bubbleConversation = makeConversation("c1", "Hi", [AGENT_1, AGENT_2])
            const {result, rerender} = renderThoughtBubbles({conversations: [bubbleConversation]})

            rerender({conversations: [makeConversation("c2", "Next", [AGENT_2, AGENT_3])]})

            expect(result.current.bubbles[0].lines.map(({key}) => key)).toEqual(["thought-bubble-c1-agent2"])
        })

        it("Should hold back a bubble's lines until its entrance delay has passed", () => {
            addAgentNode(AGENT_1, 100, 200)
            addAgentNode(AGENT_2, 300, 400)
            const {result} = renderThoughtBubbles({
                conversations: [makeConversation("c1", "First"), makeConversation("c2", "Second")],
            })

            expect(result.current.bubbles.map(({lines}) => lines.length)).toEqual([2, 0])

            // The clock used for entrance timing ticks every 250ms
            advance(250)

            expect(result.current.bubbles.map(({lines}) => lines.length)).toEqual([2, 2])
        })

        it("Should move registered lines after paint", () => {
            addAgentNode(AGENT_1, 100, 200)
            const {result} = renderThoughtBubbles({conversations: [makeConversation("c1", "Hi", [AGENT_1, AGENT_2])]})
            const lineKey = result.current.bubbles[0].lines[0].key
            const line = document.createElementNS("http://www.w3.org/2000/svg", "line")
            act(() => result.current.registerLineRef(lineKey, line))

            window.dispatchEvent(new Event("resize"))
            advance(20)

            expect(line).toHaveAttribute("x2", "120")
            expect(line).toHaveAttribute("y2", "210")

            // Unregistered lines are no longer updated
            act(() => result.current.registerLineRef(lineKey, null))
            agentElements[0].remove()
            window.dispatchEvent(new Event("resize"))
            advance(20)

            expect(line).toHaveAttribute("x2", "120")
        })
    })

    describe("Truncation", () => {
        const makeTextElement = (scrollHeight: number, clientHeight: number) => {
            const element = document.createElement("div")
            vi.spyOn(element, "scrollHeight", "get").mockReturnValue(scrollHeight)
            vi.spyOn(element, "clientHeight", "get").mockReturnValue(clientHeight)
            return element
        }

        // Truncation is measured when the bubbles or the hover state change
        const remeasure = (onHoverChange: (bubbleId: string | null) => void, bubbleId: string) => {
            act(() => onHoverChange(bubbleId))
            act(() => onHoverChange(null))
            advance(HOVER_CLEAR_DELAY_MS)
        }

        it("Should flag bubbles whose text overflows", () => {
            const {result} = renderThoughtBubbles({
                conversations: [makeConversation("long", "Long"), makeConversation("short", "Short")],
            })
            const [longBubble, shortBubble] = result.current.bubbles

            act(() => {
                result.current.registerTextRef(longBubble.id, makeTextElement(100, 50))
                result.current.registerTextRef(shortBubble.id, makeTextElement(50, 50))
            })
            remeasure(result.current.onHoverChange, longBubble.id)

            expect(result.current.bubbles.map(({isTruncated}) => isTruncated)).toEqual([true, false])

            // Removed text elements are no longer measured
            act(() => result.current.registerTextRef(longBubble.id, null))
            remeasure(result.current.onHoverChange, longBubble.id)

            expect(result.current.bubbles.map(({isTruncated}) => isTruncated)).toEqual([false, false])
        })

        it("Should not re-measure while a bubble is hovered", () => {
            const {result} = renderThoughtBubbles({conversations: [makeConversation("c1")]})
            const bubbleId = result.current.bubbles[0].id

            act(() => {
                result.current.registerTextRef(bubbleId, makeTextElement(100, 50))
                result.current.onHoverChange(bubbleId)
            })

            expect(result.current.bubbles[0].isTruncated).toBe(false)
        })
    })

    it("Should leave no timers or animation frames running after unmount", () => {
        const {result, unmount} = renderThoughtBubbles({conversations: [makeConversation("c1")], isAwaitingLlm: true})
        act(() => result.current.onHoverChange(result.current.bubbles[0].id))
        act(() => result.current.onHoverChange(null))

        unmount()

        expect(vi.getTimerCount()).toBe(0)
    })
})
