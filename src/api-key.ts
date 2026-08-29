/**
 * Resolve the Command Code API key for the quota/status tools.
 *
 * opencode stores provider credentials in ~/.local/share/opencode/auth.json as
 * a record keyed by provider id, with one of: { type: "api", key },
 * { type: "oauth", access }, or { type: "wellknown", key }. There is no SDK
 * method to read a provider's stored credential, so the plugin reads the file
 * itself, mirroring how the server resolves auth (OPENCODE_AUTH_CONTENT wins
 * over the on-disk file).
 */

import { existsSync, readFileSync } from "node:fs"

export const PROVIDER_ID = "commandcode"

interface ReadCommandCodeKeyOptions {
  env?: NodeJS.ProcessEnv
  authContent?: string | undefined
  authPath?: string | undefined
  homeDir?: () => string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function authKey(record: Record<string, unknown>): string | undefined {
  const type = record.type
  if (type === "api") return typeof record.key === "string" ? record.key : undefined
  if (type === "oauth") return typeof record.access === "string" ? record.access : undefined
  if (type === "wellknown") {
    return typeof record.token === "string"
      ? record.token
      : typeof record.key === "string"
        ? record.key
        : undefined
  }
  return undefined
}

function credentialFromAuthJson(raw: string): string | undefined {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) return undefined
    const entry = parsed[PROVIDER_ID]
    if (!isRecord(entry)) return undefined
    return authKey(entry)
  } catch {
    return undefined
  }
}

export function defaultAuthPath(): string {
  return `${process.env.HOME ?? ""}/.local/share/opencode/auth.json`
}

export function readCommandCodeKey(options: ReadCommandCodeKeyOptions = {}): string | undefined {
  const env = options.env ?? process.env

  if (env.COMMAND_CODE_API_KEY) return env.COMMAND_CODE_API_KEY
  if (env.COMMANDCODE_API_KEY) return env.COMMANDCODE_API_KEY

  const authContent = options.authContent ?? env.OPENCODE_AUTH_CONTENT
  if (authContent) {
    const fromContent = credentialFromAuthJson(authContent)
    if (fromContent) return fromContent
  }

  const authPath = options.authPath ?? defaultAuthPath()
  try {
    if (!existsSync(authPath)) return undefined
    const raw = readFileSync(authPath, "utf-8")
    return credentialFromAuthJson(raw)
  } catch {
    return undefined
  }
}
