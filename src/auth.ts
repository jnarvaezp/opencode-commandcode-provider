/**
 * Command Code authentication for opencode's /connect dialog.
 *
 * Command Code API keys don't expire. Both flows end up storing the API key
 * as opencode api auth:
 *   1. Browser login: opens Command Code Studio and waits for the website to
 *      POST the API key back to a local callback server.
 *   2. API key paste: the generic opencode key-paste dialog.
 */

import { randomBytes } from "node:crypto"
import type { AuthHook } from "@opencode-ai/plugin"

import { startAuthServer } from "./auth-server.ts"
import { sanitizeApiKey, withTimeout } from "./util.ts"

export const STUDIO_BASE_URL = "https://commandcode.ai"
const DEFAULT_AUTH_TIMEOUT_MS = 120_000

export interface CreateAuthHookOptions {
  studioBaseUrl?: string
  authTimeoutMs?: number
}

export function createAuthHook(
  options: CreateAuthHookOptions = {},
): AuthHook {
  const studioBaseUrl = options.studioBaseUrl ?? STUDIO_BASE_URL
  const authTimeoutMs = options.authTimeoutMs ?? DEFAULT_AUTH_TIMEOUT_MS

  return {
    provider: "commandcode",
    async loader(getAuth) {
      const auth = await getAuth()
      if (auth?.type === "api" && auth.key) return { apiKey: auth.key }
      if (auth?.type === "oauth" && auth.access) return { apiKey: auth.access }
      return {}
    },
    methods: [
      {
        type: "oauth",
        label: "Login with Command Code (browser)",
        authorize: async () => {
          const state = randomBytes(32).toString("base64url")

          let authServer
          try {
            authServer = await startAuthServer({ expectedState: state })
          } catch {
            throw new Error(
              "Could not start the local callback server. Use the API key method instead.",
            )
          }

          const callbackUrl = `http://localhost:${authServer.port}/callback`
          const url = `${studioBaseUrl}/studio/auth/cli?callback=${encodeURIComponent(callbackUrl)}&state=${encodeURIComponent(state)}`

          return {
            url,
            instructions:
              "Open the link in your browser and sign in to Command Code. Your API key is transferred automatically. If that fails, copy the key and use the API key method instead.",
            method: "auto" as const,
            callback: async () => {
              try {
                const result = await withTimeout(authServer.waitForCallback, authTimeoutMs)
                return { type: "success" as const, key: sanitizeApiKey(result.apiKey) }
              } catch {
                return { type: "failed" as const }
              }
            },
          }
        },
      },
      {
        type: "api",
        label: "Paste an API key",
      },
    ],
  }
}