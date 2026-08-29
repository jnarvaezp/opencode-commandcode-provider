export interface StatusInput {
  source: "live" | "cache" | "fallback"
  modelCount: number
  fetchedAt?: number | undefined
  apiBase: string
  zdr: boolean
  version: string
}

export function formatStatus(input: StatusInput): string {
  const lines = [
    "Command Code plugin status",
    `  Source: ${input.source}`,
    `  Models: ${input.modelCount}`,
    `  Fetched: ${input.fetchedAt === undefined ? "n/a" : new Date(input.fetchedAt).toISOString()}`,
    `  Endpoint: ${input.apiBase}`,
    `  Zero-data-retention: ${input.zdr ? "on" : "off"}`,
    `  Version: ${input.version}`,
  ]
  return lines.join("\n")
}
