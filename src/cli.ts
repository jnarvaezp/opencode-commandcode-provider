#!/usr/bin/env node
/**
 * CLI backing the /commandcode-quota and /commandcode-status slash commands.
 *
 * opencode executes `!`cmd`` blocks in command templates and injects stdout
 * into the conversation, so this CLI must produce the report on stdout without
 * relying on the model to call a tool.
 */

import { readFileSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { readCommandCodeKey } from "./api-key.ts"
import { FALLBACK_MODELS } from "./catalog.ts"
import {
  DEFAULT_MODELS_TIMEOUT_MS,
  DEFAULT_PROVIDER_API_BASE,
  loadCommandCodeModels,
} from "./models.ts"
import { fetchCommandCodeQuota } from "./quota.ts"
import { formatQuota } from "./quota-format.ts"
import { formatStatus, type StatusInput } from "./status.ts"

function zdrEnabled(): boolean {
  return process.env.CMD_ZDR === "1" || process.env.COMMANDCODE_ZDR === "1"
}

function modelsCachePath(): string {
  const configured = process.env.COMMANDCODE_MODELS_CACHE
  if (configured && configured.length > 0) return configured
  return join(homedir(), ".cache", "opencode", "commandcode-models.json")
}

function pluginVersion(): string {
  try {
    const here = fileURLToPath(import.meta.url)
    const pkg = JSON.parse(readFileSync(join(dirname(here), "..", "package.json"), "utf-8"))
    return typeof pkg.version === "string" ? pkg.version : "unknown"
  } catch {
    return "unknown"
  }
}

function modelsTimeoutMs(): number {
  const raw = process.env.COMMANDCODE_MODELS_TIMEOUT_MS
  if (!raw) return DEFAULT_MODELS_TIMEOUT_MS
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MODELS_TIMEOUT_MS
}

async function runQuota(): Promise<void> {
  const apiKey = readCommandCodeKey()
  if (!apiKey) {
    process.stdout.write(
      "No Command Code API key found. Run /connect and select Command Code.\n",
    )
    return
  }

  const baseUrl = process.env.COMMANDCODE_API_BASE?.replace(/\/provider\/v1\/?$/, "") ??
    "https://api.commandcode.ai"
  const extraHeaders = zdrEnabled() ? { "x-cmd-zdr": "1" } : undefined

  const result = await fetchCommandCodeQuota({ apiKey, baseUrl, extraHeaders })
  if (!result.ok) {
    process.stdout.write(`${result.error.message}\n`)
    return
  }
  process.stdout.write(`${formatQuota(result.quota)}\n`)
}

async function runStatus(): Promise<void> {
  const apiBase = process.env.COMMANDCODE_API_BASE ?? DEFAULT_PROVIDER_API_BASE
  const modelsUrl = process.env.COMMANDCODE_MODELS_URL ?? `${apiBase}/models`
  const cachePath = modelsCachePath()

  const result = await loadCommandCodeModels({
    url: modelsUrl,
    cachePath,
    fallbackModels: FALLBACK_MODELS,
    timeoutMs: modelsTimeoutMs(),
  })

  const status: StatusInput = {
    source: result.source,
    modelCount: result.models.length,
    fetchedAt: result.fetchedAt,
    apiBase,
    zdr: zdrEnabled(),
    version: pluginVersion(),
  }
  process.stdout.write(`${formatStatus(status)}\n`)
}

async function main(): Promise<void> {
  const cmd = process.argv[2]
  if (cmd === "quota") return runQuota()
  if (cmd === "status") return runStatus()
  process.stdout.write("Usage: opencode-commandcode <quota|status>\n")
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
