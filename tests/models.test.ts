import { test } from "node:test"
import assert from "node:assert/strict"

import {
  commandCodeModelsFromApiResponse,
  isOpenAiCompatibleModel,
  modelCost,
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

test("marks claude models as not OpenAI-compatible", () => {
  assert.equal(isOpenAiCompatibleModel("claude-sonnet-5"), false)
  assert.equal(isOpenAiCompatibleModel("claude-opus-4-7"), false)
  assert.equal(isOpenAiCompatibleModel("gpt-5.6-sol"), true)
  assert.equal(isOpenAiCompatibleModel("deepseek/deepseek-v4-flash"), true)
})

test("maps models to opencode provider config, excluding claude", () => {
  const map = toProviderModelMap([
    { id: "gpt-5.6-sol", name: "GPT-5.6 Sol", contextLength: 1_050_000 },
    { id: "claude-sonnet-5", name: "Claude Sonnet 5", contextLength: 1_000_000 },
  ])

  assert.deepEqual(Object.keys(map), ["gpt-5.6-sol"])
  assert.deepEqual(map["gpt-5.6-sol"], {
    name: "GPT-5.6 Sol",
    limit: { context: 1_050_000, output: 65_536 },
    cost: { input: 5, output: 30, cache_read: 0.5, cache_write: 6.25 },
  })
})

test("caps the default output limit at the context window", () => {
  const map = toProviderModelMap([
    { id: "tiny-model", name: "Tiny", contextLength: 2_048 },
  ])

  assert.equal(map["tiny-model"].limit.context, 2_048)
  assert.equal(map["tiny-model"].limit.output, 2_048)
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
