import { test } from "node:test"
import assert from "node:assert/strict"

import {
  commandCodeModelsFromApiResponse,
  isAnthropicModel,
  modelCost,
  modelSdkNpm,
  toProviderModelMap,
} from "../src/models.ts"

test("parses the Command Code models API response", () => {
  const result = commandCodeModelsFromApiResponse({
    object: "list",
    data: [
      { id: "gpt-5.6-sol", name: "GPT-5.6 Sol", context_length: 1_050_000 },
      { id: "claude-sonnet-5", name: "Claude Sonnet 5", context_length: 1_000_000 },
    ],
  })

  assert.deepEqual(result, [
    { id: "gpt-5.6-sol", name: "GPT-5.6 Sol", contextLength: 1_050_000 },
    { id: "claude-sonnet-5", name: "Claude Sonnet 5", contextLength: 1_000_000 },
  ])
})

test("rejects a malformed models response", () => {
  assert.throws(() => commandCodeModelsFromApiResponse({ data: [] }))
  assert.throws(() => commandCodeModelsFromApiResponse({ object: "list" }))
  assert.throws(() => commandCodeModelsFromApiResponse({ object: "list", data: [{ id: 1 }] }))
  assert.throws(() => commandCodeModelsFromApiResponse({ object: "list", data: [] }))
})

test("marks claude models as anthropic-routed", () => {
  assert.equal(isAnthropicModel("claude-sonnet-5"), true)
  assert.equal(isAnthropicModel("claude-opus-4-7"), true)
  assert.equal(isAnthropicModel("gpt-5.6-sol"), false)
  assert.equal(isAnthropicModel("deepseek/deepseek-v4-flash"), false)
  assert.equal(modelSdkNpm("claude-sonnet-5"), "@ai-sdk/anthropic")
  assert.equal(modelSdkNpm("gpt-5.6-sol"), undefined)
})

test("maps models to opencode provider config, routing claude to the anthropic SDK", () => {
  const map = toProviderModelMap([
    { id: "gpt-5.6-sol", name: "GPT-5.6 Sol", contextLength: 1_050_000 },
    { id: "claude-sonnet-5", name: "Claude Sonnet 5", contextLength: 1_000_000 },
  ])

  assert.deepEqual(Object.keys(map), ["gpt-5.6-sol", "claude-sonnet-5"])
  assert.deepEqual(map["gpt-5.6-sol"], {
    name: "GPT-5.6 Sol",
    limit: { context: 1_050_000, output: 65_536 },
    cost: { input: 5, output: 30, cache_read: 0.5, cache_write: 6.25 },
  })
  assert.equal(map["claude-sonnet-5"].provider?.npm, "@ai-sdk/anthropic")
  assert.equal(map["claude-sonnet-5"].provider?.api, "https://api.commandcode.ai/provider/v1")
  assert.equal(map["claude-sonnet-5"].reasoning, true)
})

test("caps the default output limit at the context window", () => {
  const map = toProviderModelMap([
    { id: "tiny-model", name: "Tiny", contextLength: 2_048 },
  ])

  assert.equal(map["tiny-model"].limit.context, 2_048)
  assert.equal(map["tiny-model"].limit.output, 2_048)
})

test("uses a custom provider base url for anthropic models", () => {
  const map = toProviderModelMap(
    [{ id: "claude-sonnet-5", name: "Claude Sonnet 5", contextLength: 1_000_000 }],
    "https://proxy.example.com/v1",
  )

  assert.equal(map["claude-sonnet-5"].provider?.api, "https://proxy.example.com/v1")
})

test("falls back to zero cost for unknown models", () => {
  const map = toProviderModelMap([
    { id: "unknown/model", name: "Unknown", contextLength: 8_192 },
  ])

  assert.deepEqual(map["unknown/model"].cost, {
    input: 0,
    output: 0,
    cache_read: 0,
    cache_write: 0,
  })
})

test("modelCost returns known rates and zero for unknown ids", () => {
  assert.deepEqual(modelCost("gpt-5.6-sol"), {
    input: 5,
    output: 30,
    cacheRead: 0.5,
    cacheWrite: 6.25,
  })
  assert.deepEqual(modelCost("does-not-exist"), {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
  })
})
