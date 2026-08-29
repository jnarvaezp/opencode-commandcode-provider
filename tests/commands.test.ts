import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { installCommandFiles } from "../src/commands.ts"

test("installCommandFiles writes slash commands that run the CLI via a shell block", async () => {
  const dir = await mkdtemp(join(tmpdir(), "cccmd-"))
  try {
    const cli = "/some/path/cli.mjs"
    await installCommandFiles(dir, cli)

    const quotaPath = join(dir, ".opencode", "command", "commandcode-quota.md")
    const statusPath = join(dir, ".opencode", "command", "commandcode-status.md")

    const quota = await readFile(quotaPath, "utf-8")
    const status = await readFile(statusPath, "utf-8")

    assert.match(quota, /^---\ndescription: Show Command Code account usage and quota/m)
    assert.match(quota, /! `node "\/some\/path\/cli\.mjs" quota`/)
    assert.match(status, /! `node "\/some\/path\/cli\.mjs" status`/)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test("installCommandFiles does not overwrite an existing command file", async () => {
  const dir = await mkdtemp(join(tmpdir(), "cccmd-"))
  try {
    const commandDir = join(dir, ".opencode", "command")
    const { writeFile, mkdir } = await import("node:fs/promises")
    await mkdir(commandDir, { recursive: true })
    const path = join(commandDir, "commandcode-quota.md")
    await writeFile(path, "# my custom command\n")

    await installCommandFiles(dir, "/some/path/cli.mjs")

    const content = await readFile(path, "utf-8")
    assert.equal(content, "# my custom command\n")
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
