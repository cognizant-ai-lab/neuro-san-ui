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

import {render, screen} from "@testing-library/react"
import {userEvent} from "@testing-library/user-event"
import {ReactFlowProvider} from "@xyflow/react"

import {withStrictMocks} from "../../../../../../__tests__/common/strictMocks"
import {FlowControls, FlowControlsProps} from "../../../../components/MultiAgentAccelerator/AgentFlow/FlowControls"

const renderControls = (overrides: Partial<FlowControlsProps> = {}) =>
    render(
        <ReactFlowProvider>
            <FlowControls
                bottom={26}
                centerOffset={-100}
                layout="radial"
                onFitView={vi.fn()}
                onLayoutChange={vi.fn()}
                onShowRadialGuidesChange={vi.fn()}
                onShowThoughtBubblesChange={vi.fn()}
                showRadialGuides={true}
                showThoughtBubbles={true}
                {...overrides}
            />
        </ReactFlowProvider>
    )

describe("FlowControls", () => {
    withStrictMocks()

    it("floats centered over the visible part of the canvas, with any extra items inside", () => {
        renderControls({children: <button type="button">Extra</button>})

        const controlPanel = screen.getByLabelText("Control Panel")
        expect(controlPanel).toHaveStyle({left: "calc(50% + -100px)", bottom: "26px"})
        expect(controlPanel).toContainElement(screen.getByRole("button", {name: "Extra"}))
        expect(controlPanel).toContainElement(screen.getByRole("button", {name: "Fit View"}))
    })

    it("re-frames the graph when Fit View is clicked", async () => {
        const onFitView = vi.fn()
        renderControls({onFitView})

        await userEvent.setup().click(screen.getByRole("button", {name: "Fit View"}))

        expect(onFitView).toHaveBeenCalledTimes(1)
    })

    it.each([
        ["radial", "Radial layout", "Linear layout"],
        ["linear", "Linear layout", "Radial layout"],
    ] as const)("marks the %s layout as selected", (layout, selected, unselected) => {
        renderControls({layout})

        expect(screen.getByRole("button", {name: selected})).toHaveAttribute("aria-pressed", "true")
        expect(screen.getByRole("button", {name: unselected})).toHaveAttribute("aria-pressed", "false")
    })

    it.each([
        ["Radial layout", "linear", "radial"],
        ["Linear layout", "radial", "linear"],
    ] as const)("switches layout when %s is clicked", async (buttonName, layout, expected) => {
        const onLayoutChange = vi.fn()
        renderControls({layout, onLayoutChange})

        await userEvent.setup().click(screen.getByRole("button", {name: buttonName}))

        expect(onLayoutChange).toHaveBeenCalledWith(expected)
    })

    it.each([
        ["Radial guides", "onShowRadialGuidesChange", "showRadialGuides", true],
        ["Radial guides", "onShowRadialGuidesChange", "showRadialGuides", false],
        ["Thought bubbles", "onShowThoughtBubblesChange", "showThoughtBubbles", true],
        ["Thought bubbles", "onShowThoughtBubblesChange", "showThoughtBubbles", false],
    ] as const)("toggles %s when it is on: %s", async (buttonName, handlerName, settingName, isOn) => {
        const handler = vi.fn()
        renderControls({[handlerName]: handler, [settingName]: isOn})

        const button = screen.getByRole("button", {name: buttonName})
        expect(button).toHaveAttribute("aria-pressed", String(isOn))
        await userEvent.setup().click(button)

        expect(handler).toHaveBeenCalledWith(!isOn)
    })

    it("only offers radial guides in the radial layout", () => {
        renderControls({layout: "linear"})

        expect(screen.getByRole("button", {name: "Radial guides"})).toBeDisabled()
    })
})
