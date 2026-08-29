import { fileURLToPath } from "node:url"

/**
 * Absolute path to the CLI executable that backs /commandcode-quota and
 * /commandcode-status. The CLI is emitted next to the plugin entry (dist/cli.js),
 * so its path is derived from this module's own location at runtime.
 *
 * The variable `__dirname` is not available in ESM, hence fileURLToPath.
 */
export function cliPath(): string {
  return fileURLToPath(new URL("./cli.js", import.meta.url))
}
