/**
 * Model discovery and mapping for the Command Code provider.
 *
 * The Command Code Provider API exposes an OpenAI-style catalog:
 *   GET https://api.commandcode.ai/provider/v1/models
 *   -> { object: "list", data: [{ id, name, context_length }] }
 */

import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { dirname } from "node:path"

export const DEFAULT_PROVIDER_API_BASE = "https://api.commandcode.ai/provider/v1"
export const DEFAULT_MODELS_URL = `${DEFAULT_PROVIDER_API_BASE}/models`
export const DEFAULT_MODELS_TIMEOUT_MS = 10_000
export const DEFAULT_MODELS_TTL_MS = 24 * 60 * 60 * 1_000

const MODEL_CACHE_VERSION = 1

const DEFAULT_MAX_OUTPUT_TOKENS = 65_536

export interface CommandCodeApiModel {
  id: string
  name: string
  contextLength: number
}

export interface CommandCodeModelCost {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
}

/** Shape of a model entry inside opencode's provider config. */
export interface ProviderModelConfig {
  name: string
  limit: { context: number; output: number }
  cost: { input: number; output: number; cache_read: number; cache_write: number }
  reasoning?: boolean
  provider?: { npm?: string; api?: string }
}

export const ZERO_MODEL_COST: CommandCodeModelCost = {
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
}

/**
 * Display prices in USD per million tokens. The Command Code Usage page
 * remains authoritative for the amount billed per request.
 */
export const MODEL_COSTS: Readonly<Record<string, CommandCodeModelCost>> = {
  "deepseek/deepseek-v4-pro": { input: 0.66, output: 1.98, cacheRead: 0.022, cacheWrite: 0 },
  "deepseek/deepseek-v4-flash": { input: 0.22, output: 0.66, cacheRead: 0.007, cacheWrite: 0 },
  "deepseek/deepseek-v4-flash-vision-exp": {
    input: 0.22,
    output: 0.66,
    cacheRead: 0.007,
    cacheWrite: 0,
  },
  "Qwen/Qwen3.8-Max": { input: 2, output: 6, cacheRead: 0.25, cacheWrite: 2.5 },
  "Qwen/Qwen3.8-27B": { input: 0.4, output: 3, cacheRead: 0.04, cacheWrite: 0 },
  "Qwen/Qwen3.7-Max": { input: 2.5, output: 7.5, cacheRead: 0.5, cacheWrite: 3.13 },
  "Qwen/Qwen3.7-Plus": { input: 0.4, output: 1.6, cacheRead: 0.08, cacheWrite: 0.5 },
  "Qwen/Qwen3.7-Flash": { input: 0.03, output: 0.13, cacheRead: 0.006, cacheWrite: 0.038 },
  "Qwen/Qwen3.6-Max-Preview": { input: 1.3, output: 7.8, cacheRead: 0.26, cacheWrite: 1.63 },
  "Qwen/Qwen3.6-Plus": { input: 0.5, output: 3, cacheRead: 0.1, cacheWrite: 0 },
  "moonshotai/Kimi-K3": { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 0 },
  "moonshotai/Kimi-K2.7-Code": { input: 0.95, output: 4, cacheRead: 0.19, cacheWrite: 0 },
  "moonshotai/Kimi-K2.7-Code-Highspeed": {
    input: 1.9,
    output: 8,
    cacheRead: 0.38,
    cacheWrite: 0,
  },
  "moonshotai/Kimi-K2.6": { input: 0.95, output: 4, cacheRead: 0.16, cacheWrite: 0 },
  "moonshotai/Kimi-K2.5": { input: 0.6, output: 3, cacheRead: 0.1, cacheWrite: 0 },
  "zai-org/GLM-5.3": { input: 1.4, output: 4.4, cacheRead: 0.26, cacheWrite: 0 },
  "zai-org/GLM-5.2": { input: 1.4, output: 4.4, cacheRead: 0.26, cacheWrite: 0 },
  "zai-org/GLM-5.2-Fast": { input: 3, output: 10.25, cacheRead: 0.5, cacheWrite: 0 },
  "zai-org/GLM-5.1": { input: 1.4, output: 4.4, cacheRead: 0.26, cacheWrite: 0 },
  "zai-org/GLM-5": { input: 1, output: 3.2, cacheRead: 0.2, cacheWrite: 0 },
  "MiniMaxAI/MiniMax-M3": { input: 0.3, output: 1.2, cacheRead: 0.06, cacheWrite: 0 },
  "MiniMaxAI/MiniMax-M2.7": { input: 0.3, output: 1.2, cacheRead: 0.06, cacheWrite: 0 },
  "MiniMaxAI/MiniMax-M2.5": { input: 0.3, output: 1.2, cacheRead: 0.03, cacheWrite: 0 },
  "stepfun/Step-3.7-Flash": { input: 0.2, output: 1.15, cacheRead: 0.04, cacheWrite: 0 },
  "stepfun/Step-3.5-Flash": { input: 0.1, output: 0.3, cacheRead: 0.02, cacheWrite: 0 },
  "xiaomi/mimo-v2.5-pro": { input: 0.435, output: 0.87, cacheRead: 0.0036, cacheWrite: 0 },
  "xiaomi/mimo-v2.5": { input: 0.14, output: 0.28, cacheRead: 0.0028, cacheWrite: 0 },
  "nvidia/nemotron-3-ultra-550b-a55b": {
    input: 0.6,
    output: 2.4,
    cacheRead: 0.12,
    cacheWrite: 0,
  },
  "sakana/fugu-ultra": { input: 5, output: 30, cacheRead: 0.5, cacheWrite: 0 },
  "thinkingmachines/inkling": { input: 1, output: 4.05, cacheRead: 0.17, cacheWrite: 0 },
  "thinkingmachines/inkling-small": { input: 0.5, output: 1.2, cacheRead: 0.1, cacheWrite: 0 },
  "meta/muse-spark-1.1": { input: 1.25, output: 4.25, cacheRead: 0.15, cacheWrite: 0 },
  "meta/muse-spark-1.2": { input: 1.25, output: 4.25, cacheRead: 0.15, cacheWrite: 0 },
  "meta/muse-spark-1.2-contributor": {
    input: 0.1,
    output: 0.2,
    cacheRead: 0.002,
    cacheWrite: 0,
  },
  "gpt-5.6-sol": { input: 5, output: 30, cacheRead: 0.5, cacheWrite: 6.25 },
  "gpt-5.6-terra": { input: 2, output: 12, cacheRead: 0.2, cacheWrite: 2.5 },
  "gpt-5.6-luna": { input: 0.2, output: 1.2, cacheRead: 0.02, cacheWrite: 0.25 },
  "gpt-5.5": { input: 5, output: 30, cacheRead: 0.5, cacheWrite: 0 },
  "gpt-5.4": { input: 2.5, output: 15, cacheRead: 0.25, cacheWrite: 0 },
  "gpt-5.3-codex": { input: 2, output: 8, cacheRead: 0.5, cacheWrite: 0 },
  "gpt-5.4-mini": { input: 0.75, output: 4.5, cacheRead: 0.075, cacheWrite: 0 },
  "google/gemini-3.7-flash": {
    input: 0.75,
    output: 3.75,
    cacheRead: 0.075,
    cacheWrite: 0.04167,
  },
  "google/gemini-3.6-flash": { input: 1.5, output: 7.5, cacheRead: 0.15, cacheWrite: 0 },
  "google/gemini-3.5-flash": { input: 1.5, output: 9, cacheRead: 0.15, cacheWrite: 0 },
  "google/gemini-3.5-flash-lite": { input: 0.3, output: 2.5, cacheRead: 0.03, cacheWrite: 0 },
  "google/gemini-3.1-flash-lite": {
    input: 0.25,
    output: 1.5,
    cacheRead: 0.03,
    cacheWrite: 0,
  },
  "xai/grok-4.5": { input: 2, output: 6, cacheRead: 0.5, cacheWrite: 0 },
  "xai/grok-4.6": { input: 2, output: 6, cacheRead: 0.5, cacheWrite: 0 },
}

export function modelCost(id: string): CommandCodeModelCost {
  return MODEL_COSTS[id] ?? ZERO_MODEL_COST
}

/** Claude models are served through Command Code's Anthropic-compatible endpoint. */
export function isAnthropicModel(id: string): boolean {
  return id.startsWith("claude-")
}

/** AI SDK package needed for a model. Claude models use the native Anthropic SDK. */
export function modelSdkNpm(id: string): string | undefined {
  return isAnthropicModel(id) ? "@ai-sdk/anthropic" : undefined
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function stringField(record: Record<string, unknown>, key: string): string {
  const value = record[key]
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Expected ${key} to be a non-empty string`)
  }
  return value
}

function positiveNumberField(record: Record<string, unknown>, key: string): number {
  const value = record[key]
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new Error(`Expected ${key} to be a positive number`)
  }
  return value
}

export function commandCodeModelsFromApiResponse(value: unknown): CommandCodeApiModel[] {
  if (!isRecord(value)) throw new Error("Expected models response to be an object")
  if (value.object !== "list") throw new Error("Expected models response object to be 'list'")
  if (!Array.isArray(value.data)) throw new Error("Expected models response data to be an array")

  const models = value.data.map((entry): CommandCodeApiModel => {
    if (!isRecord(entry)) throw new Error("Expected model entry to be an object")
    return {
      id: stringField(entry, "id"),
      name: stringField(entry, "name"),
      contextLength: positiveNumberField(entry, "context_length"),
    }
  })

  if (models.length === 0) throw new Error("Command Code returned an empty model catalog")
  return models
}

export function outputLimitForModel(id: string, contextLength: number): number {
  return Math.min(contextLength, DEFAULT_MAX_OUTPUT_TOKENS)
}

export function toProviderModelMap(
  models: readonly CommandCodeApiModel[],
  providerBaseUrl = DEFAULT_PROVIDER_API_BASE,
): Record<string, ProviderModelConfig> {
  const map: Record<string, ProviderModelConfig> = {}

  for (const model of models) {
    const cost = modelCost(model.id)
    const anthropic = isAnthropicModel(model.id)
    map[model.id] = {
      name: model.name,
      limit: {
        context: model.contextLength,
        output: outputLimitForModel(model.id, model.contextLength),
      },
      cost: {
        input: cost.input,
        output: cost.output,
        cache_read: cost.cacheRead,
        cache_write: cost.cacheWrite,
      },
      ...(anthropic
        ? { reasoning: true, provider: { npm: "@ai-sdk/anthropic", api: providerBaseUrl } }
        : {}),
    }
  }

  return map
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function runWithTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<T> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  let onExternalAbort: (() => void) | undefined

  const cleanup = () => {
    if (timer !== undefined) clearTimeout(timer)
    if (externalSignal && onExternalAbort) {
      externalSignal.removeEventListener("abort", onExternalAbort)
    }
  }

  if (externalSignal?.aborted) {
    throw externalSignal.reason ?? new Error("The operation was aborted")
  }

  onExternalAbort = () => controller.abort(externalSignal?.reason)
  if (externalSignal && onExternalAbort) {
    externalSignal.addEventListener("abort", onExternalAbort, { once: true })
  }
  timer = setTimeout(() => controller.abort(new Error(`Model discovery timed out after ${timeoutMs}ms`)), timeoutMs)

  try {
    return await operation(controller.signal)
  } finally {
    cleanup()
  }
}

export interface FetchCommandCodeModelsOptions {
  url?: string
  fetchImpl?: typeof fetch
  signal?: AbortSignal
  timeoutMs?: number
}

export async function fetchCommandCodeModels(
  options: FetchCommandCodeModelsOptions = {},
): Promise<CommandCodeApiModel[]> {
  const url = options.url ?? DEFAULT_MODELS_URL
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs =
    options.timeoutMs !== undefined && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_MODELS_TIMEOUT_MS

  const body: unknown = await runWithTimeout(
    async (signal) => {
      const response = await fetchImpl(url, {
        headers: { accept: "application/json" },
        signal,
      })

      if (!response.ok) {
        throw new Error(
          `Failed to fetch Command Code models: ${response.status} ${response.statusText}`,
        )
      }

      return await response.json()
    },
    timeoutMs,
    options.signal,
  )

  return commandCodeModelsFromApiResponse(body)
}

export function cacheIsFresh(cachedAt: number, now: number, ttlMs: number): boolean {
  return now - cachedAt < ttlMs
}

export function commandCodeModelsFromCache(value: unknown): CommandCodeApiModel[] {
  if (!isRecord(value)) throw new Error("Expected model cache to be an object")
  if (value.version !== MODEL_CACHE_VERSION) {
    throw new Error(`Expected model cache version ${MODEL_CACHE_VERSION}`)
  }
  if (!Array.isArray(value.models)) throw new Error("Expected cached models to be an array")

  const models = value.models.map((entry): CommandCodeApiModel => {
    if (!isRecord(entry)) throw new Error("Expected cached model entry to be an object")
    return {
      id: stringField(entry, "id"),
      name: stringField(entry, "name"),
      contextLength: positiveNumberField(entry, "contextLength"),
    }
  })

  if (models.length === 0) throw new Error("Expected cached models to be non-empty")
  return models
}

export async function readCommandCodeModelsCache(
  cachePath: string,
): Promise<CommandCodeApiModel[]> {
  const contents = await readFile(cachePath, "utf-8")
  return commandCodeModelsFromCache(JSON.parse(contents))
}

export async function writeCommandCodeModelsCache(
  cachePath: string,
  models: readonly CommandCodeApiModel[],
  fetchedAt: number = Date.now(),
): Promise<void> {
  await mkdir(dirname(cachePath), { recursive: true })
  const temporaryPath = `${cachePath}.${process.pid}.tmp`

  try {
    await writeFile(
      temporaryPath,
      `${JSON.stringify({ version: MODEL_CACHE_VERSION, fetchedAt, models }, null, 2)}\n`,
      { encoding: "utf-8", mode: 0o600 },
    )
    await rename(temporaryPath, cachePath)
  } finally {
    try {
      await rm(temporaryPath, { force: true })
    } catch {
      // Best-effort cleanup must not hide the original cache write error.
    }
  }
}

export interface LoadCommandCodeModelsOptions {
  url?: string
  cachePath: string
  fetchImpl?: typeof fetch
  signal?: AbortSignal
  timeoutMs?: number
  ttlMs?: number
  fallbackModels?: readonly CommandCodeApiModel[]
  now?: () => number
}

export interface CommandCodeModelsLoadResult {
  models: readonly CommandCodeApiModel[]
  source: "live" | "cache" | "fallback"
  warning?: string
  fetchedAt?: number
}

/**
 * Load the Command Code model catalog, preferring a live fetch and falling back
 * to a cached copy, then to the supplied static fallback.
 */
export async function loadCommandCodeModels(
  options: LoadCommandCodeModelsOptions,
): Promise<CommandCodeModelsLoadResult> {
  const cachePath = options.cachePath
  const ttlMs = options.ttlMs ?? DEFAULT_MODELS_TTL_MS
  const now = options.now ?? Date.now

  try {
    const models = await fetchCommandCodeModels(options)
    const fetchedAt = now()

    try {
      await writeCommandCodeModelsCache(cachePath, models, fetchedAt)
      return { models, source: "live", fetchedAt }
    } catch (error) {
      return {
        models,
        source: "live",
        fetchedAt,
        warning: `Loaded the live Command Code model catalog but could not write the cache at ${cachePath}: ${errorMessage(error)}`,
      }
    }
  } catch (liveError) {
    if (options.signal?.aborted) throw liveError

    try {
      const cachedAt = await cachedTimestamp(cachePath)
      const models = await readCommandCodeModelsCache(cachePath)
      const stale = cachedAt !== null && !cacheIsFresh(cachedAt, now(), ttlMs)
      return {
        models,
        source: "cache",
        fetchedAt: cachedAt ?? undefined,
        warning: stale
          ? `Could not refresh the Command Code model catalog (${errorMessage(liveError)}). Using a stale cached catalog from ${cachePath}.`
          : `Could not refresh the Command Code model catalog (${errorMessage(liveError)}). Using the cached catalog from ${cachePath}.`,
      }
    } catch (cacheError) {
      const fallback = options.fallbackModels ?? []
      return {
        models: fallback,
        source: "fallback",
        warning: `Could not refresh the Command Code model catalog (${errorMessage(liveError)}) and no valid cached catalog is available at ${cachePath} (${errorMessage(cacheError)}). Using the built-in fallback catalog.`,
      }
    }
  }
}

async function cachedTimestamp(cachePath: string): Promise<number | null> {
  try {
    const contents = await readFile(cachePath, "utf-8")
    const parsed: unknown = JSON.parse(contents)
    if (!isRecord(parsed)) return null
    return typeof parsed.fetchedAt === "number" && Number.isFinite(parsed.fetchedAt)
      ? parsed.fetchedAt
      : null
  } catch {
    return null
  }
}
