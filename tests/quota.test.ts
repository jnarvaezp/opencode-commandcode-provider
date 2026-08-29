import { test } from "node:test"
import assert from "node:assert/strict"

import {
  parseCredits,
  parseSubscription,
  parseSummary,
  parseWhoami,
  windowLimitsFromCredits,
} from "../src/quota.ts"
import { formatQuota } from "../src/quota-format.ts"

test("windowLimitsFromCredits parses fiveHour and weekly windows", () => {
  const limits = windowLimitsFromCredits({
    fiveHour: { used: 2, cap: 10, resetAt: 1_700_000_000 },
    weekly: { used: 5, cap: 50, resetAt: "2026-09-01T00:00:00Z" },
    other: { used: 1, cap: 1 },
  })

  assert.deepEqual(limits, [
    { window: "fiveHour", used: 2, cap: 10, resetAt: 1_700_000_000 },
    { window: "weekly", used: 5, cap: 50, resetAt: 1_788_220_800 },
  ])
})

test("windowLimitsFromCredits ignores degenerate windows", () => {
  assert.deepEqual(
    windowLimitsFromCredits({ fiveHour: { used: 0, cap: 0 }, weekly: { used: 0, cap: 0 } }),
    [],
  )
})

test("parseCredits parses credits and computes remaining", () => {
  const credits = parseCredits({
    credits: {
      monthlyCredits: 10,
      purchasedCredits: 2.5,
      freeCredits: 1,
    },
    windowLimits: { weekly: { used: 3, cap: 30 } },
  })

  assert.ok(credits)
  assert.equal(credits.monthlyCredits, 10)
  assert.equal(credits.purchasedCredits, 2.5)
  assert.equal(credits.freeCredits, 1)
  assert.equal(credits.remainingCredits, 13.5)
  assert.equal(credits.windowLimits.length, 1)
})

test("parseSubscription parses plan and status", () => {
  const sub = parseSubscription({
    data: { planId: "claude-pro", status: "active", currentPeriodStart: "2026-08-01", currentPeriodEnd: "2026-09-01" },
  })

  assert.ok(sub)
  assert.equal(sub.planId, "claude-pro")
  assert.equal(sub.status, "active")
})

test("parseSummary parses cost, count and tokens", () => {
  assert.deepEqual(
    parseSummary({ totalCost: 12.34, totalCount: 6, totalTokens: 1500 }),
    { totalCost: 12.34, totalCount: 6, totalTokens: 1500 },
  )
  assert.equal(parseSummary({ totalCost: 1 }), null)
})

test("parseWhoami parses login and keyName", () => {
  const who = parseWhoami({
    org: { login: "my-org", id: "org_1" },
    user: { userName: "me", keyName: "personal" },
  })

  assert.ok(who)
  assert.equal(who.login, "my-org")
  assert.equal(who.orgId, "org_1")
  assert.equal(who.keyName, "personal")
})

test("formatQuota renders a readable report", () => {
  const text = formatQuota({
    account: { login: "me", orgId: null, keyName: "personal" },
    credits: {
      monthlyCredits: 10,
      purchasedCredits: 2,
      freeCredits: 0,
      remainingCredits: 12,
      windowLimits: [{ window: "fiveHour", used: 2, cap: 10, resetAt: null }],
    },
    subscription: { planId: "claude-pro", status: "active", currentPeriodStart: null, currentPeriodEnd: null },
    summary: { totalCost: 3, totalCount: 4, totalTokens: 1200 },
  })

  assert.match(text, /Remaining: \$12\.00 of \$15\.00/)
  assert.match(text, /Used: \$3\.00/)
  assert.match(text, /Plan: claude pro \(active\)/)
  assert.match(text, /Usage/)
  assert.match(text, /Usage windows:/)
  assert.match(text, /5-hour: 2\.00 \/ 10\.00 credits \(20% used\)/)
})
