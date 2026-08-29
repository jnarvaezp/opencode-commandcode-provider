import { tool } from "@opencode-ai/plugin"

import { formatStatus, type StatusInput } from "./status.ts"

export interface CreateStatusToolOptions {
  apiBase: string
  zdr: boolean
  version: string
  modelsInfo: { source: StatusInput["source"]; modelCount: number; fetchedAt?: number }
}

export function createStatusTool({
  apiBase,
  zdr,
  version,
  modelsInfo,
}: CreateStatusToolOptions) {
  return {
    commandcode_status: tool({
      description:
        "Show Command Code plugin diagnostics: the model catalog source (live/cache/fallback), model count, cache time, endpoint, and zero-data-retention setting.",
      args: {},
      async execute() {
        const output = formatStatus({
          source: modelsInfo.source,
          modelCount: modelsInfo.modelCount,
          fetchedAt: modelsInfo.fetchedAt,
          apiBase,
          zdr,
          version,
        })
        return { title: "Command Code status", output }
      },
    }),
  }
}
