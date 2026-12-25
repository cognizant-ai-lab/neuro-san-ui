# Cognizant Multi-Agent Accelerator (MAUI) User Guide

## Table of Contents

# Multi-Agent Accelerator (MAUI)

Multi-Agent Accelerator (MAUI) is designed to help you visualize and interact with multi-agent networks while engaging in intelligent decision-making conversations.

## How to Use the Interface

1. Select an Agent Network from the Sidebar to view its structure.
1. Analyze the Multi-Agent Network Graph to understand agent interactions.
1. Enter a query in the Chat Window to receive AI-driven insights.

## Components

The interface consists of three main sections:

### 1. Agent Networks Sidebar

- Displays a list of available agent networks.
- Each agent network represents a group of AI agents working together to analyze and solve problems.
- Enables you to select a network to view its structure and interactions.
- Use the plus icon in the sidebar header to **create** your own agent network with the [Agent Network Designer](#agent-network-designer).
- Use the download icon next to a network you've created to **download** it as a HOCON file that you can run in neuro-san or neuro-san-studio (see [Using a Downloaded Network in neuro-san and neuro-san-studio](#using-a-downloaded-network-in-neuro-san-and-neuro-san-studio)).

### 2. Multi-Agent Network Graph

- Provides a visual representation of the selected agent network.
- Nodes represent individual agents, and edges indicate communication and relationships between them.
- Helps you understand how agents interact to process information and generate decisions.

### 3. Chat Window – Query Interface

- Allows you to input queries and receive responses from the AI system.
- Queries are processed using [neuro-san](https://github.com/cognizant-ai-lab/neuro-san) to fetch relevant insights.
- Responses may be influenced by the selected agent network and its internal decision-making processes.

## Agent Network Designer

Networks created using the **Agent Network Designer** are temporary and expire after a period of time. If you want to keep one, use the download icon next to it in the sidebar to save it as a HOCON file (`<network-name>.hocon`) before it expires. That file can be run outside MAUI - see [Using a Downloaded Network in neuro-san and neuro-san-studio](#using-a-downloaded-network-in-neuro-san-and-neuro-san-studio).

Unlike permanent networks, which are read-only, temporary networks can be edited. Edits can happen both at the node level (an individual agent's description and instructions), by clicking on a node and making updates in that popup, and at the network level (its overall structure), by clicking "Edit" next to the network title (or in the sidebar), and making updates in the Network Editor.

When publishing a temporary network for the first time, use **Publish as** in the confirmation dialog to choose its published name. This does not change the temporary network's name in MAUI. If the name is already taken in your organization, a unique suffix is added. Publishing again uses the saved deployment name, including after editing the temporary network or reloading MAUI.

### Using a Downloaded Network in neuro-san and neuro-san-studio

The download icon saves a network as a HOCON file. HOCON is the format that the neuro-san frameworks use to define agent networks (think JSON, with comments and a few conveniences), so a network you build in MAUI can run directly in either framework.

### neuro-san-studio

For [neuro-san-studio](https://github.com/cognizant-ai-lab/neuro-san-studio), see [Import a project from a file](https://github.com/cognizant-ai-lab/neuro-san-studio#import-a-project-from-a-file--export-to-a-file) for how to import the downloaded file and run it.

### neuro-san (core)

For the core [neuro-san](https://github.com/cognizant-ai-lab/neuro-san) framework, see [Creating a new agent network](https://github.com/cognizant-ai-lab/neuro-san#creating-a-new-agent-network) for how to register the downloaded file and run it.

## API Keys

In **Settings**, under **API Keys**, you can save your own keys for OpenAI, Anthropic, Google, or an LLM router that uses the OpenAI API format (like LiteLLM or OpenRouter). Keys stay in your browser for the session and are sent with your requests to Neuro SAN. See **How are my keys stored and used?** in Settings for details.

An LLM router needs its base URL too. OpenAI and router keys go to Neuro SAN in the same field, so a request can only carry one of them. If both are saved, the OpenAI key is used.
