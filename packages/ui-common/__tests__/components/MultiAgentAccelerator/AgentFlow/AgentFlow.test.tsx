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

import {createTheme, PaletteMode, ThemeProvider} from "@mui/material/styles"
import {act, fireEvent, render, screen, waitFor} from "@testing-library/react"
import {userEvent, UserEvent} from "@testing-library/user-event"
import {NodePositionChange, NodeRemoveChange, ReactFlowProvider} from "@xyflow/react"

import {makeTempNetwork} from "../../../../../../__tests__/common/NetworksListMock"
import {withStrictMocks} from "../../../../../../__tests__/common/strictMocks"
import {AgentConversation} from "../../../../components/MultiAgentAccelerator/AgentConversations"
import {
    AgentFlow,
    AgentFlowProps,
    filterNodeEvents,
} from "../../../../components/MultiAgentAccelerator/AgentFlow/AgentFlow"
import {ThoughtBubbles} from "../../../../components/MultiAgentAccelerator/ThoughtBubbles/ThoughtBubbles"
import {listPublishedNetworks} from "../../../../controller/publish/Publish"
import {ChatMessageType, ConnectivityInfo} from "../../../../generated/neuro-san/NeuroSanClient"
import {useEnvironmentStore} from "../../../../state/Environment"
import {useSettingsStore} from "../../../../state/Settings"
import {useTempNetworksStore} from "../../../../state/TemporaryNetworks"
import {PALETTES} from "../../../../Theme/Palettes"

//#region Constants

const AGENT_1 = "agent1"
const AGENT_1_NODE = `[data-id="${AGENT_1}"]`
const AGENT_2 = "agent2"
const AGENT_3 = "agent3"
const CONV_1 = "conv-1"
const CONV_2 = "conv-2"
const DOCK_HEADER = "Network Editor"
const DOCK_NETWORK_ID = "temporary/dock-test-net"
const DOCK_NETWORK_NAME = "dock_network"
const FLOW_WRAPPER = '[data-testid="rf__wrapper"]'
const INSTRUCTIONS_FIELD = "Instructions"
// display_as value marking an editable LLM agent node.
const LLM_AGENT_DISPLAY = "llm_agent"
const MOCK_PLASMA_EDGE_TEST_ID = "mock-plasma-edge"
const MOCK_THOUGHT_BUBBLES_TEST_ID = "mock-thought-bubbles"
const NETWORK = [
    {
        origin: AGENT_1,
        display_as: LLM_AGENT_DISPLAY,
        tools: [AGENT_2, AGENT_3],
    },
    {
        origin: AGENT_2,
        tools: [AGENT_3],
    },
    {
        origin: AGENT_3,
        tools: [],
    },
] satisfies ConnectivityInfo[]

const OLD_NETWORK_ID = "temporary/old-res"
const SAVE_BUTTON = "Save"
const UPDATED_INSTRUCTIONS = "Updated instructions"

//#endregion Constants

//#region Types

type KeyboardOpenTestCase = {
    readonly desc: string
    readonly target: string
    readonly key: KeyboardEvent["key"]
    readonly opens: boolean
}

//#endregion Types

//#region Mocks

vi.mock("../../../../controller/agent/Agent")

// The Publish button asks the publish server whether the network is already live
vi.mock("../../../../controller/publish/Publish")

vi.mock("notistack", async (importOriginal) => {
    const actual = await importOriginal<typeof import("notistack")>()

    return {
        ...actual,
        enqueueSnackbar: vi.fn(),
    }
})

vi.mock("../../../../components/MultiAgentAccelerator/AgentFlow/PlasmaEdge", () => ({
    PlasmaEdge: () => <g data-testid={MOCK_PLASMA_EDGE_TEST_ID} />,
}))

vi.mock("../../../../components/MultiAgentAccelerator/ThoughtBubbles/ThoughtBubbles", () => ({
    ThoughtBubbles: vi.fn(() => <div data-testid={MOCK_THOUGHT_BUBBLES_TEST_ID} />),
}))

const mockFitView = vi.fn()

vi.mock("@xyflow/react", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@xyflow/react")>()

    return {
        ...actual,
        useReactFlow: () => ({
            fitView: mockFitView,
        }),
    }
})
//#endregion Mocks

describe("AgentFlow", () => {
    let user: UserEvent

    withStrictMocks()

    beforeEach(() => {
        // This has nothing to do with Jest itself and everything to do with a bug in React Testing Library.
        // See: https://github.com/testing-library/user-event/issues/1115#issuecomment-1565730917
        // @ts-expect-error -- it's an ugly workaround to be removed when the above issue is fixed in RTL.
        globalThis["jest"] = {
            advanceTimersByTime: vi.advanceTimersByTime.bind(vi),
        }

        user = userEvent.setup()

        useTempNetworksStore.getState().setTempNetworks([])

        useSettingsStore.getState().resetSettings()
        useSettingsStore.persist.clearStorage()
    })

    const currentConversations2: AgentConversation[] = [
        {
            id: "test-conv-1",
            agents: new Set([AGENT_1]),
            startedAt: new Date(),
            type: ChatMessageType.AGENT,
        },
    ]
    const defaultProps: AgentFlowProps = {
        agentsInNetwork: NETWORK,
        id: "test-flow-id",
        currentConversations: currentConversations2,
        isAwaitingLlm: false,
        isStreaming: false,
        onSaveAgent: vi.fn(),
    }

    class MockResizeObserver {
        static instances: MockResizeObserver[] = []

        readonly observedElements: Element[] = []
        readonly callback: ResizeObserverCallback

        readonly observe = vi.fn((element: Element) => {
            this.observedElements.push(element)
        })

        readonly unobserve = vi.fn((element: Element) => {
            const index = this.observedElements.indexOf(element)
            if (index >= 0) {
                this.observedElements.splice(index, 1)
            }
        })

        readonly disconnect = vi.fn(() => {
            this.observedElements.length = 0
        })

        constructor(callback: ResizeObserverCallback) {
            MockResizeObserver.instances.push(this)
            this.callback = callback
        }

        trigger(width: number, height: number) {
            this.callback(
                [
                    {
                        contentRect: {
                            width,
                            height,
                        } as DOMRectReadOnly,
                    } as ResizeObserverEntry,
                ],
                this
            )
        }
    }
    const renderAgentFlowComponent = (overrides: Partial<AgentFlowProps> = {}, mode: PaletteMode = "light") => {
        const props = {...defaultProps, ...overrides}
        return render(
            <ThemeProvider theme={createTheme({palette: {mode}})}>
                <ReactFlowProvider>
                    <AgentFlow {...props} />
                </ReactFlowProvider>
            </ThemeProvider>
        )
    }

    /**
     * Clicks a React Flow (@xyflow/react) node using fireEvent rather than userEvent: userEvent's
     * pointer-event sequence drives @xyflow/react's drag handlers, which read `document` off event
     * internals jsdom doesn't populate (throwing "Cannot read properties of null"). A plain click is all
     * the node's onClick needs. This is rooted in an upstream @testing-library/user-event bug, so switch
     * back to userEvent once it's fixed. See https://github.com/xyflow/xyflow/issues/2461#issuecomment-3402243495
     */
    const clickFlowNode = (node: Element | null) => fireEvent.click(node)

    // Presses a key on a React Flow node. Uses fireEvent for the same jsdom/xyflow reason as clickFlowNode above.
    const pressKeyOnFlowNode = (element: Element | null, key: string) => fireEvent.keyDown(element, {key})

    const verifyAgentNodes = (container: HTMLElement) => {
        const nodes = container.getElementsByClassName("react-flow__node")
        expect(nodes).toHaveLength(3)

        const agentNames = NETWORK.map((agent) => agent.origin)

        // Make sure each agent node is rendered at least. Each node has a data-id with its name.
        agentNames.forEach((agent) => {
            expect(container.querySelector(`[data-id="${CSS.escape(agent)}"]`)).not.toBeNull()
        })
    }

    describe("Basic Rendering", () => {
        it("Should show the network title when networkDisplayName is provided", async () => {
            const networkName = "My Network"
            renderAgentFlowComponent({networkDisplayName: networkName})
            expect(await screen.findByText(networkName)).toBeInTheDocument()
        })

        it("Should show the network HUD with agent count and idle status", async () => {
            renderAgentFlowComponent({networkDisplayName: "My Network", currentConversations: null})
            const hud = await screen.findByRole("status", {name: /My Network: Idle, 3 agents/u})
            expect(hud).toBeInTheDocument()
            expect(document.querySelector("#test-flow-id-hud-status")).toHaveAttribute("data-status", "idle")
            expect(document.querySelector("#test-flow-id-hud-agent-count")).toHaveTextContent("3 agents")
        })

        it("Should show thinking, then streaming status in the HUD while awaiting the LLM", async () => {
            const {rerender} = renderAgentFlowComponent({
                networkDisplayName: "My Network",
                isAwaitingLlm: true,
                currentConversations: null,
            })
            expect(document.querySelector("#test-flow-id-hud-status")).toHaveAttribute("data-status", "thinking")
            expect(await screen.findByText("Thinking")).toBeInTheDocument()

            rerender(
                <ThemeProvider theme={createTheme()}>
                    <ReactFlowProvider>
                        <AgentFlow
                            {...defaultProps}
                            isAwaitingLlm={true}
                            networkDisplayName="My Network"
                        />
                    </ReactFlowProvider>
                </ThemeProvider>
            )
            expect(document.querySelector("#test-flow-id-hud-status")).toHaveAttribute("data-status", "streaming")
        })

        it("Should host the view controls and legend in the floating controlPanel, centered in the safe area", () => {
            const {container} = renderAgentFlowComponent({safeArea: {top: 80, right: 400, bottom: 14, left: 200}})
            const controlPanel = screen.getByLabelText("Control Panel")
            expect(controlPanel).toHaveClass("react-flow__controls", "horizontal")
            for (const buttonId of [
                "#radial-layout-button",
                "#linear-layout-button",
                "#radial-guides-button",
                "#thought-bubble-button",
                "#test-flow-id-legend",
            ]) {
                expect(controlPanel.querySelector(buttonId)).toBeInTheDocument()
            }
            // Built-in zoom / fit view controls are in the same pill
            expect(controlPanel.querySelector(".react-flow__controls-fitview")).toBeInTheDocument()
            // Centered on the uncovered part of the canvas: (200 - 400) / 2 = -100px
            expect(controlPanel).toHaveStyle({left: "calc(50% - 100px)", bottom: "26px"})
            expect(container.querySelector("#radial-layout-button")).toHaveAttribute("aria-pressed", "true")
        })

        it("Should fit the view inside the safe area", async () => {
            mockFitView.mockClear()
            renderAgentFlowComponent({safeArea: {top: 80, right: 400, bottom: 14, left: 200}})
            await waitFor(() =>
                expect(mockFitView).toHaveBeenCalledWith(
                    expect.objectContaining({
                        padding: {top: "144px", right: "424px", bottom: "86px", left: "224px"},
                    })
                )
            )
        })

        it("Should show the network title in dark mode", async () => {
            const networkName = "Dark Network"
            renderAgentFlowComponent({networkDisplayName: networkName}, "dark")
            expect(await screen.findByText(networkName)).toBeInTheDocument()
        })

        it("Should not show the title bar when networkDisplayName is not provided", async () => {
            const networkName = "My Network"
            renderAgentFlowComponent()

            // Wait for the flow to render (the toolbar is always present)
            await screen.findByRole("button", {name: "Heatmap"})

            // The title bar's only content is the network display name; with none provided, none renders.
            expect(screen.queryByText(networkName)).not.toBeInTheDocument()
        })

        it("Should allow switching between heatmap and depth displays", async () => {
            const {container} = renderAgentFlowComponent()

            const heatmapButton = await screen.findByRole("button", {name: "Heatmap"})

            // press the button to switch to heatmap mode
            await user.click(heatmapButton)

            // Legend should have switched to heatmap mode
            const legendContainer = container.querySelector('[id$="-legend"]')
            const divElements = legendContainer?.querySelectorAll(".MuiBox-root")

            const expectedItemsInLegend = PALETTES["blue"].length
            expect(divElements.length).toBe(expectedItemsInLegend)

            // Now switch back to depth display
            const depthButton = await screen.findByRole("button", {name: "Depth"})
            await user.click(depthButton)

            // Legend should have switched back to depth mode
            const depthLegendContainer = container.querySelector('[id$="-legend"]')
            const depthDivElements = depthLegendContainer?.querySelectorAll(".MuiBox-root")
            const expectedNetworkDepth = 2
            expect(depthDivElements.length).toBe(expectedNetworkDepth)
        })

        // eslint-disable-next-line max-len -- conflicts with prettier
        it("Should allow switching to heatmap display and not show radial guides with linear display mode", async () => {
            const {container} = renderAgentFlowComponent()

            const radialGuides = container.querySelector("#test-flow-id-radial-guides")

            // Radial guides should be present in radial layout
            expect(radialGuides).toBeInTheDocument()

            // locate linear layout button
            const linearLayoutButton = container.querySelector("#linear-layout-button")
            expect(linearLayoutButton).toBeInTheDocument()

            // click the button
            await user.click(linearLayoutButton)

            // Radial guides should not be present in linear layout
            expect(radialGuides).not.toBeInTheDocument()

            // Now switch to heatmap display
            const heatmapButton = await screen.findByRole("button", {name: "Heatmap"})

            // press the button to switch to heatmap mode
            await user.click(heatmapButton)

            // Radial guides should still not be present in linear layout
            const radialGuidesAfterClick = container.querySelector("#test-flow-id-radial-guides")
            expect(radialGuidesAfterClick).not.toBeInTheDocument()
        })

        it("Should handle isStreaming false", () => {
            const {container} = renderAgentFlowComponent({isStreaming: false})

            // Should render without errors
            expect(container).toBeInTheDocument()
            verifyAgentNodes(container)
        })

        it("Should render legend and controls when not awaiting LLM", () => {
            const {container} = renderAgentFlowComponent({isAwaitingLlm: false})

            // When not awaiting LLM, legend and controls should be rendered
            expect(container.querySelector("#test-flow-id-legend")).toBeInTheDocument()
            expect(container.querySelector("#radial-layout-button")).toBeInTheDocument()
        })

        it("Should render the legend if agent list is greater than 0", async () => {
            const {container} = renderAgentFlowComponent()

            // Expect legend to be present
            expect(container.querySelector("#test-flow-id-legend")).toBeInTheDocument()
        })

        it("Should handle an empty agent list", async () => {
            const {container} = renderAgentFlowComponent({agentsInNetwork: [], currentConversations: null})

            const nodes = container.getElementsByClassName("react-flow__node")
            expect(nodes).toHaveLength(0)

            // Expect legend not to be present
            expect(container.querySelector("#test-flow-id-legend")).not.toBeInTheDocument()
        })

        it("Should render with isAwaitingLlm true", () => {
            const {container} = renderAgentFlowComponent({isAwaitingLlm: true})

            // Should render without errors
            expect(container).toBeInTheDocument()
            verifyAgentNodes(container)
        })

        it("Should render with isAwaitingLlm false", () => {
            const {container} = renderAgentFlowComponent({isAwaitingLlm: false})

            // Should render without errors
            expect(container).toBeInTheDocument()
            verifyAgentNodes(container)
        })

        it("Should handle a Frontman-only network", async () => {
            const {container} = renderAgentFlowComponent({
                agentsInNetwork: [NETWORK[2]],
                currentConversations: [
                    {
                        id: "test-conv-frontman",
                        agents: new Set([AGENT_3]),
                        startedAt: new Date(),
                        type: ChatMessageType.AGENT,
                    },
                ],
            })

            const nodes = container.getElementsByClassName("react-flow__node")
            expect(nodes).toHaveLength(1)
        })
    })

    describe("Layouts", () => {
        it.each(["radial", "linear"])("Should allow switching to %s layout", async (layout) => {
            const {container} = renderAgentFlowComponent()

            // locate appropriate button
            const layoutButton = container.querySelector(`#${layout}-layout-button`)
            expect(layoutButton).toBeInTheDocument()

            // click the button
            await user.click(layoutButton)

            // Make sure at least agent nodes are still rendered
            verifyAgentNodes(container)
        })

        it("Should show radial guides only in radial layout with more than one depth", async () => {
            const {container, rerender} = renderAgentFlowComponent()

            // Should show radial guides SVG with more than one node (which is used for the default test network)
            expect(container.querySelector("#test-flow-id-radial-guides")).toBeInTheDocument()

            rerender(
                <ReactFlowProvider>
                    <AgentFlow
                        agentsInNetwork={[NETWORK[2]]}
                        id="test-flow-id"
                        currentConversations={[
                            {
                                id: "test-conv-3",
                                agents: new Set([AGENT_3]),
                                startedAt: new Date(),
                                type: ChatMessageType.AGENT,
                            },
                        ]}
                        isAwaitingLlm={false}
                        isStreaming={false}
                    />
                </ReactFlowProvider>
            )

            // Should not show radial guides SVG with only one node
            await waitFor(() => {
                expect(container.querySelector("#test-flow-id-radial-guides")).not.toBeInTheDocument()
            })
        })

        it("Should handle radial guides toggle when layout is linear", async () => {
            const {container} = renderAgentFlowComponent()

            // First click to switch to linear layout
            const linearButton = container.querySelector("#linear-layout-button")
            expect(linearButton).toBeInTheDocument()
            await user.click(linearButton)

            const radialGuidesButton = container.querySelector("#radial-guides-button")
            expect(radialGuidesButton).toBeInTheDocument()

            // Button should be disabled when layout is linear
            expect(radialGuidesButton).toHaveAttribute("disabled")
        })

        it("Should toggle radial guides on and off", async () => {
            const {container} = renderAgentFlowComponent()

            const radialGuidesButton = container.querySelector("#radial-guides-button")
            expect(radialGuidesButton).toBeInTheDocument()

            // Click to toggle radial guides off
            await user.click(radialGuidesButton)

            // Radial guides should not be visible
            expect(container.querySelector("#test-flow-id-radial-guides")).not.toBeInTheDocument()

            // Click again to toggle radial guides back on
            await user.click(radialGuidesButton)

            // Radial guides should be visible again
            await waitFor(() => {
                expect(container.querySelector("#test-flow-id-radial-guides")).toBeInTheDocument()
            })
        })
    })

    describe("Agent Graph", () => {
        it("should correctly filter node events", async () => {
            const dragEvent: NodePositionChange = {
                id: "",
                type: "position",
            }

            // Normally dragging is allowed
            expect(filterNodeEvents(dragEvent, false)).toBe(true)

            // No dragging in Agent Network Designer preview
            expect(filterNodeEvents(dragEvent, true)).toBe(false)

            // Modifications are not allowed (in regular mode or AND mode)
            const removeEvent: NodeRemoveChange = {id: "", type: "remove"}
            expect(filterNodeEvents(removeEvent, false)).toBe(false)
            expect(filterNodeEvents(removeEvent, true)).toBe(false)
        })

        it("Should refit the graph when the flow wrapper resizes", async () => {
            const originalResizeObserverDescriptor = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver")

            Object.defineProperty(globalThis, "ResizeObserver", {
                value: MockResizeObserver,
                configurable: true,
                writable: true,
            })

            const requestAnimationFrameSpy = vi
                .spyOn(window, "requestAnimationFrame")
                .mockImplementation((callback) => {
                    callback(0)
                    return 1
                })

            try {
                MockResizeObserver.instances = []
                mockFitView.mockClear()

                renderAgentFlowComponent()

                const resizeObserver = await waitFor(() => {
                    const observer = MockResizeObserver.instances.find((instance) =>
                        instance.observedElements.some((element) => element.id === "test-flow-id-react-flow-wrapper")
                    )

                    expect(observer).toBeDefined()
                    return observer
                })

                mockFitView.mockClear()

                act(() => {
                    resizeObserver.trigger(800, 600)
                })

                expect(requestAnimationFrameSpy).toHaveBeenCalled()
                expect(mockFitView).toHaveBeenCalled()
            } finally {
                if (originalResizeObserverDescriptor) {
                    Object.defineProperty(globalThis, "ResizeObserver", originalResizeObserverDescriptor)
                } else {
                    Reflect.deleteProperty(globalThis, "ResizeObserver")
                }

                requestAnimationFrameSpy.mockRestore()
            }
        })
    })

    describe("Animation", () => {
        it("Should handle highlighting the active agents", async () => {
            const {container, rerender} = renderAgentFlowComponent()

            // Force a re-render by changing layout
            const layoutButton = container.querySelector("#linear-layout-button")
            await user.click(layoutButton)

            rerender(
                <ReactFlowProvider>
                    <AgentFlow
                        agentsInNetwork={NETWORK}
                        id="test-flow-id"
                        currentConversations={[
                            {
                                id: "test-conv-2",
                                agents: new Set([AGENT_1, AGENT_3]),
                                startedAt: new Date(),
                                type: ChatMessageType.AGENT,
                            },
                        ]}
                    />
                </ReactFlowProvider>
            )

            // agent1 is active so should be highlighted
            const agent1Node = container.querySelector(`[data-id="${CSS.escape(AGENT_1)}"]`)
            expect(agent1Node).toBeInTheDocument()

            // agent1 is active so should be highlighted
            const agent1NodeBody = screen.getByTestId(AGENT_1)
            const computedStyleAgent1 = window.getComputedStyle(agent1NodeBody)
            expect(computedStyleAgent1.animation).toMatch(/animation-\w+ 2s infinite/u)

            // agent2 is not "active" so should not have the pulsing animation (or any animation in fact)
            const agent2NodeBody = screen.getByTestId(AGENT_2)
            const computedStyleAgent2 = window.getComputedStyle(agent2NodeBody)
            expect(computedStyleAgent2.animation).toBe("")

            // agent3 is active so should be highlighted
            const agent3NodeBody = screen.getByTestId(AGENT_3)
            const computedStyleAgent3 = window.getComputedStyle(agent3NodeBody)
            expect(computedStyleAgent3.animation).toMatch(/animation-\w+ 2s infinite/u)
        })

        it("Should handle isAwaitingLlm prop correctly", () => {
            const {container} = renderAgentFlowComponent({isAwaitingLlm: true})

            // When awaiting LLM, legend and controls should not be rendered
            expect(container.querySelector("#test-flow-id-legend")).not.toBeInTheDocument()
            expect(container.querySelector("#radial-layout-button")).not.toBeInTheDocument()
        })

        it("Should render with isStreaming prop", () => {
            const {container} = renderAgentFlowComponent({isStreaming: true})

            // Should render without errors
            expect(container).toBeInTheDocument()
            verifyAgentNodes(container)
        })

        it("Should render plasma edges between agents in conversation when isAwaitingLlm is true", () => {
            // agent1 and agent2 are connected in NETWORK (agent1 -> agent2)
            // Placing both in the same conversation with a valid type triggers plasma edges
            const conversationsWithPlasma: AgentConversation[] = [
                {
                    id: "plasma-conv",
                    agents: new Set([AGENT_1, AGENT_2]),
                    startedAt: new Date(),
                    type: ChatMessageType.AGENT,
                },
            ]

            const {container} = renderAgentFlowComponent({
                isAwaitingLlm: true,
                currentConversations: conversationsWithPlasma,
            })

            // The edge between agent1 (source) and agent2 (target) has id "agent2-edge-agent1"
            // ReactFlow wraps each edge in a group element with data-id matching the edge id
            const plasmaEdgeWrapper = container.querySelector('[data-id="agent2-edge-agent1"]')
            expect(plasmaEdgeWrapper).toBeVisible()

            expect(screen.getByTestId(MOCK_PLASMA_EDGE_TEST_ID)).toBeVisible()
        })
    })

    describe("Thought Bubbles", () => {
        it("Should toggle the thought bubbles setting from the toolbar", async () => {
            renderAgentFlowComponent()

            const thoughtBubbleButton = screen.getByRole("button", {name: "Thought bubbles"})
            expect(thoughtBubbleButton).toHaveAttribute("aria-pressed", "true")

            await user.click(thoughtBubbleButton)
            expect(useSettingsStore.getState().settings.appearance.showThoughtBubbles).toBe(false)
            expect(thoughtBubbleButton).toHaveAttribute("aria-pressed", "false")

            await user.click(thoughtBubbleButton)
            expect(useSettingsStore.getState().settings.appearance.showThoughtBubbles).toBe(true)
            expect(thoughtBubbleButton).toHaveAttribute("aria-pressed", "true")
        })

        it("Should pass the network, conversations and streaming state to the thought bubbles", () => {
            const conversations: AgentConversation[] = [
                {
                    id: CONV_1,
                    agents: new Set([AGENT_1, AGENT_2]),
                    startedAt: new Date(),
                    text: "What is the weather today?",
                    type: ChatMessageType.AGENT,
                },
            ]

            renderAgentFlowComponent({currentConversations: conversations, isStreaming: true})

            screen.getByTestId(MOCK_THOUGHT_BUBBLES_TEST_ID)
            expect(ThoughtBubbles).toHaveBeenLastCalledWith(
                {
                    agentsInNetwork: NETWORK,
                    conversations,
                    isStreaming: true,
                    rightInset: 0,
                    topInset: 0,
                },
                undefined
            )
        })

        it("Should keep the thought bubbles clear of the safe area", () => {
            renderAgentFlowComponent({safeArea: {top: 40, right: 320, bottom: 10, left: 280}})

            expect(ThoughtBubbles).toHaveBeenLastCalledWith(
                expect.objectContaining({rightInset: 320, topInset: 40}),
                undefined
            )
        })

        it("Should still render the thought bubbles when the setting is off", async () => {
            renderAgentFlowComponent()

            await user.click(screen.getByRole("button", {name: "Thought bubbles"}))

            // ThoughtBubbles reads the setting itself, so AgentFlow keeps rendering it either way
            screen.getByTestId(MOCK_THOUGHT_BUBBLES_TEST_ID)
        })
    })

    describe("Conversations", () => {
        it.each<{desc: string; conversations: AgentConversation[] | null}>([
            {desc: "no conversations", conversations: null},
            {desc: "an empty conversations list", conversations: []},
            {
                desc: "conversations with several agents each",
                conversations: [
                    {
                        id: CONV_1,
                        agents: new Set([AGENT_1, AGENT_2]),
                        startedAt: new Date(),
                        type: ChatMessageType.AGENT,
                    },
                    {
                        id: CONV_2,
                        agents: new Set([AGENT_2, AGENT_3]),
                        startedAt: new Date(),
                        type: ChatMessageType.AGENT,
                    },
                ],
            },
            {
                desc: "a conversation with no agents",
                conversations: [
                    {
                        id: CONV_1,
                        agents: new Set<string>(),
                        startedAt: new Date(),
                        text: "Message with no agents",
                        type: ChatMessageType.AGENT,
                    },
                ],
            },
            {
                desc: "a conversation naming an agent outside the network",
                conversations: [
                    {
                        id: CONV_1,
                        agents: new Set([AGENT_1, "not_in_network"]),
                        startedAt: new Date(),
                        text: "Talking to a stranger",
                        type: ChatMessageType.AGENT,
                    },
                ],
            },
        ])("Should show only the network's agents with $desc", ({conversations}) => {
            const {container} = renderAgentFlowComponent({currentConversations: conversations})

            verifyAgentNodes(container)
            expect(ThoughtBubbles).toHaveBeenLastCalledWith(expect.objectContaining({conversations}), undefined)
        })

        it("Should stop highlighting agents when the conversations end", () => {
            const conversations: AgentConversation[] = [
                {
                    id: CONV_1,
                    agents: new Set([AGENT_1, AGENT_2]),
                    startedAt: new Date(),
                    text: "Test message",
                    type: ChatMessageType.AGENT,
                },
            ]

            const {rerender, container} = renderAgentFlowComponent({currentConversations: conversations})
            expect(window.getComputedStyle(screen.getByTestId(AGENT_1)).animation).toMatch(/animation-\w+ 2s infinite/u)

            // Streaming complete
            rerender(
                <ReactFlowProvider>
                    <AgentFlow
                        {...defaultProps}
                        currentConversations={null}
                    />
                </ReactFlowProvider>
            )

            verifyAgentNodes(container)
            expect(window.getComputedStyle(screen.getByTestId(AGENT_1)).animation).toBe("")
            expect(ThoughtBubbles).toHaveBeenLastCalledWith(expect.objectContaining({conversations: null}), undefined)
        })
    })

    describe("Events", () => {
        it("Should handle window resize events", async () => {
            const {container} = renderAgentFlowComponent()

            // Trigger resize wrapped in act
            await act(async () => {
                global.window.dispatchEvent(new Event("resize"))
            })

            // Should not crash
            expect(container).toBeInTheDocument()
        })

        it("Should clean up resize listener on unmount", () => {
            const removeEventListenerSpy = vi.spyOn(window, "removeEventListener")
            const {unmount} = renderAgentFlowComponent()

            unmount()

            // Verify cleanup was called
            expect(removeEventListenerSpy).toHaveBeenCalledWith("resize", expect.any(Function))
        })
    })

    describe("Agent Node Editor", () => {
        it("closes popup even when onSaveAgent throws", async () => {
            const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(vi.fn())
            const consoleDebugSpy = vi.spyOn(console, "debug").mockImplementation(vi.fn())
            const onSaveAgent = vi.fn().mockRejectedValue(new Error("Network failure"))

            act(() => {
                useTempNetworksStore
                    .getState()
                    .setTempNetworks([makeTempNetwork(OLD_NETWORK_ID, [{origin: AGENT_1, tools: []}])])
            })

            const {container} = renderAgentFlowComponent({
                isTemporaryNetwork: true,
                networkId: OLD_NETWORK_ID,
                onSaveAgent,
            })

            clickFlowNode(container.querySelector(`[data-id="${CSS.escape(AGENT_1)}"]`))
            const instructionsField = await screen.findByRole("textbox", {name: INSTRUCTIONS_FIELD})
            await user.clear(instructionsField)
            await user.click(instructionsField)
            await user.paste(UPDATED_INSTRUCTIONS)
            await user.click(screen.getByRole("button", {name: SAVE_BUTTON}))

            expect(consoleErrorSpy).toHaveBeenCalledWith(
                expect.stringContaining("Error saving network"),
                expect.any(Error)
            )
            expect(consoleDebugSpy).toHaveBeenCalledWith(expect.stringContaining("Failed to save agent"))
        })

        it("Should open and close the node popup without saving", async () => {
            const networkKey = "temporary/test-net"
            act(() => {
                useTempNetworksStore
                    .getState()
                    .setTempNetworks([
                        makeTempNetwork(networkKey, [{origin: AGENT_1, tools: [], instructions: "Some instructions."}]),
                    ])
            })
            const {container} = renderAgentFlowComponent({
                isTemporaryNetwork: true,
                networkId: networkKey,
            })

            const agent1Node = container.querySelector(`[data-id="${CSS.escape(AGENT_1)}"]`)
            expect(agent1Node).toBeInTheDocument()
            clickFlowNode(agent1Node)

            // Popup opens
            const cancelButton = await screen.findByRole("button", {name: "Cancel"})

            // Cancel closes the popup
            await user.click(cancelButton)
            await waitFor(() => expect(screen.queryByRole("button", {name: "Cancel"})).not.toBeInTheDocument())
        })

        it("Should NOT open popup when clicking an agent node on a permanent network", async () => {
            const networkKey = "industry/banking_ops"
            // isTemporaryNetwork defaults to undefined/false — no seeding needed since popup won't open
            const {container} = renderAgentFlowComponent({networkId: networkKey})

            const agent1Node = container.querySelector(`[data-id="${CSS.escape(AGENT_1)}"]`)
            clickFlowNode(agent1Node)

            // Popup must not appear
            expect(screen.queryByRole("button", {name: SAVE_BUTTON})).not.toBeInTheDocument()
        })

        it.each([
            ["coded_tool", "coded_tool"],
            ["external_agent", "external_agent"],
            ["langchain_tool", "langchain_tool"],
        ])("Should NOT open popup when clicking a %s node in a temporary network", async (label, displayAs) => {
            const networkKey = `temporary/test-${label}`
            act(() => {
                useTempNetworksStore
                    .getState()
                    .setTempNetworks([
                        makeTempNetwork(networkKey, [{origin: AGENT_1, tools: [], display_as: displayAs}]),
                    ])
            })

            const {container} = renderAgentFlowComponent({
                isTemporaryNetwork: true,
                networkId: networkKey,
                agentsInNetwork: [{origin: AGENT_1, tools: [], display_as: displayAs}],
            })

            clickFlowNode(container.querySelector(`[data-id="${CSS.escape(AGENT_1)}"]`))
            expect(screen.queryByRole("button", {name: SAVE_BUTTON})).not.toBeInTheDocument()
        })

        it("Should open popup when clicking an llm_agent node in a temporary network", async () => {
            const networkKey = "temporary/test-llm-agent"
            act(() => {
                useTempNetworksStore
                    .getState()
                    .setTempNetworks([
                        makeTempNetwork(networkKey, [{origin: AGENT_1, tools: [], display_as: LLM_AGENT_DISPLAY}]),
                    ])
            })

            const {container} = renderAgentFlowComponent({
                isTemporaryNetwork: true,
                networkId: networkKey,
                agentsInNetwork: [{origin: AGENT_1, tools: [], display_as: LLM_AGENT_DISPLAY}],
            })

            clickFlowNode(container.querySelector(`[data-id="${CSS.escape(AGENT_1)}"]`))
            expect(await screen.findByRole("button", {name: SAVE_BUTTON})).toBeInTheDocument()
        })

        // ReactFlow selects a focused node on Enter but never fires onNodeClick from the keyboard, so AgentFlow
        // routes Enter on a focused node to the editor. Only Enter, and only when the key target is a node, opens it.
        it.each<KeyboardOpenTestCase>([
            {
                desc: "open the popup after tabbing to an llm_agent node and pressing Enter",
                target: AGENT_1_NODE,
                key: "Enter",
                opens: true,
            },
            {
                desc: "not open the popup when a non-Enter key is pressed on a node",
                target: AGENT_1_NODE,
                key: "a",
                opens: false,
            },
            {
                desc: "not open the popup when Enter is pressed off any node",
                target: FLOW_WRAPPER,
                key: "Enter",
                opens: false,
            },
        ])("Should $desc", async ({target, key, opens}) => {
            const networkKey = "temporary/test-keyboard-open"
            act(() => {
                useTempNetworksStore
                    .getState()
                    .setTempNetworks([
                        makeTempNetwork(networkKey, [{origin: AGENT_1, tools: [], display_as: LLM_AGENT_DISPLAY}]),
                    ])
            })

            const {container} = renderAgentFlowComponent({
                isTemporaryNetwork: true,
                networkId: networkKey,
                agentsInNetwork: [{origin: AGENT_1, tools: [], display_as: LLM_AGENT_DISPLAY}],
            })

            const element = container.querySelector(target)
            if (opens) {
                const visited = new Set<Element | null>()
                while (document.activeElement !== element && !visited.has(document.activeElement)) {
                    visited.add(document.activeElement)
                    await user.tab()
                }
                expect(element).toHaveFocus()
                await user.keyboard("{Enter}")
                await screen.findByRole("button", {name: SAVE_BUTTON})
            } else {
                pressKeyOnFlowNode(element, key)
                expect(screen.queryByRole("button", {name: SAVE_BUTTON})).not.toBeInTheDocument()
            }
        })
    })

    describe("Publishing", () => {
        const PUBLISHABLE_NETWORK_NAME = "Published Network"

        const renderPublishableNetwork = (overrides: Partial<AgentFlowProps> = {}) => {
            useTempNetworksStore
                .getState()
                .setTempNetworks([
                    {...makeTempNetwork(OLD_NETWORK_ID, [], "published_network"), networkHocon: "{ tools: [] }"},
                ])
            renderAgentFlowComponent({
                isTemporaryNetwork: true,
                networkDisplayName: PUBLISHABLE_NETWORK_NAME,
                networkId: OLD_NETWORK_ID,
                ...overrides,
            })
        }

        beforeEach(() => {
            useSettingsStore.getState().updateSettings({publish: {serverUrl: "https://publish.test", orgName: "org"}})
            useEnvironmentStore.getState().setEnablePublishing(true)
            useEnvironmentStore.setState({publishServerUrl: null})
            vi.mocked(listPublishedNetworks).mockResolvedValue([])
        })

        it("Should offer to publish a temporary network", async () => {
            renderPublishableNetwork()

            await screen.findByRole("button", {name: "Publish"})
        })

        it("Should still offer to publish while the network editor is open", async () => {
            renderPublishableNetwork({isEditingNetwork: true})

            await screen.findByRole("button", {name: "Publish"})
        })

        it("Should offer to publish with the default publish server when none is set in Settings", async () => {
            useSettingsStore.getState().updateSettings({publish: {serverUrl: null}})
            useEnvironmentStore.setState({publishServerUrl: "https://default-publish.test"})
            renderPublishableNetwork()

            await screen.findByRole("button", {name: "Publish"})
        })

        it("Should not offer to publish until there's a publish server", () => {
            useSettingsStore.getState().updateSettings({publish: {serverUrl: null}})
            renderPublishableNetwork()

            // First proves the bar, where the button would appear, is on screen
            screen.getByText(PUBLISHABLE_NETWORK_NAME)

            expect(screen.queryByRole("button", {name: "Publish"})).not.toBeInTheDocument()
        })

        it("Should not offer to publish a permanent network", () => {
            const networkName = "Regular Net"
            renderAgentFlowComponent({networkDisplayName: networkName})

            // First proves the bar, where the button would appear, is on screen
            screen.getByText(networkName)

            expect(screen.queryByRole("button", {name: "Publish"})).not.toBeInTheDocument()
        })
    })

    describe("NetworkEditorDock", () => {
        it("Should show the Edit button on a temporary network and invoke onEnterEditMode when clicked", async () => {
            const networkName = "Temp Net"
            const setIsEditingNetwork = vi.fn()
            renderAgentFlowComponent({
                networkDisplayName: networkName,
                isTemporaryNetwork: true,
                isAwaitingLlm: false,
                setIsEditingNetwork,
            })

            await screen.findByText(networkName)

            // Network editor should not currently be visible
            await waitFor(() => {
                expect(screen.queryByText("Network Editor")).not.toBeInTheDocument()
            })

            // Target the dock's Edit button by its visible text; node hover edit icons share the "Edit"
            // accessible name (via aria-label) but render no text.
            const editBtn = await screen.findByText("Edit")
            await user.click(editBtn)

            expect(setIsEditingNetwork).toHaveBeenCalledWith(true)
        })

        it("Should hide the Edit button for permanent networks", async () => {
            const networkName = "Regular Net"
            renderAgentFlowComponent({
                networkDisplayName: networkName,
                isTemporaryNetwork: false,
            })
            await screen.findByText(networkName)
            expect(screen.queryByText("Edit")).not.toBeInTheDocument()
        })

        it("Should not show the Edit button when already in edit mode", async () => {
            const networkName = "Temp Net"

            renderAgentFlowComponent({
                networkDisplayName: networkName,
                isTemporaryNetwork: true,
                isEditingNetwork: true,
                setIsEditingNetwork: vi.fn(),
            })

            await screen.findByText(networkName)

            expect(screen.queryByText("Edit")).not.toBeInTheDocument()
        })

        it("Should not show the Edit button when awaiting LLM", async () => {
            const networkName = "Temp Net"
            renderAgentFlowComponent({
                networkDisplayName: networkName,
                isTemporaryNetwork: true,
                isAwaitingLlm: true,
            })
            await screen.findByText(networkName)
            expect(screen.queryByText("Edit")).not.toBeInTheDocument()
        })

        it("shows the network editor dock when isEditingNetwork and isTemporaryNetwork are true", () => {
            renderAgentFlowComponent({
                isEditingNetwork: true,
                isTemporaryNetwork: true,
                networkId: DOCK_NETWORK_ID,
                networkDisplayName: DOCK_NETWORK_NAME,
            })

            expect(screen.getByText(DOCK_HEADER)).toBeInTheDocument()
            expect(screen.queryByText("Edit")).not.toBeInTheDocument()
        })

        it("does not show the dock when isEditMode is false", () => {
            renderAgentFlowComponent({
                isTemporaryNetwork: true,
                networkId: DOCK_NETWORK_ID,
                networkDisplayName: DOCK_NETWORK_NAME,
            })

            // It is an editable network, but we didn't click the button to enter edit mode.
            expect(screen.queryByText(DOCK_HEADER)).not.toBeInTheDocument()
        })

        it("does not show the edit button for permanent networks", async () => {
            renderAgentFlowComponent({
                isTemporaryNetwork: false,
                networkId: DOCK_NETWORK_ID,
                networkDisplayName: DOCK_NETWORK_NAME,
            })

            // Should still have the title
            await screen.findByText(DOCK_NETWORK_NAME)

            // ...but no edit button
            expect(screen.queryByText("Edit")).not.toBeInTheDocument()
        })

        it("does not show the edit button when isAwaitingLlm is true", async () => {
            renderAgentFlowComponent({
                isTemporaryNetwork: true,
                networkId: DOCK_NETWORK_ID,
                networkDisplayName: DOCK_NETWORK_NAME,
                isAwaitingLlm: true,
            })

            // Should still have the title
            await screen.findByText(DOCK_NETWORK_NAME)

            // ...but no edit button
            expect(screen.queryByText("Edit")).not.toBeInTheDocument()
        })
    })
})
