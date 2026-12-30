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

import {
    mockNeuroSanBrowserSession,
    networkWithTestOpenAiApiKey,
    saveOpenAiApiKey,
} from "../../../../../../__tests__/common/NeuroSanBrowserSessionMock"
import {withStrictMocks} from "../../../../../../__tests__/common/strictMocks"
import {getAgentIconSuggestions, getNetworkIconSuggestions} from "../../../../controller/agent/IconSuggestions"
import AGENT_ICON_SUGGESTER_NETWORK from "../../../../controller/agent/networks/agent_icon_suggester.json"
import NETWORK_ICON_SUGGESTER_NETWORK from "../../../../controller/agent/networks/network_icon_suggester.json"
import {createNeuroSanBrowserSession} from "../../../../controller/agent/NeuroSanBrowser/Session"
import {AgentInfo, ConnectivityResponse} from "../../../../generated/neuro-san/NeuroSanClient"
import {useIconSuggestionsStore} from "../../../../state/IconSuggestions"
import {useSettingsStore} from "../../../../state/Settings"

vi.mock(import("../../../../controller/agent/NeuroSanBrowser/Session"))

const AGENT_CONNECTIVITY: ConnectivityResponse = {
    connectivity_info: [{origin: "test_agent", tools: ["other_agent"]}, {origin: "other_agent"}],
    metadata: {description: "Test network"},
}

const NETWORKS: AgentInfo[] = [{agent_name: "test_agent", description: "Test network"}, {agent_name: "other_agent"}]

// Each kind of icon suggestion, with the network that suggests it and the input that network is sent
const LOCAL_SUGGESTION_CASES = [
    {
        kind: "agent",
        getIconSuggestions: () => getAgentIconSuggestions(AGENT_CONNECTIVITY),
        network: AGENT_ICON_SUGGESTER_NETWORK,
        networkName: "agent_icon_suggester",
        input: {connectivity_info: AGENT_CONNECTIVITY.connectivity_info, metadata: AGENT_CONNECTIVITY.metadata},
    },
    {
        kind: "network",
        getIconSuggestions: () => getNetworkIconSuggestions(NETWORKS),
        network: NETWORK_ICON_SUGGESTER_NETWORK,
        networkName: "network_icon_suggester",
        input: {networks: NETWORKS},
    },
]

describe("Controller/Agent/IconSuggestions", () => {
    withStrictMocks()

    beforeEach(() => {
        // Clear the icon suggestions cache before each test
        useIconSuggestionsStore.setState({
            networkIconSuggestions: {},
            agentIconSuggestions: {},
        })
        useSettingsStore.getState().resetSettings()
    })

    it.each(LOCAL_SUGGESTION_CASES)(
        "suggests no $kind icons when the user has no OpenAI key and none are cached",
        async ({getIconSuggestions}) => {
            await expect(getIconSuggestions()).resolves.toEqual({})

            expect(createNeuroSanBrowserSession).not.toHaveBeenCalled()
        }
    )

    it.each(LOCAL_SUGGESTION_CASES)(
        "suggests the cached $kind icons when the user has no OpenAI key",
        async ({kind, getIconSuggestions}) => {
            const cached = {test_agent: "Home"}
            useIconSuggestionsStore.setState({[`${kind}IconSuggestions`]: cached})

            await expect(getIconSuggestions()).resolves.toEqual(cached)

            expect(createNeuroSanBrowserSession).not.toHaveBeenCalled()
        }
    )

    it.each(LOCAL_SUGGESTION_CASES)(
        "suggests $kind icons in the browser when the user has an OpenAI key",
        async ({getIconSuggestions, network, networkName, input}) => {
            const suggestions = {test_agent: "Home", other_agent: "Settings"}
            // A chunk without a response, such as a progress message, must not replace the answer
            const streamingChat = mockNeuroSanBrowserSession([{response: {text: JSON.stringify(suggestions)}}, {}])
            saveOpenAiApiKey()

            await expect(getIconSuggestions()).resolves.toEqual(suggestions)

            expect(createNeuroSanBrowserSession).toHaveBeenCalledExactlyOnceWith(
                networkWithTestOpenAiApiKey(network),
                networkName
            )
            expect(streamingChat).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({user_message: expect.objectContaining({text: JSON.stringify(input)})})
            )

            // Second time should be cached
            await expect(getIconSuggestions()).resolves.toEqual(suggestions)
            expect(createNeuroSanBrowserSession).toHaveBeenCalledTimes(1)
        }
    )

    it.each(LOCAL_SUGGESTION_CASES)(
        "fails to suggest $kind icons when the in-browser network gives no answer",
        async ({getIconSuggestions, networkName}) => {
            mockNeuroSanBrowserSession([])
            saveOpenAiApiKey()

            await expect(getIconSuggestions()).rejects.toThrow(`${networkName} returned no answer`)
        }
    )
})
