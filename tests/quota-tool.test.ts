import { test } from "node:test"
import assert from "node:assert/strict"

import { createQuotaTool } from "../src/quota-tool.ts"

test("quota tool is registered and fails gracefully without an API key", async () => {
  const toasts: Array<{ message: string }> = []
  const client = {
    tui: {
      showToast: async ({ body }: { body: { message: string } }) => {
        toasts.push({ message: body.message })
      },
    },
  }

  const tools = createQuotaTool({
    apiBase: "https://api.commandcode.ai",
    client: client as never,
    readKey: () => undefined,
  })

  assert.ok(tools.commandcode_quota, "commandcode_quota tool must be registered")
  assert.match(tools.commandcode_quota.description, /quota/i)

  const result = (await tools.commandcode_quota.execute({}, {} as never)) as {
    output: string
  }
  assert.ok(toasts.length > 0, "an error toast should be shown")
  assert.equal(toasts[0].message, "Command Code quota needs an API key. Run /connect and select Command Code.")
  assert.match(result.output, /No Command Code API key/)
})
