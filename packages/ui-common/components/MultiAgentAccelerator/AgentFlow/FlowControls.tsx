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

import AdjustRoundedIcon from "@mui/icons-material/AdjustRounded"
import ChatBubbleOutlinedIcon from "@mui/icons-material/ChatBubbleOutlined"
import Fullscreen from "@mui/icons-material/Fullscreen"
import HubOutlinedIcon from "@mui/icons-material/HubOutlined"
import ScatterPlotOutlinedIcon from "@mui/icons-material/ScatterPlotOutlined"
import {styled, useTheme} from "@mui/material/styles"
import {SvgIconProps} from "@mui/material/SvgIcon"
import Tooltip from "@mui/material/Tooltip"
import {ControlButton, Controls} from "@xyflow/react"
import {ComponentType, FC, ReactNode} from "react"

import {ToolbarDivider} from "./ToolbarDivider"
import {Layout} from "../../../state/Settings"
import {getSheen, glassSurface, gradientBorder, SHEEN_EASE} from "../../../Theme/sheen"

export interface FlowControlsProps {
    /** Distance (px) from the bottom of the canvas */
    readonly bottom: number
    /** Horizontal offset (px) of the visible canvas center from the canvas center */
    readonly centerOffset: number
    /** Extra toolbar items shown after the view toggles, such as the legend */
    readonly children?: ReactNode
    readonly layout: Layout
    /** Called when the user clicks the toolbar's fit view button */
    readonly onFitView: () => void
    readonly onLayoutChange: (layout: Layout) => void
    readonly onShowRadialGuidesChange: (showRadialGuides: boolean) => void
    readonly onShowThoughtBubblesChange: (showThoughtBubbles: boolean) => void
    readonly showRadialGuides: boolean
    readonly showThoughtBubbles: boolean
}

const PILL_RADIUS = 999

// Floating glass pill. Selectors match React Flow's own (.react-flow__controls...) with one extra class so they win.
const ToolbarPanel = styled(Controls)(({theme}) => {
    const themeVars = theme.vars ?? theme
    const sheen = getSheen(theme)
    return {
        "&.react-flow__controls": {
            ...glassSurface(theme, PILL_RADIUS),
            ...gradientBorder(theme, PILL_RADIUS, 1, 0.35),
            // gradientBorder sets position: relative; React Flow panels must stay absolutely positioned
            position: "absolute",
            alignItems: "center",
            animation: `sheenRise 0.6s ${SHEEN_EASE} both`,
            border: 0,
            color: themeVars.palette.text.primary,
            boxShadow: `inset 0 1px 0 ${sheen.highlight}, 0 18px 50px -18px rgba(0, 0, 0, 0.6)`,
            gap: "2px",
            margin: 0,
            padding: theme.spacing(0.5),
            // Center with `translate` rather than `transform`: the sheenRise entrance animates transform and would
            // otherwise wipe out the centering offset
            transform: "none",
            translate: "-50% 0",
            transition: `left 0.55s ${SHEEN_EASE}, bottom 0.55s ${SHEEN_EASE}`,
        },
        "& .react-flow__controls-button": {
            backgroundColor: "transparent",
            border: "none",
            borderRadius: "50%",
            color: themeVars.palette.text.primary,
            fill: themeVars.palette.text.primary,
            height: 30,
            transition: `background-color 0.2s ${SHEEN_EASE}, box-shadow 0.2s ${SHEEN_EASE}`,
            width: 30,
            "& svg": {maxHeight: 16, maxWidth: 16},
            "&:hover": {backgroundColor: sheen.tint, boxShadow: `0 0 14px -4px ${sheen.glow}`},
            "&:focus-visible": {outline: `2px solid ${themeVars.palette.primary.main}`, outlineOffset: 1},
        },
    }
})

interface ToolbarToggleProps {
    readonly disabled?: boolean
    readonly icon: ComponentType<SvgIconProps>
    /** Prefix for the ids of the tooltip, button and icon */
    readonly idPrefix: string
    readonly isActive: boolean
    readonly label: string
    readonly onClick: () => void
    readonly tooltip: string
}

/**
 * A toolbar button that shows whether its option is on, with a tooltip above it.
 */
const ToolbarToggle: FC<ToolbarToggleProps> = ({disabled, icon: Icon, idPrefix, isActive, label, onClick, tooltip}) => {
    const theme = useTheme()
    return (
        <Tooltip
            id={`${idPrefix}-tooltip`}
            title={tooltip}
            placement="top"
        >
            {/* The span keeps the tooltip working while the button is disabled */}
            <span id={`${idPrefix}-span`}>
                <ControlButton
                    aria-label={label}
                    aria-pressed={isActive}
                    disabled={disabled}
                    id={`${idPrefix}-button`}
                    onClick={onClick}
                    style={{backgroundColor: isActive ? getSheen(theme).tint : undefined}}
                >
                    <Icon id={`${idPrefix}-icon`} />
                </ControlButton>
            </span>
        </Tooltip>
    )
}

/**
 * Floating bottom-center toolbar over the agent canvas: zoom and lock (built into React Flow's Controls), fit view,
 * then the layout, radial guides and thought bubble toggles, then any extra items such as the legend.
 */
export const FlowControls: FC<FlowControlsProps> = ({
    bottom,
    centerOffset,
    children,
    layout,
    onFitView,
    onLayoutChange,
    onShowRadialGuidesChange,
    onShowThoughtBubblesChange,
    showRadialGuides,
    showThoughtBubbles,
}) => {
    const isRadial = layout === "radial"
    return (
        <ToolbarPanel
            aria-label="Control Panel"
            orientation="horizontal"
            position="bottom-center"
            style={{
                bottom: `${bottom}px`,
                left: `calc(50% + ${centerOffset}px)`,
            }}
            showFitView={false}
            showInteractive={true}
        >
            {/* React Flow's own fit view button also runs its default fit, so this one only calls onFitView */}
            <ControlButton
                aria-label="Fit View"
                className="react-flow__controls-fitview"
                onClick={onFitView}
                title="Fit View"
            >
                <Fullscreen />
            </ControlButton>
            <ToolbarDivider />
            <ToolbarToggle
                icon={HubOutlinedIcon}
                idPrefix="radial-layout"
                isActive={isRadial}
                label="Radial layout"
                onClick={() => onLayoutChange("radial")}
                tooltip="Radial layout"
            />
            <ToolbarToggle
                icon={ScatterPlotOutlinedIcon}
                idPrefix="linear-layout"
                isActive={layout === "linear"}
                label="Linear layout"
                onClick={() => onLayoutChange("linear")}
                tooltip="Linear layout"
            />
            <ToolbarToggle
                disabled={!isRadial}
                icon={AdjustRoundedIcon}
                idPrefix="radial-guides"
                isActive={showRadialGuides}
                label="Radial guides"
                onClick={() => onShowRadialGuidesChange(!showRadialGuides)}
                tooltip={`Enable/disable radial guides${isRadial ? "" : " (only available in radial layout)"}`}
            />
            <ToolbarToggle
                icon={ChatBubbleOutlinedIcon}
                idPrefix="thought-bubble"
                isActive={showThoughtBubbles}
                label="Thought bubbles"
                onClick={() => onShowThoughtBubblesChange(!showThoughtBubbles)}
                tooltip={`Toggle thought bubbles ${showThoughtBubbles ? "off" : "on"}`}
            />
            {children}
        </ToolbarPanel>
    )
}
