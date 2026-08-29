import { after, before, test } from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { Config } from "@opencode-ai/plugin"

import { CommandCodePlugin } from "../src/index.ts"

let server: Server
let modelsUrl: string
let cacheDir: string
let cacheA: string
let cacheB: string

before(async () => {
  cacheDir = await mkdtemp(join(tmpdir(), "ccsmoke-"))
  cacheA = join(cacheDir, "cache-a.json")
  cacheB = join(cacheDir, "cache-b.json")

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

  process.env.COMMANDCODE_MODELS_TIMEOUT_MS = "1000"
})

after(async () => {
  server.close()
  await rm(cacheDir, { recursive: true, force: true })
  delete process.env.COMMANDCODE_MODELS_URL
  delete process.env.COMMANDCODE_MODELS_CACHE
  delete process.env.COMMANDCODE_MODELS_TIMEOUT_MS
})

test("plugin registers the commandcode provider in the config", async () => {
  process.env.COMMANDCODE_MODELS_URL = modelsUrl
  process.env.COMMANDCODE_MODELS_CACHE = cacheA

  const plugin = await CommandCodePlugin({
    client: { app: { log: () => Promise.resolve() } },
  } as never)

  const cfg = { $schema: "https://opencode.ai/config.json" } as Config
  await plugin.config?.(cfg)

  const provider = cfg.provider?.["commandcode"]
  assert.ok(provider, "commandcode provider must be registered")
  assert.equal(provider.npm, "@ai-sdk/openai-compatible")
  assert.equal(provider.name, "Command Code")
  assert.equal(provider.options?.baseURL, "https://api.commandcode.ai/provider/v1")
  assert.deepEqual(provider.env, ["COMMAND_CODE_API_KEY", "COMMANDCODE_API_KEY"])

  // The mock API returns gpt-5.6-sol (openai) and claude-sonnet-5 (anthropic).
  const ccModels = provider.models as unknown as Record<
    string,
    { provider?: { npm?: string; api?: string } }
  >
  assert.ok(ccModels["gpt-5.6-sol"])
  assert.equal(ccModels["gpt-5.6-sol"].provider, undefined)
  assert.ok(ccModels["claude-sonnet-5"])
  assert.equal(ccModels["claude-sonnet-5"].provider?.npm, "@ai-sdk/anthropic")
  assert.equal(ccModels["claude-sonnet-5"].provider?.api, "https://api.commandcode.ai/provider/v1")
})

test("plugin falls back to the static cache when the endpoint is unreachable", async () => {
  process.env.COMMANDCODE_MODELS_URL = "http://127.0.0.1:1/unreachable"
  process.env.COMMANDCODE_MODELS_CACHE = cacheB

  const plugin = await CommandCodePlugin({
    client: { app: { log: () => Promise.resolve() } },
  } as never)

  const cfg = { $schema: "https://opencode.ai/config.json" } as Config
  await plugin.config?.(cfg)

  const provider = cfg.provider?.["commandcode"]
  assert.ok(provider, "commandcode provider must be registered even offline")
  const ids = Object.keys(provider.models ?? {})
  assert.ok(ids.length > 10, "offline fallback catalog should contain many models")
  assert.ok(
    ids.some((id) => id.startsWith("claude-")),
    "claude models should be included in the offline fallback catalog",
  )
})