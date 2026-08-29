import { test } from "node:test"
import assert from "node:assert/strict"

import { formatStatus, type StatusInput } from "../src/status.ts"

test("formatStatus renders a live source with model count and endpoint", () => {
  const text = formatStatus({
    source: "live",
    modelCount: 55,
    fetchedAt: 1_000,
    apiBase: "https://api.commandcode.ai/provider/v1",
    zdr: false,
    version: "0.2.0",
  } satisfies StatusInput)

  assert.match(text, /Source: live/)
  assert.match(text, /Models: 55/)
  assert.match(text, /Endpoint: https:\/\/api\.commandcode\.ai\/provider\/v1/)
  assert.match(text, /Zero-data-retention: off/)
  assert.match(text, /Version: 0\.2\.0/)
})

test("formatStatus renders cache/fallback sources and ZDR", () => {
  const text = formatStatus({
    source: "cache",
    modelCount: 2,
    fetchedAt: 5_000,
    apiBase: "https://api.commandcode.ai/provider/v1",
    zdr: true,
    version: "0.2.0",
  } satisfies StatusInput)

  assert.match(text, /Source: cache/)
  assert.match(text, /Models: 2/)
  assert.match(text, /Zero-data-retention: on/)
})

test("formatStatus handles a missing fetchedAt and fallback source", () => {
  const text = formatStatus({
    source: "fallback",
    modelCount: 0,
    fetchedAt: undefined,
    apiBase: "https://api.commandcode.ai/provider/v1",
    zdr: false,
    version: "0.1.0",
  } satisfies StatusInput)

  assert.match(text, /Source: fallback/)
  assert.match(text, /Models: 0/)
  assert.match(text, /Fetched: n\/a/)
})
