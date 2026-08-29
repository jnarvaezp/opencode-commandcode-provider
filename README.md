# @gururea/opencode-commandcode-provider

An [opencode](https://opencode.ai) plugin that adds the [Command Code](https://commandcode.ai) provider to the interface and its authentication to the `/connect` dialog.

> **Disclaimer:** This is an unofficial, community-maintained integration. It is not affiliated with, endorsed by, or supported by Command Code. You need your own Command Code account, API key, and a plan with Provider API access.

## Install

Add the plugin to your `opencode.json`:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugin": ["@gururea/opencode-commandcode-provider"]
}
```

Or drop `src/index.ts` into `.opencode/plugins/` for local development.

Restart opencode, then:

1. Run `/connect` and select **Command Code**.
2. Choose **Login with Command Code (browser)** (opens your browser and transfers the API key automatically) or **Paste an API key**.
3. Run `/models` and pick a `commandcode/*` model.

## What the plugin does

- **Registers the provider.** The plugin injects a `commandcode` custom provider into the opencode config (`@ai-sdk/openai-compatible`, base URL `https://api.commandcode.ai/provider/v1`).
- **Live model discovery with caching.** The catalog is fetched from the Provider API at every startup. A successful fetch is cached to disk (`~/.cache/opencode/commandcode-models.json`) so the next start is fast and works offline; if both the endpoint and the cache are unavailable, a built-in fallback catalog keeps the provider visible.
- **Adds authentication.** The `/connect` dialog gets two methods via the plugin `auth` hook:
  - **Browser login:** opens `commandcode.ai/studio/auth/cli` and receives the API key through a local callback server (fall back to pasting the key if the transfer fails).
  - **API key:** the standard key-paste dialog.
- **`commandcode_quota` tool / `/commandcode-quota`.** Reports your account usage and quota: remaining and used credits, plan, billing-period usage (cost, requests, tokens), and the 5-hour and weekly usage windows.
- **`commandcode_status` tool / `/commandcode-status`.** Shows plugin diagnostics: catalog source (live/cache/fallback), model count, last fetch time, endpoint, zero-data-retention setting, and version.
- Command Code API keys (`user_...`) do not expire, so they are stored once and reused.

> On startup the plugin installs `commandcode-quota.md` and `commandcode-status.md` into your project's `.opencode/command/` directory, so the commands appear in the TUI autocomplete. Each command uses a shell block that runs a bundled CLI (`node <package>/dist/cli.js …`), so the output is produced deterministically — it does not rely on the model to call a tool.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `COMMAND_CODE_API_KEY` / `COMMANDCODE_API_KEY` | API key used as a fallback when no auth is stored via `/connect` |
| `COMMANDCODE_API_BASE` | Override the provider API base URL (default `https://api.commandcode.ai/provider/v1`) |
| `COMMANDCODE_MODELS_URL` | Override the model catalog URL (default `<api base>/models`) |
| `COMMANDCODE_MODELS_CACHE` | Override the model cache path (default `~/.cache/opencode/commandcode-models.json`) |
| `COMMANDCODE_MODELS_TIMEOUT_MS` | Model catalog fetch timeout (default `10000` ms) |
| `CMD_ZDR=1` / `COMMANDCODE_ZDR=1` | Send the `x-cmd-zdr: 1` zero-data-retention header |

## Scope

Claude models (`claude-*`) are excluded: they are served through Command Code's Anthropic-compatible endpoint, which is outside the OpenAI-compatible scope of this MVP.

## Development

```sh
npm install
npm test          # unit + integration tests
npm run typecheck
npm run build     # emits dist/index.js + dist/index.d.ts via tsup
```

## License

MIT