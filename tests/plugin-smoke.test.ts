import { after, before, test } from "node:test"
import assert from "node:assert/strict"
import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import type { Config } from "@opencode-ai/plugin"

import { CommandCodePlugin } from "../src/index.ts"

let server: Server
let modelsUrl: string

before(async () => {
  server = createServer((_req, res) => {
    res.setHeader("content-type", "application/json")
    res.end(
      JSON.stringify({
        object: "list",
        data: [
          { id: "gpt-5.6-sol", name: "GPT-5.6 Sol", context_length: 1_050_000 },
          { id: "claude-sonnet-5", name: "Claude Sonnet 5", context_length: 1_000_000 },
        ],
      }),
    )
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  modelsUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/models`
})

after(() => {
  server.close()
})

test("plugin registers the commandcode provider in the config", async () => {
  process.env.COMMANDCODE_MODELS_URL = modelsUrl

  const plugin = await CommandCodePlugin({
    client: { app: { log: async () => {} } },
  } as never)

  const cfg = { $schema: "https://opencode.ai/config.json" } as Config
  await plugin.config?.(cfg)

  const provider = cfg.provider?.["commandcode"]
  assert.ok(provider, "commandcode provider must be registered")
  assert.equal(provider.npm, "@ai-sdk/openai-compatible")
  assert.equal(provider.name, "Command Code")
  assert.equal(provider.options?.baseURL, "https://api.commandcode.ai/provider/v1")
  assert.deepEqual(provider.env, ["COMMAND_CODE_API_KEY", "COMMANDCODE_API_KEY"])
  assert.deepEqual(Object.keys(provider.models ?? {}), ["gpt-5.6-sol"])
})

test("plugin falls back to the static catalog when the endpoint is unreachable", async () => {
  process.env.COMMANDCODE_MODELS_URL = "http://127.0.0.1:1/unreachable"

  const plugin = await CommandCodePlugin({
    client: { app: { log: async () => {} } },
  } as never)

  const cfg = { $schema: "https://opencode.ai/config.json" } as Config
  await plugin.config?.(cfg)

  const provider = cfg.provider?.["commandcode"]
  assert.ok(provider, "commandcode provider must be registered even offline")
  const ids = Object.keys(provider.models ?? {})
  assert.ok(ids.length > 10, "fallback catalog should contain many models")
  assert.ok(
    ids.every((id) => !id.startsWith("claude-")),
    "claude models must be excluded from the OpenAI-compatible provider",
  )
})