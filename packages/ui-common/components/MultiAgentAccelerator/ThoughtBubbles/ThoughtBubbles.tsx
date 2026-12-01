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
// dummy message
// dummy message 2
import {styled, useTheme} from "@mui/material/styles"
import {FC} from "react"

import {ThoughtBubble} from "./ThoughtBubble"
import {useThoughtBubbles} from "./useThoughtBubbles"
import {ConnectivityInfo} from "../../../generated/neuro-san/NeuroSanClient"
import {useSettingsStore} from "../../../state/Settings"
import {AgentConversation} from "../AgentConversations"

//#region: Types

interface ThoughtBubblesProps {
    /** The agents in the network. Bubbles involving the frontman are shown first. */
    readonly agentsInNetwork: readonly ConnectivityInfo[]
    /** The current agent conversations. Each one with text and at least two agents becomes a bubble. */
    readonly conversations?: AgentConversation[] | null
    /** Bubbles expire only while streaming, and are cleared when streaming ends. */
    readonly isStreaming?: boolean
    /** Distance (px) to keep bubbles from the right edge of the canvas, e.g. to clear a floating panel */
    readonly rightInset?: number
    /** Distance (px) to keep bubbles from the top edge of the canvas, e.g. to clear the navbar */
    readonly topInset?: number
}

//#endregion: Types

//#region: Constants

// Semi-transparent connecting lines
const CONNECTING_LINE_OPACITY = 0.3

//#endregion: Constants

//#region: Styled Components

const OverlayContainer = styled("div")({
    position: "absolute",
    left: 0,
    top: 0,
    width: "100%",
    height: "100%",
    pointerEvents: "none",
    zIndex: 10000,
})

//#endregion: Styled Components

/**
 * Visual overlay on the agent graph: a stack of thought bubbles showing what the agents are saying to each other,
 * with dashed lines to the agents involved. Not part of the React Flow graph itself.
 */
export const ThoughtBubbles: FC<ThoughtBubblesProps> = ({
    agentsInNetwork,
    conversations,
    isStreaming = false,
    rightInset = 0,
    topInset = 0,
}) => {
    const theme = useTheme()
    const showThoughtBubbles = useSettingsStore((state) => state.settings.appearance.showThoughtBubbles)
    const {bubbles, onHoverChange, registerLineRef, registerTextRef} = useThoughtBubbles({
        agentsInNetwork,
        conversations,
        isStreaming,
    })

    if (!showThoughtBubbles) return null

    // Connecting lines use the accent color (CSS variable when available, so it tracks the active color scheme)
    const connectingLineColor = (theme.vars ?? theme).palette.primary.main

    return (
        <OverlayContainer>
            <svg
                style={{
                    position: "fixed",
                    left: 0,
                    top: 0,
                    width: "100vw",
                    height: "100vh",
                    pointerEvents: "none",
                    zIndex: 9998,
                    opacity: 1,
                }}
            >
                {bubbles
                    .filter(({lines}) => lines.length > 0)
                    .map(({animationDelay, id, lines}) => (
                        <g key={`line-group-${id}`}>
                            {lines.map(({key, x1, y1, x2, y2}) => (
                                <line
                                    key={`line-${key}`}
                                    ref={(element) => registerLineRef(key, element)}
                                    x1={x1}
                                    y1={y1}
                                    x2={x2}
                                    y2={y2}
                                    stroke={connectingLineColor}
                                    strokeWidth="3"
                                    strokeDasharray="3,3"
                                    style={{
                                        opacity: CONNECTING_LINE_OPACITY,
                                        transition: `opacity 600ms cubic-bezier(0.2, 0, 0.2, 1) ${animationDelay}ms`,
                                    }}
                                />
                            ))}
                        </g>
                    ))}
            </svg>

            {bubbles.map(({animationDelay, id, index, isHovered, isTruncated, text}) => (
                <ThoughtBubble
                    animationDelay={animationDelay}
                    id={id}
                    index={index}
                    isHovered={isHovered}
                    isTruncated={isTruncated}
                    key={id}
                    onMouseEnter={() => onHoverChange(id)}
                    onMouseLeave={() => onHoverChange(null)}
                    rightInset={rightInset}
                    text={text}
                    textRef={(element) => registerTextRef(id, element)}
                    topInset={topInset}
                />
            ))}
        </OverlayContainer>
    )
}
