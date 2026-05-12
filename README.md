# voicevox-cli-notifier

CLI-first VOICEVOX notifier for local AI-agent workflows.

`voicevox-cli-notifier` speaks short status messages through VOICEVOX from any shell, script, or AI-agent workflow. It does **not** require a Claude MCP server or a separate notification server.

![VOICEVOX CLI Notifier workflow with Zundamon voice notification](assets/voicevox-cli-workflow.png)

## What it does

```text
shell / AI agent / script
  -> voicevox-cli-notifier CLI
  -> VOICEVOX Engine HTTP API (localhost:50021)
  -> temporary WAV
  -> OS audio player
```

- CLI-first: call it directly from PowerShell, npm scripts, hooks, Codex, Claude Code, or any local automation.
- MCP-free: no Claude Desktop / Claude Code MCP registration is required.
- Local-first: talks to your local VOICEVOX Engine.
- Auto-start capable: on Windows, it can start VOICEVOX Engine when an executable path is available.
- Safe cleanup: temporary WAV files are removed after playback.

## Requirements

- Node.js 18+
- VOICEVOX Engine
  - default URL: `http://localhost:50021`
  - default speaker: `3` (ずんだもん ノーマル)

## Install

```powershell
git clone https://github.com/Tenormusica2024/voicevox-cli-notifier.git
cd voicevox-cli-notifier
npm install
npm link
```

After `npm link`, these commands are available:

```powershell
voicevox-cli-notifier --status complete "処理が完了しました"
zundamon-speak --status progress "確認中です"
```

Without `npm link`:

```powershell
node .\bin\voicevox-cli-notifier.js --status complete "処理が完了しました"
```

## CLI options

```text
--status <name>       Prefix status: start | progress | complete | error
--speaker <id>        VOICEVOX speaker id (default: 3)
--speed <number>      VOICEVOX speedScale (default: 1.2)
--engine-url <url>    VOICEVOX Engine URL (default: http://localhost:50021)
--engine-path <path>  VOICEVOX Engine executable path for auto-start
--timeout-ms <ms>     VOICEVOX API timeout in milliseconds (default: 5000)
--no-auto-start       Do not start VOICEVOX Engine when it is not running
--keep-engine         Do not stop the engine if this command started it
--dry-run             Parse and print the final message without speaking
-h, --help            Show help
```

Environment variables:

```text
VOICEVOX_ENGINE_URL
VOICEVOX_ENGINE_PATH
VOICEVOX_SPEAKER_ID
```

## Examples

```powershell
# Dry-run without speaking
voicevox-cli-notifier --dry-run --status complete "テスト"

# Use a different speaker
voicevox-cli-notifier --speaker 3 "こんにちは"

# Keep VOICEVOX Engine running after this command starts it
voicevox-cli-notifier --keep-engine "作業を開始します"

# Do not auto-start the engine
voicevox-cli-notifier --no-auto-start "通知テスト"
```

## Why CLI instead of MCP?

For local status notifications, a direct CLI is simpler and more portable than an MCP server:

- fewer moving parts
- no MCP config file dependency
- works outside Claude as well
- easier failure isolation
- easier integration with scripts and agents

## Validation

```powershell
node --check .\bin\voicevox-cli-notifier.js
npm test
```

`npm test` runs the CLI in `--dry-run` mode.

## Credits

- VOICEVOX Engine: <https://voicevox.hiroshiba.jp/>
- VOICEVOX:ずんだもん / Zundamon character guidelines:
  - <https://zunko.jp/guideline.html>
  - <https://voicevox.hiroshiba.jp/term/>
  - <https://zunko.jp/con_ongen_kiyaku.html>

The workflow visual uses Zundamon as a cue for local VOICEVOX voice notifications. Reuse of the character or voice should follow the official guidelines and credit rules above.

## License

MIT
