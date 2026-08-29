import { mkdir, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"

const QUOTA_TEMPLATE = `---
description: Show Command Code account usage and quota (credits, plan, usage)
---

Use the **commandcode_quota** tool to fetch and report the user's Command Code account usage and quota. Summarize the credits remaining and used, the plan, the billing-period usage (cost, requests, tokens), and the 5-hour and weekly usage windows. If no API key is configured, tell the user to run \`/connect\` and select Command Code.
`

const STATUS_TEMPLATE = `---
description: Show Command Code plugin diagnostics (catalog source, model count, endpoint)
---

Use the **commandcode_status** tool to fetch and report the Command Code plugin diagnostics: the model catalog source (live/cache/fallback), model count, when the catalog was last fetched, the API endpoint, the zero-data-retention setting, and the plugin version.
`

const COMMANDS: ReadonlyArray<{ name: string; content: string }> = [
  { name: "commandcode-quota.md", content: QUOTA_TEMPLATE },
  { name: "commandcode-status.md", content: STATUS_TEMPLATE },
]

/**
 * Install the slash-command markdown files into a project's `.opencode/command`
 * directory so `/commandcode-quota` and `/commandcode-status` are available in
 * the TUI autocomplete. The plugin registers these as tools; the command files
 * tell the model to invoke them. Existing files are never overwritten.
 */
export async function installCommandFiles(directory: string): Promise<void> {
  if (!directory) return
  const commandDir = join(directory, ".opencode", "command")
  await mkdir(commandDir, { recursive: true })

  for (const command of COMMANDS) {
    const target = join(commandDir, command.name)
    try {
      const existing = await readFile(target, "utf-8")
      if (existing === command.content) continue
      // Existing custom command: leave it alone.
      return
    } catch {
      // File does not exist yet — write it.
    }
    await writeFile(target, command.content, "utf-8")
  }
}
