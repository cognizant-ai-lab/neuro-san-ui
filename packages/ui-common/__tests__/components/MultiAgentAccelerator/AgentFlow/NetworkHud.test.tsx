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

import {createTheme, ThemeProvider} from "@mui/material/styles"
import {render, screen} from "@testing-library/react"
import {userEvent} from "@testing-library/user-event"
import {ComponentProps} from "react"

import {makeTempNetwork} from "../../../../../../__tests__/common/NetworksListMock"
import {withStrictMocks} from "../../../../../../__tests__/common/strictMocks"
import {NetworkHud, NetworkHudProps} from "../../../../components/MultiAgentAccelerator/AgentFlow/NetworkHud"
import {PublishButton} from "../../../../components/MultiAgentAccelerator/Publish/PublishButton"

const NETWORK_ID = "temporary/math-guy"
const NETWORK_NAME = "math_guy"
const NETWORK_HOCON = "{ tools: [] }"
const PUBLISHABLE_NETWORK = {...makeTempNetwork(NETWORK_ID, [], NETWORK_NAME), networkHocon: NETWORK_HOCON}

const reducedMotion = vi.hoisted(() => ({value: false}))

vi.mock("motion/react", async (importOriginal) => ({
    ...(await importOriginal<typeof import("motion/react")>()),
    useReducedMotion: () => reducedMotion.value,
}))

// PublishButton talks to the publish server; a stand-in shows which network the HUD hands it
vi.mock("../../../../components/MultiAgentAccelerator/Publish/PublishButton", () => ({
    PublishButton: ({networkId, networkName, hocon}: ComponentProps<typeof PublishButton>) => (
        <button
            type="button"
            aria-label={`Publish ${networkName} (${networkId}): ${hocon}`}
        >
            Publish
        </button>
    ),
}))

const renderHud = (overrides: Partial<NetworkHudProps> = {}, mode: "light" | "dark" = "light") =>
    render(
        <ThemeProvider theme={createTheme({palette: {mode}})}>
            <NetworkHud
                agentCount={1}
                centerOffset={0}
                id="hud"
                isEditingNetwork={false}
                isPublishingAvailable={false}
                networkDisplayName="Math Guy"
                onEditNetwork={vi.fn()}
                status="idle"
                top={90}
                {...overrides}
            />
        </ThemeProvider>
    )

describe("NetworkHud", () => {
    withStrictMocks()

    it.each([
        ["idle", "Idle", false],
        ["thinking", "Thinking", true],
        ["streaming", "Streaming", true],
    ] as const)("shows the %s status", (hudStatus, label, showsDots) => {
        renderHud({centerOffset: -50, status: hudStatus})

        expect(screen.getByRole("status", {name: `Math Guy: ${label}, 1 agents`})).toBeInTheDocument()
        expect(screen.getByText(label)).toBeInTheDocument()
        expect(screen.getByText("1 agent")).toBeInTheDocument()
        expect(document.getElementById("hud-hud-dots") !== null).toBe(showsDots)
        expect(document.getElementById("hud-network-title")).toHaveTextContent("Math Guy")

        const bar = document.getElementById("hud-network-title-bar")
        expect(bar).toHaveStyle({top: "90px", left: "calc(50% + -50px)"})
    })

    it("shows static thinking dots under prefers-reduced-motion", () => {
        reducedMotion.value = true
        try {
            renderHud({agentCount: 2, status: "thinking"})

            expect(document.getElementById("hud-hud-dots")).toBeInTheDocument()
        } finally {
            reducedMotion.value = false
        }
    })

    it("offers to edit an idle temporary network", async () => {
        const onEditNetwork = vi.fn()
        renderHud({onEditNetwork, tempNetwork: PUBLISHABLE_NETWORK})

        await userEvent.setup().click(screen.getByRole("button", {name: "Edit"}))

        expect(onEditNetwork).toHaveBeenCalledTimes(1)
    })

    it.each([
        ["a network that isn't temporary", {tempNetwork: undefined}],
        ["a network already being edited", {isEditingNetwork: true}],
        ["a thinking network", {status: "thinking"}],
        ["a streaming network", {status: "streaming"}],
    ] as const)("does not offer to edit %s", (_, overrides) => {
        renderHud({tempNetwork: PUBLISHABLE_NETWORK, ...overrides})

        expect(screen.queryByRole("button", {name: "Edit"})).not.toBeInTheDocument()
    })

    it.each(["light", "dark"] as const)("visibly indicates an active network editing session in %s mode", (mode) => {
        renderHud({isEditingNetwork: true, tempNetwork: PUBLISHABLE_NETWORK}, mode)

        expect(screen.getByText("Editing")).toBeVisible()
        expect(screen.queryByRole("button", {name: "Edit"})).not.toBeInTheDocument()
    })

    it("does not indicate editing when no temporary network is displayed", () => {
        renderHud({isEditingNetwork: true})

        expect(screen.queryByText("Editing")).not.toBeInTheDocument()
    })

    it.each([
        ["while idle", {}],
        ["while the network editor is open", {isEditingNetwork: true}],
        ["while the network is busy", {status: "streaming"}],
    ] as const)("offers to publish a temporary network with HOCON %s", (_, overrides) => {
        renderHud({
            isPublishingAvailable: true,
            tempNetwork: PUBLISHABLE_NETWORK,
            ...overrides,
        })

        screen.getByRole("button", {name: `Publish ${NETWORK_NAME} (${NETWORK_ID}): ${NETWORK_HOCON}`})
    })

    it.each([
        ["publishing is unavailable", {isPublishingAvailable: false}],
        ["there is no temporary network", {tempNetwork: undefined}],
        ["the network has no HOCON", {tempNetwork: {...PUBLISHABLE_NETWORK, networkHocon: null}}],
        ["the network has no name", {tempNetwork: {...PUBLISHABLE_NETWORK, agentNetworkName: ""}}],
    ])("does not offer to publish when %s", (_, overrides: Partial<NetworkHudProps>) => {
        renderHud({
            isPublishingAvailable: true,
            tempNetwork: PUBLISHABLE_NETWORK,
            ...overrides,
        })

        expect(screen.queryByRole("button", {name: /^Publish/u})).not.toBeInTheDocument()
    })
})
