import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import {
  cacheIsFresh,
  commandCodeModelsFromCache,
  loadCommandCodeModels,
  writeCommandCodeModelsCache,
} from "../src/models.ts"

const SAMPLE = [
  { id: "gpt-5.6-sol", name: "GPT-5.6 Sol", contextLength: 1_050_000 },
  { id: "deepseek/deepseek-v4-flash", name: "DeepSeek V4 Flash", contextLength: 1_000_000 },
]

// The live API returns snake_case context_length, unlike the cached/internal
// representation which uses camelCase contextLength.
const LIVE_API_MODELS = [
  { id: "gpt-5.6-sol", name: "GPT-5.6 Sol", context_length: 1_050_000 },
  { id: "deepseek/deepseek-v4-flash", name: "DeepSeek V4 Flash", context_length: 1_000_000 },
]

const NOW = 1_789_799_141_000

test("commandCodeModelsFromCache parses a valid cache", () => {
  const models = commandCodeModelsFromCache({ version: 1, fetchedAt: NOW, models: SAMPLE })

  assert.deepEqual(models, SAMPLE)
})

test("commandCodeModelsFromCache rejects a wrong version", () => {
  assert.throws(() => commandCodeModelsFromCache({ version: 2, fetchedAt: NOW, models: SAMPLE }))
})

test("commandCodeModelsFromCache rejects missing or empty models", () => {
  assert.throws(() => commandCodeModelsFromCache({ version: 1, fetchedAt: NOW }))
  assert.throws(() => commandCodeModelsFromCache({ version: 1, fetchedAt: NOW, models: [] }))
})

test("cacheIsFresh respects the ttl window", () => {
  assert.equal(cacheIsFresh(NOW - 1, NOW, 1_000), true)
  assert.equal(cacheIsFresh(NOW - 1_001, NOW, 1_000), false)
  assert.equal(cacheIsFresh(NOW + 100, NOW, 1_000), true)
})

test("writeCommandCodeModelsCache writes an atomically-readable cache", async () => {
  const dir = await mkdtemp(join(tmpdir(), "cctest-"))
  try {
    const cachePath = join(dir, "cache.json")
    await writeCommandCodeModelsCache(cachePath, SAMPLE, NOW)

    const models = commandCodeModelsFromCache(
      JSON.parse(await (await import("node:fs/promises")).readFile(cachePath, "utf-8")),
    )
    assert.deepEqual(models, SAMPLE)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test("loadCommandCodeModels uses live and writes the cache on success", async () => {
  const dir = await mkdtemp(join(tmpdir(), "cctest-"))
  try {
    const cachePath = join(dir, "cache.json")
    const now = () => 1_000
    const result = await loadCommandCodeModels({
      url: "https://example.invalid/models",
      cachePath,
      now,
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({ object: "list", data: LIVE_API_MODELS }),
      }) as Response,
    })

    assert.equal(result.source, "live")
    assert.equal(result.fetchedAt, 1_000)
    assert.equal(result.models.length, 2)
    await assert.doesNotReject(() => import("node:fs/promises").then((fs) => fs.access(cachePath)))
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test("loadCommandCodeModels falls back to the cache when the fetch fails", async () => {
  const dir = await mkdtemp(join(tmpdir(), "cctest-"))
  try {
    const cachePath = join(dir, "cache.json")
    await writeCommandCodeModelsCache(cachePath, SAMPLE, NOW)

    const result = await loadCommandCodeModels({
      url: "https://example.invalid/models",
      cachePath,
      fetchImpl: async () => {
        throw new Error("network down")
      },
    })

    assert.equal(result.source, "cache")
    assert.equal(result.models.length, 2)
    assert.match(result.warning ?? "", /cached/i)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test("loadCommandCodeModels reports stale cache with a warning", async () => {
  const dir = await mkdtemp(join(tmpdir(), "cctest-"))
  try {
    const cachePath = join(dir, "cache.json")
    await writeCommandCodeModelsCache(cachePath, SAMPLE, 1_000)

    const result = await loadCommandCodeModels({
      url: "https://example.invalid/models",
      cachePath,
      ttlMs: 1_000,
      now: () => 5_000,
      fetchImpl: async () => {
        throw new Error("network down")
      },
    })

    assert.equal(result.source, "cache")
    assert.match(result.warning ?? "", /stale/i)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test("loadCommandCodeModels uses the static fallback when there is no cache and the fetch fails", async () => {
  const dir = await mkdtemp(join(tmpdir(), "cctest-"))
  try {
    const cachePath = join(dir, "cache.json")
    const result = await loadCommandCodeModels({
      url: "https://example.invalid/models",
      cachePath,
      fallbackModels: SAMPLE,
      fetchImpl: async () => {
        throw new Error("network down")
      },
    })

    assert.equal(result.source, "fallback")
    assert.equal(result.models.length, 2)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
