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
import { FALLBACK_MODELS } from "./catalog.ts"
import { cliPath } from "./cli-path.ts"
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
const PLUGIN_VERSION = "0.3.0"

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

  installCommandFiles(directory, cliPath()).catch(() => {})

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