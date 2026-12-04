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
import {alpha, useTheme} from "@mui/material/styles"
import {
    applyNodeChanges,
    Background,
    BackgroundVariant,
    ConnectionMode,
    EdgeTypes,
    getViewportForBounds,
    NodeChange,
    NodeMouseHandler,
    ReactFlow,
    Node as RFNode,
    NodeTypes as RFNodeTypes,
    useReactFlow,
    useStoreApi,
} from "@xyflow/react"
import {FC, KeyboardEventHandler, useCallback, useEffect, useMemo, useRef, useState} from "react"

import {AgentConversation} from "../AgentConversations"
import {AgentNode, AgentNodeProps} from "./AgentNode"
import {AgentNetworkDefinitionEntry} from "../const"
import {FlowControls} from "./FlowControls"
import {getLevelCount, getRadialBounds, layoutLinear, layoutRadial, LayoutResult} from "./GraphLayouts"
import {Legend} from "./Legend"
import {NetworkHud, NetworkHudStatus} from "./NetworkHud"
import {PlasmaEdge} from "./PlasmaEdge"
import {RadialGuides} from "./RadialGuides"
import {AgentIconSuggestions} from "../../../controller/Types/AgentIconSuggestions"
import {ConnectivityInfo} from "../../../generated/neuro-san/NeuroSanClient"
import {useEnvironmentStore} from "../../../state/Environment"
import {usePublishServerUrl} from "../../../state/Publish"
import {usePalette, useSettingsStore} from "../../../state/Settings"
import {useTempNetworksStore} from "../../../state/TemporaryNetworks"
import {auroraBackground, getSheen, GRAIN_TEXTURE, SHEEN_EASE, SHEEN_RADIUS_SURFACE} from "../../../Theme/sheen"
import {getZIndex} from "../../../utils/zIndexLayers"
import {AgentNodeEditor} from "../Editor/AgentNodeEditor"
import {NetworkEditorDock} from "../Editor/NetworkEditorDock"
import {isEditableAgent} from "../TemporaryNetworks"
import {ThoughtBubbles} from "../ThoughtBubbles/ThoughtBubbles"

//#region: Types

/**
 * Insets (px) of the part of the canvas that is not covered by floating UI (side panels, navbar). The canvas itself
 * is full-bleed; the HUD, toolbar, thought bubbles and fit-view framing are kept inside this "safe area".
 */
export interface CanvasSafeArea {
    readonly top: number
    readonly right: number
    readonly bottom: number
    readonly left: number
}

export interface AgentFlowProps {
    readonly agentCounts?: Map<string, number>
    readonly agentIconSuggestions?: AgentIconSuggestions
    readonly agentsInNetwork: ConnectivityInfo[]
    readonly currentConversations?: AgentConversation[] | null
    readonly currentUser?: string
    /**
     * Extra sly_data entries to merge into each outgoing request. For example, API keys for BYOK.
     */
    readonly extraSlyData?: Record<string, unknown>
    readonly id: string
    readonly isAwaitingLlm?: boolean
    readonly isAgentNetworkDesignerMode?: boolean
    readonly isEditingNetwork?: boolean
    readonly isStreaming?: boolean
    readonly isTemporaryNetwork?: boolean
    /** The history key for the currently selected network (used to scope sly_data reads/writes per network). */
    readonly networkId?: string
    readonly neuroSanURL?: string
    /**
     * Region of the canvas left uncovered by floating panels. Defaults to the whole canvas.
     */
    readonly safeArea?: CanvasSafeArea
    /**
     * Called after a popup save triggers a new network reservation that replaces the currently viewed network.
     * @param oldNetworkId The agent_name of the network that was replaced.
     * @param newNetworkId The agent_name of the replacement network to navigate to.
     */
    readonly networkDisplayName?: string
    /**
     * Setter for changing the selected network.
     */
    readonly setSelectedNetwork?: (network: string | null) => void
    readonly setIsEditingNetwork?: (value: boolean) => void
    readonly onSaveAgent?: (
        agentName: string,
        updated: AgentNetworkDefinitionEntry[],
        agentNetworkName: string | undefined,
        signal: AbortSignal
    ) => Promise<void>
}

//#endregion: Types

//#region: Constants

const NO_INSETS: CanvasSafeArea = {top: 0, right: 0, bottom: 0, left: 0}

// Gap between the safe-area edge and the floating HUD / toolbar (px)
const FLOATING_GAP = 12

// Extra room reserved above and below the graph for the HUD and toolbar when fitting the view (px)
const HUD_CLEARANCE = 64
const TOOLBAR_CLEARANCE = 72

// Duration of animated fit-view transitions (ms)
export const FIT_VIEW_DURATION_MS = 550

//#endregion: Constants

//#region: Helpers

/**
 * Filters node events based on the current mode. Don't allow any topological-modifying events (adding, deleting nodes)
 * and in Agent Network Designer mode, don't allow dragging nodes (position changes) either.
 * @param change The node change event to filter.
 * @param isAgentNetworkDesignerMode Whether the flow is in Agent Network Designer mode (read-only preview).
 * @return True if the event should be allowed, false if it should be filtered out.
 */
export const filterNodeEvents = (change: NodeChange<RFNode<AgentNodeProps>>, isAgentNetworkDesignerMode: boolean) => {
    // Only allow nodes to be dragged, no topological edits to the graph (read-only)
    if (["remove", "add", "replace"].includes(change.type)) return false

    // Disallow dragging nodes in AND mode since it's supposed to be a read-only preview but
    // pass along all other event types as
    return !(change.type === "position" && isAgentNetworkDesignerMode)
}

//#endregion: Helpers

export const AgentFlow: FC<AgentFlowProps> = ({
    agentCounts,
    agentIconSuggestions,
    agentsInNetwork,
    currentConversations,
    currentUser,
    extraSlyData,
    id,
    isAgentNetworkDesignerMode,
    isAwaitingLlm,
    isEditingNetwork,
    isStreaming,
    isTemporaryNetwork,
    networkDisplayName,
    networkId,
    neuroSanURL,
    onSaveAgent,
    safeArea = NO_INSETS,
    setIsEditingNetwork,
    setSelectedNetwork,
}) => {
    const theme = useTheme()
    // CSS-variable references when available, so colors follow the active color scheme
    const themeVars = theme.vars ?? theme

    // Default (non-plasma) edges: the accent color at reduced strength, so active plasma edges stand out
    const edgeColor = `color-mix(in srgb, ${themeVars.palette.primary.main} 45%, transparent)`

    const {fitView, getNodes, setViewport} = useReactFlow<RFNode<AgentNodeProps>>()
    const storeApi = useStoreApi()
    const flowWrapperRef = useRef<HTMLDivElement | null>(null)
    const fitViewFrameRef = useRef<number | null>(null)

    const enablePublishing = useEnvironmentStore((state) => state.enablePublishing)

    const layout = useSettingsStore((state) => state.settings.appearance.layout)

    // Frame the graph inside the safe area, leaving room for the HUD (top) and toolbar (bottom)
    const {top: safeTop, right: safeRight, bottom: safeBottom, left: safeLeft} = safeArea
    const fitViewOptions = useMemo(
        () => ({
            duration: FIT_VIEW_DURATION_MS,
            padding: {
                top: `${safeTop + HUD_CLEARANCE}px` as const,
                right: `${safeRight + FLOATING_GAP * 2}px` as const,
                bottom: `${safeBottom + TOOLBAR_CLEARANCE}px` as const,
                left: `${safeLeft + FLOATING_GAP * 2}px` as const,
            },
        }),
        [safeBottom, safeLeft, safeRight, safeTop]
    )

    // The radial layout frames the square around the Frontman and its rings, so the Frontman sits in the middle with
    // every ring in view. The linear layout frames its nodes.
    const frameGraph = useCallback(() => {
        if (layout !== "radial") {
            void fitView(fitViewOptions)
            return
        }

        const {height, maxZoom, minZoom, width} = storeApi.getState()
        const bounds = getRadialBounds(getLevelCount(getNodes()))
        void setViewport(getViewportForBounds(bounds, width, height, minZoom, maxZoom, fitViewOptions.padding), {
            duration: FIT_VIEW_DURATION_MS,
        })
    }, [fitView, fitViewOptions, getNodes, layout, setViewport, storeApi])

    const scheduleFitView = useCallback(() => {
        if (fitViewFrameRef.current !== null) {
            window.cancelAnimationFrame(fitViewFrameRef.current)
        }

        fitViewFrameRef.current = window.requestAnimationFrame(() => {
            fitViewFrameRef.current = null
            frameGraph()
        })
    }, [frameGraph])

    // Horizontal offset (px) of the safe area's center from the canvas center: floating chrome is centered on it
    const safeCenterOffset = (safeLeft - safeRight) / 2

    useEffect(() => {
        return () => {
            if (fitViewFrameRef.current !== null) {
                window.cancelAnimationFrame(fitViewFrameRef.current)
                fitViewFrameRef.current = null
            }
        }
    }, [])

    /**
     * Effect to observe the flow wrapper's size and trigger fitView when it changes.
     * This ensures that the flow view adjusts to the container size. If the user resizes that window itself,
     * that will also cause the container size to change so this event will catch it.
     */
    useEffect(() => {
        if (!flowWrapperRef.current) return undefined

        const resizeObserver = new ResizeObserver(([entry]) => {
            if (entry.contentRect.width > 0 && entry.contentRect.height > 0) {
                scheduleFitView()
            }
        })

        resizeObserver.observe(flowWrapperRef.current)

        return () => {
            resizeObserver.disconnect()
        }
    }, [scheduleFitView])

    const updateSettings = useSettingsStore((state) => state.updateSettings)

    const graphColoringOption = useSettingsStore((state) => state.settings.appearance.graphColoringOption)
    const showRadialGuides = useSettingsStore((state) => state.settings.appearance.showRadialGuides)
    const showThoughtBubbles = useSettingsStore((state) => state.settings.appearance.showThoughtBubbles)

    // Read temporary networks to find agent_network_definition for the currently selected network.
    const tempNetworks = useTempNetworksStore((state) => state.tempNetworks)

    const publishServerUrl = usePublishServerUrl()

    const currentTempNetwork = useMemo(
        () => (networkId ? tempNetworks.find((n) => n.agentInfo.agent_name === networkId) : undefined),
        [networkId, tempNetworks]
    )

    // Display option for agent/network names
    const useNativeNames = useSettingsStore((state) => state.settings.appearance.useNativeNames)

    const isHeatmap = graphColoringOption === "heatmap"

    const palette = usePalette()

    // Create the flow layout depending on user preference
    // Memoize layoutResult so it only recalculates when relevant data changes
    const layoutResult: LayoutResult = useMemo(() => {
        if (agentsInNetwork.length > 0) {
            return layout === "linear"
                ? layoutLinear({
                      agentCounts: isHeatmap ? agentCounts : undefined,
                      agentIconSuggestions,
                      agentsInNetwork,
                      currentConversations,
                      isAgentNetworkDesignerMode,
                      isAwaitingLlm,
                      isTemporaryNetwork,
                      useNativeNames,
                  })
                : layoutRadial({
                      agentCounts: isHeatmap ? agentCounts : undefined,
                      agentIconSuggestions,
                      agentsInNetwork,
                      currentConversations,
                      isAgentNetworkDesignerMode,
                      isAwaitingLlm,
                      isTemporaryNetwork,
                      useNativeNames,
                  })
        } else {
            return {nodes: [], edges: []}
        }
    }, [
        agentCounts,
        agentIconSuggestions,
        agentsInNetwork,
        currentConversations,
        isAgentNetworkDesignerMode,
        isAwaitingLlm,
        isHeatmap,
        isTemporaryNetwork,
        layout,
        useNativeNames,
    ])

    const [nodes, setNodes] = useState<RFNode<AgentNodeProps>[]>(layoutResult.nodes)

    // Sync up the nodes with the layout result
    useEffect(() => {
        setNodes(layoutResult.nodes)
    }, [layoutResult.nodes])

    // Track which node the user clicked on so we can open the popup
    const [selectedAgent, setSelectedAgent] = useState<{
        agentId: string
        agentName: string
        initialInstructions: string
        initialDescription: string
    } | null>(null)
    const [isPopupOpen, setIsPopupOpen] = useState<boolean>(false)

    const openNodeEditor = useCallback(
        (node: RFNode<AgentNodeProps>) => {
            // Popup is only available for temporary networks.
            if (!isTemporaryNetwork) return

            // Only llm_agent nodes support instructions/description editing.
            if (!isEditableAgent(node.data.displayAs)) return

            // Find the agent's existing instructions and description from the temp network definition.
            const currentAgentDefinition = currentTempNetwork?.agentNetworkDefinition?.find((e) => e.origin === node.id)

            setSelectedAgent({
                agentId: node.id,
                agentName: node.data.agentName,
                initialInstructions: currentAgentDefinition?.instructions ?? "",
                initialDescription: currentAgentDefinition?.description ?? "",
            })
            setIsPopupOpen(true)
        },
        [currentTempNetwork, isTemporaryNetwork]
    )

    const handleNodeClick: NodeMouseHandler<RFNode<AgentNodeProps>> = useCallback(
        (_event, node) => openNodeEditor(node),
        [openNodeEditor]
    )

    // ReactFlow makes nodes focusable and selects them on Enter, but it never fires onNodeClick from the keyboard.
    // Route Enter on a focused node to the editor so keyboard users can open a node the same way a click does.
    const handleNodeKeyDown = useCallback<KeyboardEventHandler<HTMLDivElement>>(
        (event) => {
            if (event.key !== "Enter") return

            const target = event.target
            if (!(target instanceof HTMLElement)) return

            const nodeId = target.closest<HTMLElement>(".react-flow__node")?.dataset["id"]
            const node = nodeId ? nodes.find((n) => n.id === nodeId) : undefined
            if (node) openNodeEditor(node)
        },
        [nodes, openNodeEditor]
    )

    const edges = layoutResult.edges

    // Re-frame when the network, layout or safe area changes
    useEffect(() => {
        scheduleFitView()
    }, [agentsInNetwork, layout, scheduleFitView])

    const onNodesChange = useCallback(
        (changes: NodeChange<RFNode<AgentNodeProps>>[]) => {
            setNodes((currentNodes) =>
                applyNodeChanges<RFNode<AgentNodeProps>>(
                    changes.filter((change) => filterNodeEvents(change, isAgentNetworkDesignerMode)),
                    currentNodes
                )
            )
        },
        [isAgentNetworkDesignerMode]
    )

    // Why not just a "const"? See: https://reactflow.dev/learn/customization/custom-nodes
    // "It’s important that the nodeTypes are memoized or defined outside the component. Otherwise, React creates
    // a new object on every render which leads to performance issues and bugs."
    const nodeTypes: RFNodeTypes = useMemo(
        () => ({
            agentNode: AgentNode,
        }),
        []
    )

    const edgeTypes: EdgeTypes = useMemo(
        () => ({
            plasmaEdge: PlasmaEdge,
        }),
        []
    )

    // Number of depth levels in the network, counting the Frontman's level 0
    const levelCount = useMemo(() => getLevelCount(nodes), [nodes])

    // Floating top-center HUD: network name, live status, agent count, plus the Edit / Publish actions
    const getHud = () => {
        if (!networkDisplayName) return null

        let hudStatus: NetworkHudStatus = "idle"
        if (isAwaitingLlm) {
            hudStatus = currentConversations?.length ? "streaming" : "thinking"
        }

        return (
            <NetworkHud
                agentCount={agentsInNetwork?.length ?? 0}
                centerOffset={safeCenterOffset}
                id={id}
                isEditingNetwork={isEditingNetwork}
                isPublishingAvailable={enablePublishing && Boolean(publishServerUrl) && !isAgentNetworkDesignerMode}
                networkDisplayName={networkDisplayName}
                onEditNetwork={() => setIsEditingNetwork(true)}
                status={hudStatus}
                tempNetwork={currentTempNetwork}
                top={safeTop + FLOATING_GAP}
            />
        )
    }

    const sheen = getSheen(theme)

    return (
        <Box
            id={`${id}-outer-box`}
            sx={{
                display: "flex",
                flexDirection: "column",
                position: "relative",
                height: "100%",
                width: "100%",
                overflow: "hidden",
                backgroundColor: themeVars.palette.background.default,
                backgroundImage: auroraBackground(theme),

                // Vignette + film grain over the aurora: pulls the eye to the middle of the canvas
                "&::before": {
                    backgroundImage: `radial-gradient(ellipse 75% 70% at 50% 50%, transparent 55%, ${alpha(
                        theme.palette.background.default,
                        0.85
                    )})`,
                    content: '""',
                    inset: 0,
                    pointerEvents: "none",
                    position: "absolute",
                    zIndex: 0,
                },
                "&::after": {
                    backgroundImage: GRAIN_TEXTURE,
                    content: '""',
                    inset: 0,
                    mixBlendMode: "overlay",
                    opacity: 0.18,
                    pointerEvents: "none",
                    position: "absolute",
                    zIndex: 0,
                },

                // Default (non-plasma) edges: translucent accent with a soft glow. Arrow markers match via
                // defaultMarkerColor. Plasma edges draw their own glow.
                "--xy-edge-stroke": edgeColor,
                "& .react-flow__edge-default .react-flow__edge-path": {
                    filter: `drop-shadow(0 0 3px ${sheen.glow})`,
                    strokeLinecap: "round",
                },

                // Nodes are custom (glass discs + name pill); no wrapper chrome
                "& .react-flow__node": {
                    border: "none",
                },

                "& .react-flow__panel": {
                    color: themeVars.palette.text.primary,
                },

                // Dot grid: soft accent dots
                "& .react-flow__background circle, & .react-flow__background path": {
                    opacity: 0.9,
                },
            }}
        >
            <Box
                id={`${id}-react-flow-wrapper`}
                ref={flowWrapperRef}
                sx={{
                    display: "flex",
                    flex: 1,
                    flexDirection: "column",
                    minHeight: 0,
                    position: "relative",
                    zIndex: 1,
                }}
            >
                {getHud()}
                <ReactFlow
                    connectionMode={ConnectionMode.Loose}
                    defaultMarkerColor={edgeColor}
                    edgeTypes={edgeTypes}
                    edges={edges}
                    id={`${id}-react-flow`}
                    nodeTypes={nodeTypes}
                    nodes={nodes}
                    nodesDraggable={!isAgentNetworkDesignerMode}
                    onKeyDown={handleNodeKeyDown}
                    onNodeClick={handleNodeClick}
                    onNodesChange={onNodesChange}
                >
                    {!isAwaitingLlm && (
                        <>
                            <Background
                                gap={22}
                                id={`${id}-background`}
                                size={1.4}
                                variant={BackgroundVariant.Dots}
                            />
                            {!isAgentNetworkDesignerMode && !isEditingNetwork && (
                                <FlowControls
                                    bottom={safeBottom + FLOATING_GAP}
                                    centerOffset={safeCenterOffset}
                                    onFitView={frameGraph}
                                    layout={layout}
                                    onLayoutChange={(newLayout) => updateSettings({appearance: {layout: newLayout}})}
                                    onShowRadialGuidesChange={(show) =>
                                        updateSettings({appearance: {showRadialGuides: show}})
                                    }
                                    onShowThoughtBubblesChange={(show) =>
                                        updateSettings({appearance: {showThoughtBubbles: show}})
                                    }
                                    showRadialGuides={showRadialGuides}
                                    showThoughtBubbles={showThoughtBubbles}
                                >
                                    <Legend
                                        agentCount={agentsInNetwork?.length ?? 0}
                                        coloringOption={graphColoringOption}
                                        id={id}
                                        levelCount={levelCount}
                                        onColoringOptionChange={(option) =>
                                            updateSettings({appearance: {graphColoringOption: option}})
                                        }
                                        palette={palette}
                                    />
                                </FlowControls>
                            )}
                            <RadialGuides
                                id={id}
                                isEnabled={showRadialGuides}
                                layout={layout}
                                levelCount={levelCount}
                            />
                        </>
                    )}
                </ReactFlow>
                <ThoughtBubbles
                    agentsInNetwork={agentsInNetwork}
                    conversations={currentConversations}
                    isStreaming={isStreaming}
                    rightInset={safeRight}
                    topInset={safeTop}
                />
            </Box>
            {isTemporaryNetwork && !isAwaitingLlm && (
                // Floating glass card for the editor dock, kept inside the safe area. Hidden while the dock is closed.
                <Box
                    id={`${id}-network-editor-dock-card`}
                    sx={{
                        borderRadius: `${SHEEN_RADIUS_SURFACE}px`,
                        bottom: `${safeBottom + FLOATING_GAP}px`,
                        boxShadow: `0 24px 60px -20px rgba(0, 0, 0, 0.6), 0 0 0 1px ${sheen.glassBorder}`,
                        left: `${safeLeft + FLOATING_GAP}px`,
                        overflow: "hidden",
                        position: "absolute",
                        right: `${safeRight + FLOATING_GAP}px`,
                        transition: `left 0.55s ${SHEEN_EASE}, right 0.55s ${SHEEN_EASE}`,
                        zIndex: getZIndex(2, theme),
                        "&:empty": {display: "none"},
                    }}
                >
                    <NetworkEditorDock
                        currentUser={currentUser}
                        extraSlyData={extraSlyData}
                        id={`${id}-network-editor-dock`}
                        isEditingNetwork={isEditingNetwork}
                        networkId={networkId}
                        neuroSanURL={neuroSanURL}
                        setIsEditingNetwork={setIsEditingNetwork}
                        setSelectedNetwork={setSelectedNetwork}
                        tempNetworks={tempNetworks}
                    />
                </Box>
            )}
            {selectedAgent && !isAwaitingLlm && (
                <AgentNodeEditor
                    agentId={selectedAgent.agentId}
                    agentName={selectedAgent.agentName}
                    initialInstructions={selectedAgent.initialInstructions}
                    initialDescription={selectedAgent.initialDescription}
                    isOpen={isPopupOpen}
                    networkId={networkId}
                    onSaveAgent={onSaveAgent}
                    setIsPopupOpen={setIsPopupOpen}
                />
            )}
        </Box>
    )
}
