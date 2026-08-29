/**
 * Credential redaction helpers for error and log output.
 *
 * Regexes are built per-call (not shared module-level `RegExp` instances) so
 * no `lastIndex`/state leaks between invocations.
 */

function redactBearer(value: string): string {
  return value.replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]")
}

function redactCredentials(value: string): string {
  return value.replace(
    /\b(?:api[-_ ]?key|apikey|access[-_ ]?token|refresh[-_ ]?token|token|secret|password|authorization)\s*[=:]\s*[^\s,;&)]+/gi,
    (match) => {
      const separatorIndex = match.search(/[=:]/)
      return separatorIndex < 0 ? "[redacted]" : `${match.slice(0, separatorIndex + 1)}[redacted]`
    },
  )
}

function redactUserTokens(value: string): string {
  return value.replace(/\b(?:user|cc)_[A-Za-z0-9_-]{8,}\b/gi, "[redacted]")
}

function redactQuerySecrets(value: string): string {
  return value.replace(
    /([?&](?:api[-_ ]?key|apikey|access_token|refresh_token|token|secret|password)=)[^&#\s]+/gi,
    "$1[redacted]",
  )
}

function redactStandaloneSecrets(value: string): string {
  return value.replace(
    /\b(?:sk|rk|ghp|github_pat|xox[baprs])[-_A-Za-z0-9]{16,}\b|\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    "[redacted]",
  )
}

export function redactCommandCodeErrorText(value: string): string {
  return redactStandaloneSecrets(
    redactQuerySecrets(redactUserTokens(redactCredentials(redactBearer(value)))),
  )
}
