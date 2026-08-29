import { test } from "node:test"
import assert from "node:assert/strict"

import { redactCommandCodeErrorText } from "../src/redact.ts"

test("redacts bearer tokens", () => {
  const out = redactCommandCodeErrorText("Bearer user_1234567890ABC")
  assert.equal(out, "Bearer [redacted]")
})

test("redacts credential assignments", () => {
  const out = redactCommandCodeErrorText('error: apiKey=user_1234567890, password=secret')
  assert.match(out, /apiKey=\[redacted\]/)
  assert.match(out, /password=\[redacted\]/)
})

test("redacts user_* and cc_* tokens", () => {
  assert.equal(redactCommandCodeErrorText("token user_abcdef12"), "token [redacted]")
  assert.equal(redactCommandCodeErrorText("token cc_abcdef12"), "token [redacted]")
})

test("redacts query secrets", () => {
  const out = redactCommandCodeErrorText("?api_key=user_1234567890AB&x=1")
  assert.equal(out, "?api_key=[redacted]&x=1")
})

test("redacts standalone bearish tokens and JWTs", () => {
  assert.match(redactCommandCodeErrorText("sk-abcdef1234567890abcdef"), /\[redacted\]/)
  assert.match(
    redactCommandCodeErrorText(
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.signature-and-more.signature123",
    ),
    /\[redacted\]/,
  )
})
