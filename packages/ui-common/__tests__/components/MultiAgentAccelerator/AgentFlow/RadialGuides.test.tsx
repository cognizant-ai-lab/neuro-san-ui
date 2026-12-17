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

import {render} from "@testing-library/react"
import {ReactFlowProvider, Transform, useStoreApi} from "@xyflow/react"
import {FC, useEffect} from "react"

import {withStrictMocks} from "../../../../../../__tests__/common/strictMocks"
import {RadialGuides, RadialGuidesProps} from "../../../../components/MultiAgentAccelerator/AgentFlow/RadialGuides"
import {BASE_RADIUS, LEVEL_SPACING} from "../../../../components/MultiAgentAccelerator/const"

// Moves the React Flow viewport, as panning and zooming would
const SetViewport: FC<{readonly transform: Transform}> = ({transform}) => {
    const storeApi = useStoreApi()
    useEffect(() => storeApi.setState({transform}), [storeApi, transform])
    return null
}

const renderGuides = (overrides: Partial<RadialGuidesProps> = {}, transform: Transform = [0, 0, 1]) =>
    render(
        <ReactFlowProvider>
            <SetViewport transform={transform} />
            <RadialGuides
                id="flow"
                isEnabled={true}
                layout="radial"
                levelCount={3}
                {...overrides}
            />
        </ReactFlowProvider>
    )

const getRingRadii = (container: HTMLElement) =>
    Array.from(container.querySelectorAll("circle"), (circle) => Number(circle.getAttribute("r")))

describe("RadialGuides", () => {
    withStrictMocks()

    it("draws a ring through each depth level that has agents, and none beyond the deepest", () => {
        // Levels 0 (Frontman), 1 and 2
        const {container} = renderGuides({levelCount: 3})

        expect(getRingRadii(container)).toEqual([1, 2].map((depth) => BASE_RADIUS + depth * LEVEL_SPACING))
    })

    it.each([
        ["when turned off", {isEnabled: false}],
        ["in the linear layout", {layout: "linear"}],
        ["for a Frontman-only network", {levelCount: 1}],
    ] as const)("draws nothing %s", (_, overrides) => {
        const {container} = renderGuides(overrides)

        expect(container).toBeEmptyDOMElement()
    })

    it("follows the viewport as it pans and zooms", () => {
        const {container} = renderGuides({}, [40, -25, 1.5])

        expect(container.querySelector("g")).toHaveAttribute("transform", "translate(40, -25) scale(1.5)")
    })
})
