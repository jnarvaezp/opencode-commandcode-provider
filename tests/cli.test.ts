import { test } from "node:test"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

const CLI = join(process.cwd(), "src", "cli.ts")

function runCli(args: string[], env: NodeJS.ProcessEnv): string {
  return execFileSync("node", ["--import", "tsx", CLI, ...args], {
    env: { ...process.env, ...env },
    encoding: "utf-8",
  })
}

test("cli quota prints a message when no API key is configured", async () => {
  const home = await mkdtemp(join(tmpdir(), "cccli-"))
  try {
    const output = runCli(["quota"], {
      HOME: home,
      COMMAND_CODE_API_KEY: "",
      COMMANDCODE_API_KEY: "",
      OPENCODE_AUTH_CONTENT: "",
    })
    assert.match(output, /No Command Code API key found/)
  } finally {
    await rm(home, { recursive: true, force: true })
  }
})

test("cli status prints plugin diagnostics", async () => {
  const home = await mkdtemp(join(tmpdir(), "cccli-"))
  try {
    const output = runCli(["status"], {
      HOME: home,
      COMMANDCODE_MODELS_URL: "http://127.0.0.1:1/unreachable",
      COMMANDCODE_MODELS_CACHE: join(home, "cache.json"),
      COMMANDCODE_MODELS_TIMEOUT_MS: "1000",
      CMD_ZDR: "1",
    })
    assert.match(output, /Command Code plugin status/)
    assert.match(output, /Source:/)
    assert.match(output, /Endpoint: https:\/\/api\.commandcode\.ai\/provider\/v1/)
    assert.match(output, /Zero-data-retention: on/)
  } finally {
    await rm(home, { recursive: true, force: true })
  }
})

test("cli prints usage for an unknown command", async () => {
  const output = runCli(["bogus"], {})
  assert.match(output, /Usage: opencode-commandcode <quota|status>/)
})
