import { test } from "node:test"
import assert from "node:assert/strict"
import type { Auth, Provider } from "@opencode-ai/sdk/v2"

import { createAuthHook } from "../src/auth.ts"
import { withTimeout } from "../src/util.ts"

const providerFake = undefined as unknown as Provider

test("loader returns the stored API key from api auth", async () => {
  const hook = createAuthHook()
  const loader = hook.loader!

  const options = await loader(async () => ({ type: "api", key: "user_123" }), providerFake)

  assert.deepEqual(options, { apiKey: "user_123" })
})

test("loader returns the stored API key from oauth auth", async () => {
  const hook = createAuthHook()
  const loader = hook.loader!

  const options = await loader(
    async () => ({ type: "oauth", refresh: "r", access: "user_456", expires: 0 }),
    providerFake,
  )

  assert.deepEqual(options, { apiKey: "user_456" })
})

test("loader returns no options when there is no stored auth", async () => {
  const hook = createAuthHook()
  const loader = hook.loader!

  const options = await loader(
    async () => undefined as unknown as Auth,
    providerFake,
  )

  assert.deepEqual(options, {})
})

test("auth hook registers the commandcode provider with two methods", () => {
  const hook = createAuthHook()

  assert.equal(hook.provider, "commandcode")
  assert.deepEqual(
    hook.methods.map((method) => ({ type: method.type, label: method.label })),
    [
      { type: "oauth", label: "Login with Command Code (browser)" },
      { type: "api", label: "Paste an API key" },
    ],
  )
})

test("withTimeout resolves with the operation result", async () => {
  const result = await withTimeout(Promise.resolve("ok"), 1_000)

  assert.equal(result, "ok")
})

test("withTimeout rejects when the operation hangs past the timeout", async () => {
  await assert.rejects(withTimeout(new Promise(() => {}), 50), /timed out/)
})