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
import {
  DEFAULT_MODELS_TIMEOUT_MS,
  DEFAULT_PROVIDER_API_BASE,
  loadCommandCodeModels,
  toProviderModelMap,
  type ProviderModelConfig,
} from "./models.ts"

const PROVIDER_ID = "commandcode"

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

function modelsTimeoutMs(): number {
  const raw = process.env.COMMANDCODE_MODELS_TIMEOUT_MS
  if (!raw) return DEFAULT_MODELS_TIMEOUT_MS
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MODELS_TIMEOUT_MS
}

export const CommandCodePlugin: Plugin = async ({ client }) => {
  const apiBase = providerBaseUrl()
  const modelsUrl = process.env.COMMANDCODE_MODELS_URL ?? `${apiBase}/models`
  const cachePath = modelsCachePath()

  let models: Record<string, ProviderModelConfig> = {}

  try {
    const result = await loadCommandCodeModels({
      url: modelsUrl,
      cachePath,
      fallbackModels: FALLBACK_MODELS,
      timeoutMs: modelsTimeoutMs(),
    })

    if (result.warning) {
      client.app
        .log({
          body: { service: "opencode-commandcode", level: "warn", message: result.warning },
        })
        .catch(() => {})
    } else {
      client.app
        .log({
          body: {
            service: "opencode-commandcode",
            level: "info",
            message: `Loaded ${result.models.length} Command Code models from ${result.source}`,
          },
        })
        .catch(() => {})
    }

    models = toProviderModelMap(result.models, apiBase)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    client.app
      .log({
        body: {
          service: "opencode-commandcode",
          level: "error",
          message: `Failed to load Command Code models (${message})`,
        },
      })
      .catch(() => {})
  }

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
    },
    auth: createAuthHook(),
  }
}

export default CommandCodePlugin
