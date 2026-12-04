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

import {useTheme} from "@mui/material/styles"
import {useStore} from "@xyflow/react"
import {FC} from "react"

import {NODE_HEIGHT, NODE_WIDTH} from "./AgentNode"
import {Layout} from "../../../state/Settings"
import {BASE_RADIUS, DEFAULT_FRONTMAN_X_POS, DEFAULT_FRONTMAN_Y_POS, LEVEL_SPACING} from "../const"

export interface RadialGuidesProps {
    readonly id: string
    /** Whether the user has turned radial guides on */
    readonly isEnabled: boolean
    readonly layout: Layout
    /** Number of depth levels in the network, counting the Frontman's level 0 */
    readonly levelCount: number
}

// Guides are centered on the Frontman node
const CENTER_X = DEFAULT_FRONTMAN_X_POS + NODE_WIDTH / 2
const CENTER_Y = DEFAULT_FRONTMAN_Y_POS + NODE_HEIGHT / 2

/**
 * Dashed rings around the Frontman, one for each depth level that has agents on it to guide the eye in the radial
 * layout. Shown only when enabled, in the radial layout, for a network deeper than the Frontman alone.
 *
 * Reads the viewport transform itself so that panning and zooming re-render only the guides, not the whole flow.
 * Must be rendered inside a React Flow provider.
 */
export const RadialGuides: FC<RadialGuidesProps> = ({id, isEnabled, layout, levelCount}) => {
    const theme = useTheme()
    const themeVars = theme.vars ?? theme
    const [translateX, translateY, zoom] = useStore((state) => state.transform)

    if (!isEnabled || layout !== "radial" || levelCount <= 1) return null

    // Agents at depth d sit on a circle of radius BASE_RADIUS + d * LEVEL_SPACING (see layoutRadial)
    const radii = Array.from({length: levelCount - 1}, (_, index) => BASE_RADIUS + (index + 1) * LEVEL_SPACING)

    return (
        <svg
            id={`${id}-radial-guides`}
            style={{
                position: "absolute",
                left: 0,
                top: 0,
                width: "100%",
                height: "100%",
            }}
        >
            <g
                id={`${id}-radial-guides-group`}
                transform={`translate(${translateX}, ${translateY}) scale(${zoom})`}
            >
                {radii.map((radius) => (
                    <circle
                        id={`radial-guide-${radius}`}
                        key={radius}
                        cx={CENTER_X}
                        cy={CENTER_Y}
                        r={radius}
                        stroke={themeVars.palette.primary.main}
                        strokeDasharray="6 6"
                        strokeLinecap="round"
                        strokeWidth={1.25}
                        fill="none"
                        opacity={0.6}
                        // Keep the same on-screen width and dash length at any zoom: fit-view often zooms well out,
                        // which would otherwise thin the rings to near invisible
                        vectorEffect="non-scaling-stroke"
                    />
                ))}
            </g>
        </svg>
    )
}
