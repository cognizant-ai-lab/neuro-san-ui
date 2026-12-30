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

import {styled} from "@mui/material/styles"
import {motion, useReducedMotion} from "motion/react"
import {FC, Ref} from "react"

import {getSheen, glassSurface, glowShadow, gradientBorder, SHEEN_EASE, SHEEN_RADIUS} from "../../../Theme/sheen"
import {
    BUBBLE_DISTANCE_FROM_RIGHT_EDGE,
    BUBBLE_HEIGHT,
    BUBBLE_HEIGHT_PLUS_SPACING,
    BUBBLE_STACK_OFFSET_TOP,
    BUBBLE_WIDTH,
} from "./useThoughtBubbles"

//#region: Types

interface ThoughtBubbleProps {
    readonly animationDelay: number
    readonly id: string
    readonly index: number
    readonly isHovered: boolean
    readonly isTruncated: boolean
    readonly onMouseEnter: () => void
    readonly onMouseLeave: () => void
    readonly rightInset: number
    readonly text: string
    readonly textRef: Ref<HTMLDivElement>
    readonly topInset: number
}

interface BubbleContainerProps {
    readonly bubbleIndex: number
    readonly isHovered: boolean
    readonly isTruncated: boolean
    readonly rightInset: number
    readonly topInset: number
}

//#endregion: Types

//#region: Constants

const BUBBLE_SPRING = {type: "spring", stiffness: 380, damping: 26, mass: 0.8} as const

// Styling props that must not be forwarded to the DOM
const BUBBLE_CONTAINER_STYLE_PROPS: PropertyKey[] = [
    "bubbleIndex",
    "isHovered",
    "isTruncated",
    "rightInset",
    "topInset",
]
const TRUNCATED_TEXT_STYLE_PROPS: PropertyKey[] = ["isHovered", "isTruncated"]

//#endregion: Constants

//#region: Styled Components

const BubbleContainer = styled("div", {
    shouldForwardProp: (prop) => !BUBBLE_CONTAINER_STYLE_PROPS.includes(prop),
})<BubbleContainerProps>(({theme, bubbleIndex, isHovered, isTruncated, rightInset, topInset}) => ({
    // Colors / theme: frosted glass with an iridescent hairline that brightens on hover
    ...glassSurface(theme, SHEEN_RADIUS),
    ...gradientBorder(theme, SHEEN_RADIUS, 1, isHovered ? 0.9 : 0.45),
    borderColor: "transparent",
    color: (theme.vars ?? theme).palette.text.primary,
    fontFamily: theme.typography.fontFamily,
    fontSize: theme.typography.caption.fontSize,
    fontWeight: theme.typography.fontWeightRegular,
    padding: "10px 14px",

    // Positioning: stacked vertically along the right side
    position: "absolute",
    right: rightInset + BUBBLE_DISTANCE_FROM_RIGHT_EDGE,
    top: topInset + BUBBLE_STACK_OFFSET_TOP + bubbleIndex * BUBBLE_HEIGHT_PLUS_SPACING,

    // Dimensions
    // Only expand height when hovered AND text is truncated
    height: isHovered && isTruncated ? BUBBLE_HEIGHT : "auto",
    maxHeight: BUBBLE_HEIGHT, // Max 3 lines always
    minHeight: "auto", // Let height adjust to content
    minWidth: "100px",
    width: BUBBLE_WIDTH,

    // Other styles
    boxShadow: isHovered
        ? `inset 0 1px 0 ${getSheen(theme).highlight}, ${glowShadow(theme, 24)}`
        : `inset 0 1px 0 ${getSheen(theme).highlight}, 0 10px 30px -12px rgba(0, 0, 0, 0.45)`,
    zIndex: isHovered ? 10002 : 10000,
    lineHeight: 1.4,
    transition: `box-shadow 0.25s ${SHEEN_EASE},
        z-index 0.15s cubic-bezier(0.4, 0, 0.2, 1),
        right 0.55s ${SHEEN_EASE},
        top 0.55s ${SHEEN_EASE}`,
    cursor: isTruncated ? "pointer" : "default",
    userSelect: isHovered && isTruncated ? "text" : "none",
    pointerEvents: "auto",
    wordBreak: "break-word",
    // Keep the gradient border outside the scrollable text.
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    whiteSpace: "normal",
}))

// Spring-animated version of the bubble: pops in (rise + scale)
const MotionBubbleContainer = motion.create(BubbleContainer)

const TruncatedText = styled("div", {
    shouldForwardProp: (prop) => !TRUNCATED_TEXT_STYLE_PROPS.includes(prop),
})<{isHovered: boolean; isTruncated: boolean}>(({isHovered, isTruncated}) => ({
    display: isHovered && isTruncated ? "block" : "-webkit-box",
    WebkitLineClamp: isHovered && isTruncated ? "unset" : 3,
    // -webkit-line-clamp needs -webkit-box-orient, which csstype marks deprecated
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    WebkitBoxOrient: isHovered && isTruncated ? "unset" : ("vertical" as const),
    // Clip the collapsed preview so it starts at the beginning of the text.
    overflow: isHovered && isTruncated ? "auto" : "clip",
    textOverflow: "ellipsis",
}))

//#endregion: Styled Components

/**
 * A single thought bubble in the stack. Clamped to three lines; expands on hover when the text is truncated.
 */
export const ThoughtBubble: FC<ThoughtBubbleProps> = ({
    animationDelay,
    id,
    index,
    isHovered,
    isTruncated,
    onMouseEnter,
    onMouseLeave,
    rightInset,
    text,
    textRef,
    topInset,
}) => {
    const reduceMotion = useReducedMotion()

    return (
        <MotionBubbleContainer
            animate={{opacity: 1, y: 0, scale: 1}}
            bubbleIndex={index}
            data-bubble-id={id}
            initial={reduceMotion ? false : {opacity: 0, y: 22, scale: 0.86}}
            isHovered={isHovered}
            isTruncated={isTruncated}
            onMouseEnter={onMouseEnter}
            onMouseLeave={onMouseLeave}
            rightInset={rightInset}
            topInset={topInset}
            transition={reduceMotion ? {duration: 0} : {...BUBBLE_SPRING, delay: animationDelay / 1000}}
        >
            <TruncatedText
                isHovered={isHovered}
                isTruncated={isTruncated}
                ref={textRef}
            >
                {text}
            </TruncatedText>
        </MotionBubbleContainer>
    )
}
