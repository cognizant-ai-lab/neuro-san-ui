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

import Box from "@mui/material/Box"
import {useTheme} from "@mui/material/styles"
import ToggleButton from "@mui/material/ToggleButton"
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup"
import {FC} from "react"

import {ToolbarDivider} from "./ToolbarDivider"
import {GraphColoringOption} from "../../../state/Settings"
import {getSheen} from "../../../Theme/sheen"

export interface LegendProps {
    /** How many agents are in the network. There is nothing to color, so no legend, when there are none. */
    readonly agentCount: number
    readonly coloringOption: GraphColoringOption
    readonly id: string
    /** Number of depth levels in the network, counting the Frontman's level 0 */
    readonly levelCount: number
    /** Called with the coloring the user picks */
    readonly onColoringOptionChange: (coloringOption: GraphColoringOption) => void
    /** Colors for successive depth levels or heat steps */
    readonly palette: readonly string[]
}

// Specular highlight for the color dots (same glossy look as the agent nodes)
const DOT_SPECULAR = "radial-gradient(circle at 32% 26%, rgba(255, 255, 255, 0.5), rgba(255, 255, 255, 0) 55%)"

const TOGGLE_BUTTON_SX = {fontSize: "0.55rem", height: "1.2rem"}

/**
 * Coloring legend for the canvas toolbar: a numbered dot per palette color in use (one per depth level, or the whole
 * palette for the heatmap) and a Depth / Heatmap toggle. Includes its own leading divider.
 */
export const Legend: FC<LegendProps> = ({
    agentCount,
    coloringOption,
    id,
    levelCount,
    onColoringOptionChange,
    palette,
}) => {
    const theme = useTheme()
    const themeVars = theme.vars ?? theme
    const sheen = getSheen(theme)

    if (agentCount === 0) return null

    const colorCount = coloringOption === "heatmap" ? palette.length : Math.min(levelCount, palette.length)

    return (
        <>
            <ToolbarDivider />
            <Box
                id={`${id}-legend`}
                sx={{
                    alignItems: "center",
                    display: "flex",
                    paddingLeft: theme.spacing(0.25),
                    paddingRight: theme.spacing(0.5),
                }}
            >
                {Array.from({length: colorCount}, (_, level) => (
                    <Box
                        id={`${id}-legend-depth-${level}`}
                        key={level}
                        sx={{
                            alignItems: "center",
                            backgroundColor: palette[level],
                            backgroundImage: DOT_SPECULAR,
                            borderRadius: "50%",
                            boxShadow: "inset 0 -1px 2px rgba(0, 0, 0, 0.25)",
                            color: theme.palette.getContrastText(palette[level]),
                            display: "flex",
                            fontSize: "0.5rem",
                            justifyContent: "center",
                            height: "15px",
                            marginLeft: theme.spacing(0.75),
                            width: "15px",
                        }}
                    >
                        {level}
                    </Box>
                ))}
                <ToggleButtonGroup
                    id={`${id}-coloring-toggle`}
                    value={coloringOption}
                    exclusive={true}
                    onChange={(_, newValue: GraphColoringOption | null) => {
                        if (newValue !== null) {
                            onColoringOptionChange(newValue)
                        }
                    }}
                    size="small"
                    sx={{
                        marginLeft: theme.spacing(1.25),
                        "& .MuiToggleButton-root": {
                            borderColor: sheen.glassBorder,
                            color: themeVars.palette.text.secondary,
                            minHeight: 24,
                            px: 1.1,
                            "&:hover": {
                                backgroundColor: themeVars.palette.action.hover,
                            },
                            "&.Mui-selected, &.Mui-selected:hover": {
                                backgroundColor: sheen.tint,
                                borderColor: themeVars.palette.primary.main,
                                color: themeVars.palette.text.primary,
                            },
                        },
                    }}
                >
                    <ToggleButton
                        id={`${id}-depth-toggle`}
                        value="depth"
                        sx={TOGGLE_BUTTON_SX}
                    >
                        Depth
                    </ToggleButton>
                    <ToggleButton
                        id={`${id}-heatmap-toggle`}
                        value="heatmap"
                        sx={TOGGLE_BUTTON_SX}
                    >
                        Heatmap
                    </ToggleButton>
                </ToggleButtonGroup>
            </Box>
        </>
    )
}
