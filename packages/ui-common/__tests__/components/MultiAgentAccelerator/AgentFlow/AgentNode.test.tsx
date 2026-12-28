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

import {createTheme, hexToRgb} from "@mui/material/styles"
import {render, RenderOptions, screen} from "@testing-library/react"
import {userEvent} from "@testing-library/user-event"
import {NodeProps, Node as RFNode} from "@xyflow/react"
import {CSSProperties} from "react"

import {INVALID_MUI_ICON_NAME} from "../../../../../../__tests__/common/MuiIconsMock"
import {withStrictMocks} from "../../../../../../__tests__/common/strictMocks"
import {AgentNode, AgentNodeProps} from "../../../../components/MultiAgentAccelerator/AgentFlow/AgentNode"
import {useSettingsStore} from "../../../../state/Settings"

// Mock the Handle component since we don't want to invite @xyflow/react to this party
vi.mock("@xyflow/react", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@xyflow/react")>()

    return {
        ...actual,
        Handle: (props: {type: unknown; id: unknown; style: CSSProperties}) => (
            <div
                data-testid={`handle-${props.type}-${props.id}`}
                style={props.style}
            />
        ),
    }
})

const AGENT_NAME = "Test Agent"
const AGENT_ID = "testNode"
const NODE_COLOR = "#336699"

const renderAgentNode = (data: Partial<AgentNodeProps>, wrapper?: RenderOptions["wrapper"]) => {
    const nodeProps: NodeProps<RFNode<AgentNodeProps>> = {
        id: AGENT_ID,
        type: "test",
        selected: false,
        selectable: false,
        deletable: false,
        draggable: false,
        zIndex: 0,
        isConnectable: false,
        positionAbsoluteX: 0,
        positionAbsoluteY: 0,
        dragging: false,
        data: {
            agentName: AGENT_NAME,
            backgroundColor: NODE_COLOR,
            depth: 1,
            displayAs: "llm_agent",
            isActive: false,
            showHandles: true,
            ...data,
        },
    }

    render(<AgentNode {...nodeProps} />, {wrapper})
}

describe("AgentNode", () => {
    withStrictMocks()

    beforeEach(() => {
        // Reset settings store before each test
        useSettingsStore.getState().resetSettings()
    })

    it("fills the node with its color", async () => {
        renderAgentNode({})

        // Should "display as" an "LLM agent"
        await screen.findByTestId("AutoAwesomeIcon")

        const style = window.getComputedStyle(screen.getByTestId(AGENT_ID))
        expect(style.backgroundColor).toBe(hexToRgb(NODE_COLOR))

        // Inactive node should not have animation
        expect(style.animation).toBe("none")
    })

    it.each([
        ["shows", 42],
        ["leaves out", undefined],
    ])("%s the agent's call count in its hover card", async (_, callCount) => {
        const user = userEvent.setup()
        renderAgentNode({callCount})

        await user.hover(screen.getByTestId(AGENT_ID))

        const hoverCard = await screen.findByRole("tooltip")
        if (callCount === undefined) {
            expect(hoverCard).not.toHaveTextContent(/calls/iu)
        } else {
            expect(hoverCard).toHaveTextContent(/calls\s*42/iu)
        }
    })

    it("explains how to focus an editable node before pressing Enter", async () => {
        const user = userEvent.setup()
        renderAgentNode({isEditable: true})

        await user.hover(screen.getByTestId(AGENT_ID))

        expect(await screen.findByRole("tooltip")).toHaveTextContent(/\btab\b.*\benter\b/iu)
    })

    it("Should render the Frontman with the person icon and label", () => {
        renderAgentNode({depth: 0})

        expect(screen.getByTestId("PersonIcon")).toBeInTheDocument()
    })

    it("Should render animation if active agent", async () => {
        renderAgentNode({
            depth: 3,
            isActive: true,
        })

        // locate agent node div
        const agentNodeDiv = screen.getByTestId(AGENT_ID)

        // Active node should have animation
        const style = window.getComputedStyle(agentNodeDiv)
        expect(style.animation).toMatch(/^2s infinite animation-\w+$/u)
    })

    it.each([
        {autoAgentIconColor: true, backgroundColor: "#f5f5f5"},
        {autoAgentIconColor: true, backgroundColor: "#101010"},
        {autoAgentIconColor: false, backgroundColor: "#f5f5f5"},
        {autoAgentIconColor: false, backgroundColor: "#101010"},
    ])(
        "colors the icon with autoAgentIconColor=$autoAgentIconColor on $backgroundColor",
        async ({autoAgentIconColor, backgroundColor}) => {
            const agentIconColor = "#112233"
            useSettingsStore.getState().updateSettings({
                appearance: {
                    agentIconColor,
                    autoAgentIconColor,
                },
            })

            renderAgentNode({backgroundColor})

            // Locate the icon (should be AutoAwesomeIcon for llm_agent)
            const icon = await screen.findByTestId("AutoAwesomeIcon")
            const iconStyle = window.getComputedStyle(icon)

            // Make sure the icon color matches expected: auto color is the contrast text for the node's color
            const contrastText = createTheme().palette.getContrastText(backgroundColor)
            const expectedIconColor = autoAgentIconColor
                ? contrastText.startsWith("#")
                    ? hexToRgb(contrastText)
                    : contrastText
                : hexToRgb(agentIconColor)
            expect(iconStyle.color).toBe(expectedIconColor)
        }
    )

    it.each([
        ["shows the handles", true, "visible"],
        ["hides the handles", false, "hidden"],
    ])("%s when asked to", async (_description, showHandles, expectedVisibility) => {
        renderAgentNode({
            depth: 3,
            showHandles,
        })

        const positions = ["left", "right", "top", "bottom"]
        for (const pos of positions) {
            const handle = await screen.findByTestId(`handle-source-${AGENT_ID}-${pos}-handle`)
            expect(handle).toBeInTheDocument()
            expect(handle).toHaveStyle({visibility: expectedVisibility})
        }
    })

    it.each([
        ["llm_agent", "AutoAwesomeIcon"],
        ["external_agent", "TravelExploreIcon"],
        ["langchain_tool", "HandymanIcon"],
        ["coded_tool", "HandymanIcon"],
        ["unknown_display_as_value", "AutoAwesomeIcon"],
    ])("renders correct icon for displayAs=%s", async (displayAs, expectedTestId) => {
        renderAgentNode({displayAs})
        await screen.findByTestId(expectedTestId)
    })

    it("renders a custom MUI icon when agentIconSuggestion is a valid icon name", async () => {
        // "Star" is a real-named export in @mui/icons-material; MUI renders it with testid "StarIcon"
        renderAgentNode({agentIconSuggestion: "Star"})
        await screen.findByTestId("StarIcon")
    })

    it("warns and falls back to default icon when agentIconSuggestion is invalid", async () => {
        renderAgentNode({agentIconSuggestion: INVALID_MUI_ICON_NAME})

        // check for fallback icon
        await screen.findByTestId("AutoAwesomeIcon")
    })

    it.each([
        ["editable agent", true, "pointer"],
        ["non-editable agent", false, "grab"],
        ["no isEditable prop (default)", undefined, "grab"],
    ])("cursor is pointer when isEditable=%s", (_label, isEditable, expectedCursor) => {
        renderAgentNode({depth: 1, isEditable})

        const agentNodeDiv = screen.getByTestId(AGENT_ID)
        const style = window.getComputedStyle(agentNodeDiv)
        expect(style.cursor).toBe(expectedCursor)
    })
})
