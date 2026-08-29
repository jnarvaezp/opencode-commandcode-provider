import { tool } from "@opencode-ai/plugin"

import { readCommandCodeKey } from "./api-key.ts"
import { fetchCommandCodeQuota } from "./quota.ts"
import { formatQuota } from "./quota-format.ts"

type ToastVariant = "info" | "success" | "warning" | "error"

export interface CreateQuotaToolOptions {
  apiBase: string
  extraHeaders?: Record<string, string>
  client: {
    tui: {
      showToast(options: {
        body: { message: string; variant: ToastVariant; title?: string }
      }): Promise<unknown>
    }
  }
  readKey?: () => string | undefined
}

export function createQuotaTool({ apiBase, extraHeaders, client, readKey }: CreateQuotaToolOptions) {
  const resolveKey = readKey ?? readCommandCodeKey

  const showToast = (message: string, variant: ToastVariant) => {
    client.tui.showToast({ body: { message, variant } }).catch(() => {})
  }

  return {
    commandcode_quota: tool({
      description:
        "Show the user's Command Code account usage and quota: remaining and used credits, plan, billing-period usage, and usage windows.",
      args: {},
      async execute() {
        const apiKey = resolveKey()
        if (!apiKey) {
          showToast(
            "Command Code quota needs an API key. Run /connect and select Command Code.",
            "error",
          )
          return {
            title: "Command Code quota",
            output: "No Command Code API key found. Run /connect and authenticate first.",
          }
        }

        const result = await fetchCommandCodeQuota({
          apiKey,
          baseUrl: apiBase,
          extraHeaders,
        })
        if (!result.ok) {
          showToast(result.error.message, "error")
          return { title: "Command Code quota", output: result.error.message }
        }

        const output = formatQuota(result.quota)
        showToast("Command Code quota loaded.", "success")
        return { title: "Command Code quota", output }
      },
    }),
  }
}
