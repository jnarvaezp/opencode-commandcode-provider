import { test } from "node:test"
import assert from "node:assert/strict"

import { sanitizeApiKey } from "../src/util.ts"

test("strips bracketed terminal paste wrappers", () => {
  assert.equal(sanitizeApiKey("\u001b[200~user_abc\u001b[201~"), "user_abc")
})

test("strips plain bracket wrappers", () => {
  assert.equal(sanitizeApiKey("[200~user_abc[201~"), "user_abc")
})

test("drops control characters and surrounding whitespace", () => {
  assert.equal(sanitizeApiKey("  user_abc\n\t"), "user_abc")
})

test("returns an empty string when nothing meaningful remains", () => {
  assert.equal(sanitizeApiKey("   "), "")
  assert.equal(sanitizeApiKey(""), "")
})
