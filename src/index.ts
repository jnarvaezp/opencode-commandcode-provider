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

import { createAuthHook } from "./auth.ts"
import {
  DEFAULT_PROVIDER_API_BASE,
  fetchCommandCodeModels,
  toProviderModelMap,
  type CommandCodeApiModel,
  type ProviderModelConfig,
} from "./models.ts"

const PROVIDER_ID = "commandcode"

/**
 * Static fallback catalog so the provider still appears when the models
 * endpoint is unreachable (offline start). Claude models are excluded because
 * they use the Anthropic API, which is out of the OpenAI-compatible scope.
 * Snapshot taken from https://api.commandcode.ai/provider/v1/models.
 */
const FALLBACK_MODELS: readonly CommandCodeApiModel[] = [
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

async function loadProviderModels(
  modelsUrl: string,
  log: (message: string) => void,
): Promise<Record<string, ProviderModelConfig>> {
  try {
    const models = await fetchCommandCodeModels({ url: modelsUrl })
    return toProviderModelMap(models)
  } catch (error) {
    const fallback = toProviderModelMap(FALLBACK_MODELS)
    const message =
      error instanceof Error ? error.message : String(error)
    log(`Could not fetch the Command Code model catalog (${message}). Using the built-in fallback catalog.`)
    return fallback
  }
}

function providerBaseUrl(): string {
  const configured = process.env.COMMANDCODE_API_BASE
  if (configured && configured.length > 0) return configured
  return DEFAULT_PROVIDER_API_BASE
}

export const CommandCodePlugin: Plugin = async ({ client }) => {
  const apiBase = providerBaseUrl()
  const modelsUrl = process.env.COMMANDCODE_MODELS_URL ?? `${apiBase}/models`

  const models = await loadProviderModels(modelsUrl, (message) => {
    client.app
      .log({ body: { service: "opencode-commandcode", level: "warn", message } })
      .catch(() => {})
  })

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
        models,
      }
    },
    auth: createAuthHook(),
  }
}

export default CommandCodePlugin