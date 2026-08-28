/**
 * Shared small helpers for the Command Code plugin.
 */

/**
 * Remove common terminal paste wrappers/control chars and surrounding whitespace.
 * The Command Code Studio shows an API key that users commonly paste with
 * bracketed-paste escape sequences.
 */
/**
 * Race a promise against a timeout. Rejects with a descriptive error when the
 * operation does not settle within `timeoutMs`.
 */
export function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`The operation timed out after ${timeoutMs}ms`)),
      timeoutMs,
    )

    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

export function sanitizeApiKey(input: string): string {
  const esc = String.fromCharCode(27)
  return Array.from(
    input
      .replaceAll(`${esc}[200~`, "")
      .replaceAll(`${esc}[201~`, "")
      .replaceAll("[200~", "")
      .replaceAll("[201~", ""),
  )
    .filter((char) => {
      const code = char.charCodeAt(0)
      return code > 31 && code !== 127
    })
    .join("")
    .trim()
}
