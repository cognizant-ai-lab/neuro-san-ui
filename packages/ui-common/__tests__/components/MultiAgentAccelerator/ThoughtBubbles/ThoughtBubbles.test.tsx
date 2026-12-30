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

import {createTheme} from "@mui/material/styles"
import {act, render, screen} from "@testing-library/react"
import {userEvent} from "@testing-library/user-event"
import {ComponentProps} from "react"

import {withStrictMocks} from "../../../../../../__tests__/common/strictMocks"
import {AgentConversation} from "../../../../components/MultiAgentAccelerator/AgentConversations"
import {ThoughtBubbles} from "../../../../components/MultiAgentAccelerator/ThoughtBubbles/ThoughtBubbles"
import {
    BUBBLE_DISTANCE_FROM_RIGHT_EDGE,
    BUBBLE_HEIGHT,
    BUBBLE_HEIGHT_PLUS_SPACING,
    BUBBLE_STACK_OFFSET_TOP,
    BUBBLE_WIDTH,
    THOUGHT_BUBBLE_TIMEOUT_MS,
} from "../../../../components/MultiAgentAccelerator/ThoughtBubbles/useThoughtBubbles"
import {ChatMessageType} from "../../../../generated/neuro-san/NeuroSanClient"
import {useSettingsStore} from "../../../../state/Settings"

const AGENT_1 = "agent1"
const AGENT_2 = "agent2"
const AGENT_3 = "agent3"

// Matches the hook's private constants
const HOVER_CLEAR_DELAY_MS = 200
const CLOCK_TICK_MS = 250
const FRAME_MS = 20

const makeConversation = (
    id: string,
    text: string,
    agents: string[] = [AGENT_1, AGENT_2],
    type: ChatMessageType = ChatMessageType.AGENT
): AgentConversation => ({
    id,
    agents: new Set(agents),
    startedAt: new Date(),
    text,
    type,
})

const makeRect = (x: number, y: number, width: number, height: number): DOMRect => ({
    left: x,
    top: y,
    width,
    height,
    right: x + width,
    bottom: y + height,
    x,
    y,
    toJSON: () => ({}),
})

type ThoughtBubblesProps = ComponentProps<typeof ThoughtBubbles>

describe("ThoughtBubbles", () => {
    withStrictMocks()

    const agentElements: HTMLElement[] = []

    // Stand-in for a React Flow agent node, which the connecting lines point to
    const addAgentNode = (agentId: string, rect: DOMRect = makeRect(100, 200, 40, 20)) => {
        const element = document.createElement("div")
        element.className = "react-flow__node"
        element.dataset["id"] = agentId
        const getRect = vi.spyOn(element, "getBoundingClientRect").mockReturnValue(rect)
        document.body.append(element)
        agentElements.push(element)
        return getRect
    }

    const renderBubbles = (props: Partial<ThoughtBubblesProps> = {}) => {
        const allProps: ThoughtBubblesProps = {agentsInNetwork: [], ...props}
        const view = render(<ThoughtBubbles {...allProps} />)
        return {
            ...view,
            rerenderBubbles: (newProps: Partial<ThoughtBubblesProps>) =>
                view.rerender(
                    <ThoughtBubbles
                        {...allProps}
                        {...newProps}
                    />
                ),
        }
    }

    const getLines = (container: HTMLElement) => container.querySelectorAll("line")

    const getBubble = (text: string) => screen.getByText(text).closest("[data-bubble-id]")

    const advance = async (ms: number) => {
        await act(async () => {
            vi.advanceTimersByTime(ms)
        })
    }

    beforeEach(() => {
        // Testing Library mistakes Vitest's fake timers for Jest's and advances them through the global `jest`.
        // See: https://github.com/testing-library/user-event/issues/1115#issuecomment-1565730917
        vi.stubGlobal("jest", {advanceTimersByTime: vi.advanceTimersByTime.bind(vi)})

        useSettingsStore.getState().resetSettings()
        useSettingsStore.persist.clearStorage()
    })

    afterEach(() => {
        vi.unstubAllGlobals()
        agentElements.splice(0).forEach((element) => element.remove())
    })

    it("Should show the text of each conversation", () => {
        const longText = "Invoking Agent with inquiry: This is very long text that will be truncated when displayed"
        renderBubbles({
            conversations: [makeConversation("c1", "Short message"), makeConversation("c2", longText)],
        })

        screen.getByText("Short message")
        screen.getByText(longText)
    })

    it.each<{conversations: AgentConversation[] | null | undefined}>([
        {conversations: null},
        {conversations: undefined},
        {conversations: []},
    ])("Should show no bubbles when conversations is $conversations", ({conversations}) => {
        const {container} = renderBubbles({conversations})

        expect(container.querySelector("[data-bubble-id]")).toBeNull()
        expect(getLines(container)).toHaveLength(0)
    })

    it("Should not show bubbles for conversations without text or with fewer than two agents", () => {
        renderBubbles({
            conversations: [
                makeConversation("empty", ""),
                makeConversation("whitespace", "   \n\t  "),
                makeConversation("single", "Single agent", [AGENT_1]),
                makeConversation("valid", "Valid message"),
            ],
        })

        expect(screen.queryByText("Single agent")).not.toBeInTheDocument()
        expect(document.querySelectorAll("[data-bubble-id]")).toHaveLength(1)
        screen.getByText("Valid message")
    })

    it("Should show special characters and very long text as-is", () => {
        const special = "Test with émojis 🎉 and spëcial çharacters <b>not bold</b>"
        const veryLong = "a".repeat(1000)
        renderBubbles({conversations: [makeConversation("c1", special), makeConversation("c2", veryLong)]})

        screen.getByText(special)
        screen.getByText(veryLong)
    })

    it("Should show nothing when thought bubbles are turned off in settings, and show them again when on", () => {
        const {container} = renderBubbles({conversations: [makeConversation("c1", "Hidden message")]})

        act(() => useSettingsStore.getState().updateSettings({appearance: {showThoughtBubbles: false}}))
        expect(container).toBeEmptyDOMElement()

        act(() => useSettingsStore.getState().updateSettings({appearance: {showThoughtBubbles: true}}))
        screen.getByText("Hidden message")
    })

    it("Should add bubbles as conversations arrive and keep earlier ones", () => {
        const first = makeConversation("c1", "First message")
        const {rerenderBubbles} = renderBubbles({conversations: [first]})

        rerenderBubbles({conversations: [first, makeConversation("c2", "Second message")]})
        rerenderBubbles({conversations: [makeConversation("c3", "Third message")]})

        screen.getByText("First message")
        screen.getByText("Second message")
        screen.getByText("Third message")
    })

    it("Should show a duplicate message only once", () => {
        renderBubbles({
            conversations: [
                makeConversation("c1", "Same message"),
                makeConversation("c2", "  Same message ", [AGENT_2, AGENT_3]),
            ],
        })

        expect(screen.getAllByText(/Same message/u)).toHaveLength(1)
    })

    it("Should remove bubbles after the timeout while streaming, and all bubbles when streaming ends", async () => {
        vi.useFakeTimers()
        const conversations = [makeConversation("c1", "Old message")]
        const {rerenderBubbles} = renderBubbles({conversations, isAwaitingLlm: true})

        await advance(THOUGHT_BUBBLE_TIMEOUT_MS)
        expect(screen.queryByText("Old message")).not.toBeInTheDocument()

        const newConversations = [makeConversation("c2", "New message")]
        rerenderBubbles({conversations: newConversations, isAwaitingLlm: true})
        screen.getByText("New message")

        rerenderBubbles({conversations: newConversations, isAwaitingLlm: false})
        expect(screen.queryByText("New message")).not.toBeInTheDocument()
    })

    it("Should keep a hovered bubble past the timeout, and remove it after the mouse leaves", async () => {
        vi.useFakeTimers()
        const user = userEvent.setup({advanceTimers: (ms) => vi.advanceTimersByTime(ms)})
        renderBubbles({conversations: [makeConversation("c1", "Hover test message")], isAwaitingLlm: true})

        await user.hover(screen.getByText("Hover test message"))
        await advance(THOUGHT_BUBBLE_TIMEOUT_MS * 2)
        screen.getByText("Hover test message")

        await user.unhover(screen.getByText("Hover test message"))
        await advance(HOVER_CLEAR_DELAY_MS)
        await advance(THOUGHT_BUBBLE_TIMEOUT_MS)

        expect(screen.queryByText("Hover test message")).not.toBeInTheDocument()
    })

    it("Should stack bubbles down the right edge, clear of the insets", () => {
        renderBubbles({
            conversations: [makeConversation("c1", "First"), makeConversation("c2", "Second")],
            rightInset: 300,
            topInset: 64,
        })

        expect(getBubble("First")).toHaveStyle({
            right: `${300 + BUBBLE_DISTANCE_FROM_RIGHT_EDGE}px`,
            top: `${64 + BUBBLE_STACK_OFFSET_TOP}px`,
        })
        expect(getBubble("Second")).toHaveStyle({
            top: `${64 + BUBBLE_STACK_OFFSET_TOP + BUBBLE_HEIGHT_PLUS_SPACING}px`,
        })
    })

    describe("Truncation", () => {
        const LONG_TEXT = "Long text that should be truncated"

        it("Should expand a truncated bubble on hover and collapse it shortly after the mouse leaves", async () => {
            vi.useFakeTimers()
            const user = userEvent.setup({advanceTimers: (ms) => vi.advanceTimersByTime(ms)})

            // Make the text overflow its three-line clamp before the bubble is first measured
            vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(150)
            vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(50)
            renderBubbles({conversations: [makeConversation("long", LONG_TEXT)]})

            const longText = screen.getByText(LONG_TEXT)
            expect(getBubble(LONG_TEXT)).toHaveStyle({cursor: "pointer"})
            expect(longText).toHaveStyle({display: "-webkit-box", overflow: "clip"})

            await user.hover(longText)
            expect(longText).toHaveStyle({display: "block", overflow: "auto"})
            expect(getBubble(LONG_TEXT)).toHaveStyle({
                display: "flex",
                flexDirection: "column",
                height: `${BUBBLE_HEIGHT}px`,
                overflow: "hidden",
            })

            await user.unhover(longText)
            await advance(HOVER_CLEAR_DELAY_MS - 1)
            expect(longText).toHaveStyle({display: "block"})

            await advance(1)
            expect(longText).toHaveStyle({display: "-webkit-box", overflow: "clip"})
        })

        it("Should not expand a bubble whose text fits", async () => {
            const user = userEvent.setup()
            const {rerenderBubbles} = renderBubbles({conversations: [makeConversation("short", "Short")]})
            rerenderBubbles({conversations: [makeConversation("other", "Other")]})

            await user.hover(screen.getByText("Short"))

            expect(screen.getByText("Short")).toHaveStyle({display: "-webkit-box"})
        })
    })

    describe("Connecting lines", () => {
        it("Should draw a line in the accent color from the bubble to each active agent", () => {
            addAgentNode(AGENT_1, makeRect(100, 200, 40, 20))
            addAgentNode(AGENT_2, makeRect(300, 400, 60, 30))
            const {container} = renderBubbles({conversations: [makeConversation("c1", "Test message")]})

            const lines = getLines(container)
            expect(lines).toHaveLength(2)
            expect(lines[0]).toHaveAttribute("x2", "120")
            expect(lines[0]).toHaveAttribute("y2", "210")
            expect(lines[1]).toHaveAttribute("x2", "330")
            expect(lines[1]).toHaveAttribute("y2", "415")
            expect(lines[0]).toHaveAttribute("stroke", createTheme().palette.primary.main)
            expect(lines[0]).toHaveAttribute("stroke-width", "3")
        })

        it("Should not draw lines for HUMAN messages", () => {
            addAgentNode(AGENT_2)
            const {container} = renderBubbles({
                conversations: [makeConversation("human", "Human message", [AGENT_1, AGENT_2], ChatMessageType.HUMAN)],
            })

            screen.getByText("Human message")
            expect(getLines(container)).toHaveLength(0)
        })

        it("Should stop drawing lines to agents no longer in a conversation", () => {
            addAgentNode(AGENT_1)
            addAgentNode(AGENT_2)
            addAgentNode(AGENT_3)
            const {container, rerenderBubbles} = renderBubbles({
                conversations: [makeConversation("c1", "First", [AGENT_1, AGENT_2])],
            })
            expect(getLines(container)).toHaveLength(2)

            rerenderBubbles({conversations: [makeConversation("c2", "Second", [AGENT_2, AGENT_3])]})

            // "First" keeps only its line to AGENT_2; "Second" is waiting for its entrance delay
            expect(getLines(container)).toHaveLength(1)
            screen.getByText("First")

            rerenderBubbles({conversations: null})
            expect(getLines(container)).toHaveLength(0)
        })

        it("Should draw lines for later bubbles after their entrance delay", async () => {
            vi.useFakeTimers()
            addAgentNode(AGENT_1)
            addAgentNode(AGENT_2)
            addAgentNode(AGENT_3)
            const {container} = renderBubbles({
                conversations: [
                    makeConversation("c1", "First", [AGENT_1, AGENT_2]),
                    makeConversation("c2", "Second", [AGENT_2, AGENT_3]),
                ],
            })

            expect(getLines(container)).toHaveLength(2)

            await advance(CLOCK_TICK_MS)

            expect(getLines(container)).toHaveLength(4)
        })

        it("Should start lines at an estimated bubble position until the bubble is laid out", async () => {
            vi.useFakeTimers()
            addAgentNode(AGENT_1)
            addAgentNode(AGENT_2)
            const {container} = renderBubbles({conversations: [makeConversation("c1", "First")]})
            const lines = getLines(container)
            expect(lines).toHaveLength(2)

            // The bubble is not laid out yet when its lines are first drawn
            lines.forEach((line) => {
                expect(line).toHaveAttribute(
                    "x1",
                    String(window.innerWidth - BUBBLE_DISTANCE_FROM_RIGHT_EDGE - BUBBLE_WIDTH)
                )
                expect(line).toHaveAttribute("y1", String(BUBBLE_STACK_OFFSET_TOP + BUBBLE_HEIGHT / 2))
            })

            // After paint, lines start at the left edge, vertical center, of the bubble
            vi.spyOn(getBubble("First"), "getBoundingClientRect").mockReturnValue(makeRect(500, 150, 260, 60))
            await advance(FRAME_MS)

            lines.forEach((line) => {
                expect(line).toHaveAttribute("x1", "500")
                expect(line).toHaveAttribute("y1", "180")
            })
        })

        it("Should follow moving agents every frame while streaming", async () => {
            vi.useFakeTimers()
            const getRect = addAgentNode(AGENT_1, makeRect(100, 200, 40, 20))
            const {container} = renderBubbles({
                conversations: [makeConversation("c1", "Streaming message")],
                isAwaitingLlm: true,
            })

            getRect.mockReturnValue(makeRect(500, 600, 40, 20))
            await advance(FRAME_MS)

            expect(getLines(container)[0]).toHaveAttribute("x2", "520")
            expect(getLines(container)[0]).toHaveAttribute("y2", "610")
        })

        it("Should update lines on window resize, but not every frame, when not streaming", async () => {
            vi.useFakeTimers()
            const getRect = addAgentNode(AGENT_1, makeRect(100, 200, 40, 20))
            const {container} = renderBubbles({conversations: [makeConversation("c1", "Idle message")]})
            await advance(FRAME_MS)

            getRect.mockReturnValue(makeRect(500, 600, 40, 20))
            await advance(FRAME_MS * 5)
            expect(getLines(container)[0]).toHaveAttribute("x2", "120")

            act(() => {
                window.dispatchEvent(new Event("resize"))
            })
            await advance(FRAME_MS)
            expect(getLines(container)[0]).toHaveAttribute("x2", "520")
        })

        it("Should log, not throw, when updating the lines fails", async () => {
            vi.useFakeTimers()
            addAgentNode(AGENT_1)
            addAgentNode(AGENT_2)
            const {container} = renderBubbles({
                conversations: [makeConversation("c1", "Error message")],
                isAwaitingLlm: true,
            })
            const error = new Error("simulated setAttribute failure")
            vi.spyOn(SVGElement.prototype, "setAttribute").mockImplementation(() => {
                throw error
            })
            const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined)

            await advance(FRAME_MS)

            expect(consoleError).toHaveBeenCalledWith("ThoughtBubbles: updateAllLines error", error)
            expect(getLines(container)).toHaveLength(2)
        })
    })

    it.each([true, false])(
        "Should stop all timers and animation frames on unmount (streaming: %s)",
        async (isAwaitingLlm) => {
            vi.useFakeTimers()
            const user = userEvent.setup({advanceTimers: (ms) => vi.advanceTimersByTime(ms)})
            const {unmount} = renderBubbles({conversations: [makeConversation("c1", "Unmount message")], isAwaitingLlm})

            // Leave a hover-clear timeout pending
            await user.hover(screen.getByText("Unmount message"))
            await user.unhover(screen.getByText("Unmount message"))

            unmount()

            expect(vi.getTimerCount()).toBe(0)
        }
    )
})
