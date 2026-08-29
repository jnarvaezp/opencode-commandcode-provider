import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { readCommandCodeKey } from "../src/api-key.ts"

test("readCommandCodeKey returns the env var first", () => {
  const key = readCommandCodeKey({
    env: { COMMAND_CODE_API_KEY: "user_alpha", OTHER: "x" } as NodeJS.ProcessEnv,
  })

  assert.equal(key, "user_alpha")
})

test("readCommandCodeKey reads an api key from auth.json", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ccauth-"))
  try {
    const authPath = join(dir, "auth.json")
    const { writeFile } = await import("node:fs/promises")
    await writeFile(authPath, JSON.stringify({ commandcode: { type: "api", key: "user_beta" } }))

    const key = readCommandCodeKey({
      env: {},
      authPath,
    } as never)

    assert.equal(key, "user_beta")
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test("readCommandCodeKey reads the access token from oauth auth", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ccauth-"))
  try {
    const authPath = join(dir, "auth.json")
    const { writeFile } = await import("node:fs/promises")
    await writeFile(
      authPath,
      JSON.stringify({ commandcode: { type: "oauth", refresh: "r", access: "user_gamma", expires: 0 } }),
    )

    const key = readCommandCodeKey({ env: {}, authPath } as never)

    assert.equal(key, "user_gamma")
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test("readCommandCodeKey prefers OPENCODE_AUTH_CONTENT over the file", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ccauth-"))
  try {
    const authPath = join(dir, "auth.json")
    const { writeFile } = await import("node:fs/promises")
    await writeFile(authPath, JSON.stringify({ commandcode: { type: "api", key: "user_file" } }))

    const key = readCommandCodeKey({
      env: { OPENCODE_AUTH_CONTENT: JSON.stringify({ commandcode: { type: "api", key: "user_content" } }) } as NodeJS.ProcessEnv,
      authPath,
    })

    assert.equal(key, "user_content")
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test("readCommandCodeKey returns undefined when nothing is configured", () => {
  assert.equal(readCommandCodeKey({ env: {}, authPath: "/nonexistent/auth.json" } as never), undefined)
})
