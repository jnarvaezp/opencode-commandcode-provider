import { mkdir, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"

function quotaTemplate(cliPath: string): string {
  return `---
description: Show Command Code account usage and quota (credits, plan, usage)
---

! \`node "${cliPath}" quota\`
`
}

function statusTemplate(cliPath: string): string {
  return `---
description: Show Command Code plugin diagnostics (catalog source, model count, endpoint)
---

! \`node "${cliPath}" status\`
`
}

/**
 * Install the slash-command markdown files into a project's `.opencode/command`
 * directory so `/commandcode-quota` and `/commandcode-status` are available in
 * the TUI autocomplete. Each command uses a shell block that runs the bundled
 * CLI directly, so the output is produced deterministically without relying on
 * the model to call a tool. Existing files are never overwritten.
 */
export async function installCommandFiles(
  directory: string,
  cliPath: string,
): Promise<void> {
  if (!directory) return
  const commandDir = join(directory, ".opencode", "command")
  await mkdir(commandDir, { recursive: true })

  const commands = [
    { name: "commandcode-quota.md", content: quotaTemplate(cliPath) },
    { name: "commandcode-status.md", content: statusTemplate(cliPath) },
  ]

  for (const command of commands) {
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
