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

import {render, screen, within} from "@testing-library/react"
import {userEvent} from "@testing-library/user-event"

import {withStrictMocks} from "../../../../../../__tests__/common/strictMocks"
import {Legend, LegendProps} from "../../../../components/MultiAgentAccelerator/AgentFlow/Legend"

const LEGEND_ID = "flow"
const PALETTE = ["#111111", "#333333", "#555555", "#777777"]

const renderLegend = (overrides: Partial<LegendProps> = {}) =>
    render(
        <Legend
            agentCount={3}
            coloringOption="depth"
            id={LEGEND_ID}
            levelCount={2}
            onColoringOptionChange={vi.fn()}
            palette={PALETTE}
            {...overrides}
        />
    )

// The numbered color dots, in order
const getDotLabels = () =>
    within(document.getElementById(`${LEGEND_ID}-legend`))
        .queryAllByText(/^\d+$/u)
        .map((dot) => dot.textContent)

describe("Legend", () => {
    withStrictMocks()

    it("shows nothing when the network has no agents", () => {
        const {container} = renderLegend({agentCount: 0})

        expect(container).toBeEmptyDOMElement()
    })

    it.each([
        ["one dot per depth level", "depth", 2, ["0", "1"]],
        ["no more depth dots than there are colors", "depth", 9, ["0", "1", "2", "3"]],
        ["the whole palette for the heatmap", "heatmap", 2, ["0", "1", "2", "3"]],
    ] as const)("shows %s", (_, coloringOption, levelCount, expectedDots) => {
        renderLegend({coloringOption, levelCount})

        expect(getDotLabels()).toEqual(expectedDots)
    })

    it.each([
        ["Heatmap", "depth", "heatmap"],
        ["Depth", "heatmap", "depth"],
    ] as const)("switches the coloring when %s is picked", async (buttonName, coloringOption, expected) => {
        const onColoringOptionChange = vi.fn()
        renderLegend({coloringOption, onColoringOptionChange})

        await userEvent.setup().click(screen.getByRole("button", {name: buttonName}))

        expect(onColoringOptionChange).toHaveBeenCalledWith(expected)
    })

    it("keeps the coloring when the selected option is picked again", async () => {
        const onColoringOptionChange = vi.fn()
        renderLegend({coloringOption: "depth", onColoringOptionChange})

        await userEvent.setup().click(screen.getByRole("button", {name: "Depth"}))

        expect(onColoringOptionChange).not.toHaveBeenCalled()
    })
})
