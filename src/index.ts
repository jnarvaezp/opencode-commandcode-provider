/**
 * opencode-commandcode
 *
 * Adds the Command Code (commandcode.ai) provider to opencode and registers
 * its authentication (browser login or API key) in the /connect dialog.
 *
 * The plugin registers a custom provider in the opencode config (the
 * `provider` plugin hook only works for providers already in the models.dev
 * catalog) and an `auth` hook that the /connect command picks up.
 */

import type { Plugin, Config } from "@opencode-ai/plugin"
import { homedir } from "node:os"
import { join } from "node:path"

import { createAuthHook } from "./auth.ts"
import { installCommandFiles } from "./commands.ts"
import { createQuotaTool } from "./quota-tool.ts"
import { createStatusTool } from "./status-tool.ts"
import {
  DEFAULT_MODELS_TIMEOUT_MS,
  DEFAULT_PROVIDER_API_BASE,
  loadCommandCodeModels,
  toProviderModelMap,
  type CommandCodeApiModel,
  type ProviderModelConfig,
} from "./models.ts"

const PROVIDER_ID = "commandcode"
const PLUGIN_VERSION = "0.2.0"

/**
 * Static fallback catalog so the provider still appears when the models
 * endpoint is unreachable (offline start). Claude models are included and are
 * routed to the Anthropic-compatible endpoint at runtime.
 * Snapshot taken from https://api.commandcode.ai/provider/v1/models.
 */
const FALLBACK_MODELS: readonly CommandCodeApiModel[] = [
  { id: "claude-sonnet-5", name: "Claude Sonnet 5", contextLength: 1_000_000 },
  { id: "claude-sonnet-4-6", name: "Claude Sonnet 4.6", contextLength: 1_000_000 },
  { id: "claude-fable-5", name: "Claude Fable 5", contextLength: 1_000_000 },
  { id: "claude-opus-5", name: "Claude Opus 5", contextLength: 1_000_000 },
  { id: "claude-opus-4-8", name: "Claude Opus 4.8", contextLength: 1_000_000 },
  { id: "claude-opus-4-7", name: "Claude Opus 4.7", contextLength: 1_000_000 },
  { id: "claude-haiku-4-5-20251001", name: "Claude Haiku 4.5", contextLength: 200_000 },
  { id: "gpt-5.6-sol", name: "GPT-5.6 Sol", contextLength: 1_050_000 },
  { id: "gpt-5.6-terra", name: "GPT-5.6 Terra", contextLength: 1_050_000 },
  { id: "gpt-5.6-luna", name: "GPT-5.6 Luna", contextLength: 1_050_000 },
  { id: "gpt-5.5", name: "GPT-5.5", contextLength: 400_000 },
  { id: "gpt-5.4", name: "GPT-5.4", contextLength: 400_000 },
  { id: "gpt-5.3-codex", name: "GPT-5.3 Codex", contextLength: 400_000 },
  { id: "gpt-5.4-mini", name: "GPT-5.4 Mini", contextLength: 400_000 },
  { id: "deepseek/deepseek-v4-pro", name: "DeepSeek V4 Pro (latest)", contextLength: 1_000_000 },
  { id: "deepseek/deepseek-v4-flash", name: "DeepSeek V4 Flash (latest)", contextLength: 1_000_000 },
  { id: "deepseek/deepseek-v4-flash-vision-exp", name: "DeepSeek V4 Flash Vision (exp)", contextLength: 1_000_000 },
  { id: "moonshotai/Kimi-K3", name: "Kimi K3", contextLength: 1_000_000 },
  { id: "moonshotai/Kimi-K2.7-Code", name: "Kimi K2.7 Code", contextLength: 256_000 },
  { id: "moonshotai/Kimi-K2.7-Code-Highspeed", name: "Kimi K2.7 Code HighSpeed", contextLength: 262_000 },
  { id: "moonshotai/Kimi-K2.6", name: "Kimi K2.6", contextLength: 256_000 },
  { id: "moonshotai/Kimi-K2.5", name: "Kimi K2.5", contextLength: 256_000 },
  { id: "z-ai/glm-5.3-flash", name: "GLM-5.3 Flash", contextLength: 1_048_576 },
  { id: "zai-org/GLM-5.3", name: "GLM-5.3", contextLength: 1_000_000 },
  { id: "zai-org/GLM-5.2", name: "GLM-5.2", contextLength: 1_000_000 },
  { id: "zai-org/GLM-5.2-Fast", name: "GLM-5.2 Fast", contextLength: 1_000_000 },
  { id: "zai-org/GLM-5.1", name: "GLM-5.1", contextLength: 200_000 },
  { id: "zai-org/GLM-5", name: "GLM-5", contextLength: 200_000 },
  { id: "MiniMaxAI/MiniMax-M3", name: "MiniMax M3", contextLength: 1_000_000 },
  { id: "MiniMaxAI/MiniMax-M2.7", name: "MiniMax M2.7", contextLength: 200_000 },
  { id: "minimax/minimax-m3-free", name: "MiniMax M3", contextLength: 1_000_000 },
  { id: "minimax/minimax-m2.7-free", name: "MiniMax M2.7", contextLength: 197_000 },
  { id: "MiniMaxAI/MiniMax-M2.5", name: "MiniMax M2.5", contextLength: 200_000 },
  { id: "xiaomi/mimo-v2.5-pro", name: "MiMo V2.5 Pro", contextLength: 1_000_000 },
  { id: "xiaomi/mimo-v2.5", name: "MiMo V2.5", contextLength: 1_000_000 },
  { id: "Qwen/Qwen3.8-Max", name: "Qwen 3.8 Max", contextLength: 1_000_000 },
  { id: "Qwen/Qwen3.8-27B", name: "Qwen 3.8 27B", contextLength: 262_144 },
  { id: "Qwen/Qwen3.8-Flash", name: "Qwen 3.8 Flash", contextLength: 1_000_000 },
  { id: "Qwen/Qwen3.7-Max", name: "Qwen 3.7 Max", contextLength: 1_000_000 },
  { id: "Qwen/Qwen3.7-Plus", name: "Qwen 3.7 Plus", contextLength: 1_000_000 },
  { id: "Qwen/Qwen3.7-Flash", name: "Qwen 3.7 Flash", contextLength: 1_000_000 },
  { id: "Qwen/Qwen3.6-Max-Preview", name: "Qwen 3.6 Max Preview", contextLength: 200_000 },
  { id: "Qwen/Qwen3.6-Plus", name: "Qwen 3.6 Plus", contextLength: 200_000 },
  { id: "stepfun/Step-3.7-Flash", name: "Step 3.7 Flash", contextLength: 256_000 },
  { id: "stepfun/Step-3.5-Flash", name: "Step 3.5 Flash", contextLength: 1_000_000 },
  { id: "tencent/hy3-paid", name: "Tencent Hy3", contextLength: 262_144 },
  { id: "tencent/hy4-preview", name: "Tencent Hy4 Preview", contextLength: 1_048_576 },
  { id: "google/gemini-3.7-flash", name: "Gemini 3.7 Flash", contextLength: 1_048_576 },
  { id: "google/gemini-3.6-flash", name: "Gemini 3.6 Flash", contextLength: 1_000_000 },
  { id: "google/gemini-3.5-flash", name: "Gemini 3.5 Flash", contextLength: 1_000_000 },
  { id: "google/gemini-3.5-flash-lite", name: "Gemini 3.5 Flash Lite", contextLength: 1_000_000 },
  { id: "google/gemini-3.1-flash-lite", name: "Gemini 3.1 Flash Lite", contextLength: 1_000_000 },
  { id: "sakana/fugu-ultra", name: "Fugu Ultra", contextLength: 1_000_000 },
  { id: "nvidia/nemotron-3-ultra-550b-a55b", name: "Nemotron 3 Ultra", contextLength: 1_000_000 },
  { id: "thinkingmachines/inkling", name: "Inkling", contextLength: 256_000 },
  { id: "thinkingmachines/inkling-small", name: "Inkling Small", contextLength: 1_000_000 },
  { id: "poolside/laguna-s-2.1-free", name: "Laguna S 2.1", contextLength: 256_000 },
  { id: "meta/muse-spark-1.1", name: "Muse Spark 1.1", contextLength: 1_048_576 },
  { id: "meta/muse-spark-1.2", name: "Muse Spark 1.2", contextLength: 1_048_576 },
  { id: "meta/muse-spark-1.2-contributor", name: "Muse Spark 1.2 Contributor", contextLength: 1_048_576 },
  { id: "xai/grok-4.5", name: "Grok 4.5", contextLength: 500_000 },
  { id: "xai/grok-4.6", name: "Grok 4.6", contextLength: 500_000 },
]

function zeroDataRetentionHeaders(): Record<string, string> | undefined {
  if (process.env.CMD_ZDR === "1" || process.env.COMMANDCODE_ZDR === "1") {
    return { "x-cmd-zdr": "1" }
  }
  return undefined
}

function providerBaseUrl(): string {
  const configured = process.env.COMMANDCODE_API_BASE
  if (configured && configured.length > 0) return configured
  return DEFAULT_PROVIDER_API_BASE
}

function modelsCachePath(): string {
  const configured = process.env.COMMANDCODE_MODELS_CACHE
  if (configured && configured.length > 0) return configured
  return join(homedir(), ".cache", "opencode", "commandcode-models.json")
}

async function loadProviderModels(
  modelsUrl: string,
  cachePath: string,
  providerBaseUrl: string,
  logWarn: (message: string) => void,
  logInfo: (message: string) => void,
): Promise<{
  modelMap: Record<string, ProviderModelConfig>
  modelsInfo: { source: "live" | "cache" | "fallback"; modelCount: number; fetchedAt?: number }
}> {
  const result = await loadCommandCodeModels({
    url: modelsUrl,
    cachePath,
    fallbackModels: FALLBACK_MODELS,
    timeoutMs: getModelsTimeoutMs(),
  })

  if (result.warning) logWarn(result.warning)
  else logInfo(`Loaded ${result.models.length} Command Code models from ${result.source}`)

  return {
    modelMap: toProviderModelMap(result.models, providerBaseUrl),
    modelsInfo: {
      source: result.source,
      modelCount: result.models.length,
      fetchedAt: result.fetchedAt,
    },
  }
}

function getModelsTimeoutMs(): number {
  const raw = process.env.COMMANDCODE_MODELS_TIMEOUT_MS
  if (!raw) return DEFAULT_MODELS_TIMEOUT_MS
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MODELS_TIMEOUT_MS
}

export const CommandCodePlugin: Plugin = async ({ client, directory }) => {
  const apiBase = providerBaseUrl()
  const modelsUrl = process.env.COMMANDCODE_MODELS_URL ?? `${apiBase}/models`
  const cachePath = modelsCachePath()

  installCommandFiles(directory).catch(() => {})

  const { modelMap: models, modelsInfo } = await loadProviderModels(
    modelsUrl,
    cachePath,
    apiBase,
    (message) => {
      client.app
        .log({ body: { service: "opencode-commandcode", level: "warn", message } })
        .catch(() => {})
    },
    (message) => {
      client.app
        .log({ body: { service: "opencode-commandcode", level: "info", message } })
        .catch(() => {})
    },
  )

  return {
    config: async (cfg: Config) => {
      cfg.provider ??= {}
      cfg.provider[PROVIDER_ID] = {
        npm: "@ai-sdk/openai-compatible",
        name: "Command Code",
        env: ["COMMAND_CODE_API_KEY", "COMMANDCODE_API_KEY"],
        options: {
          baseURL: apiBase,
          ...(zeroDataRetentionHeaders() ? { headers: zeroDataRetentionHeaders() } : {}),
        },
        models: models as never,
      }

      cfg.command ??= {}
      cfg.command["commandcode-quota"] = {
        description: "Show Command Code account usage and quota (credits, plan, usage)",
        template:
          "Use the commandcode_quota tool to fetch and report the user's Command Code account usage and quota. Summarize credits remaining and used, the plan, billing-period usage (cost, requests, tokens), and the 5-hour and weekly usage windows.",
      }
      cfg.command["commandcode-status"] = {
        description: "Show Command Code plugin diagnostics (catalog source, model count, endpoint)",
        template:
          "Use the commandcode_status tool to fetch and report the Command Code plugin diagnostics: catalog source (live/cache/fallback), model count, last fetch time, API endpoint, zero-data-retention setting, and plugin version.",
      }
      client.app
        .log({
          body: {
            service: "opencode-commandcode",
            level: "info",
            message: `Registered Command Code provider with ${Object.keys(models).length} models (source: ${modelsInfo.source})`,
          },
        })
        .catch(() => {})
    },
    auth: createAuthHook(),
    tool: {
      ...createQuotaTool({ apiBase, extraHeaders: zeroDataRetentionHeaders(), client }),
      ...createStatusTool({
        apiBase,
        zdr: zeroDataRetentionHeaders() !== undefined,
        version: PLUGIN_VERSION,
        modelsInfo,
      }),
    },
  }
}

export default CommandCodePlugin