# Setup Guide

## 1. Install prerequisites

- Install Node.js 18 or newer.
- Install VOICEVOX and make sure VOICEVOX Engine can run locally.

The default endpoint is:

```text
http://localhost:50021
```

## 2. Clone and install

```powershell
git clone https://github.com/Tenormusica2024/voicevox-cli-notifier.git
cd voicevox-cli-notifier
npm install
```

Optional local command install:

```powershell
npm link
```

## 3. Test without audio

```powershell
npm test
```

Expected output is JSON containing the final message, speaker id, and engine URL.

## 4. Speak a message

```powershell
node .\bin\voicevox-cli-notifier.js --status complete "セットアップ確認です"
```

If you used `npm link`:

```powershell
voicevox-cli-notifier --status complete "セットアップ確認です"
zundamon-speak --status progress "確認中です"
```

## 5. VOICEVOX Engine path

On Windows, the CLI checks this default Engine path:

```text
%LOCALAPPDATA%\Programs\VOICEVOX\vv-engine\run.exe
```

If your Engine is elsewhere, pass it explicitly:

```powershell
voicevox-cli-notifier --engine-path "C:\path\to\run.exe" "テスト"
```

Or set an environment variable:

```powershell
$env:VOICEVOX_ENGINE_PATH = "C:\path\to\run.exe"
```

## Troubleshooting

### Engine is not running

- Start VOICEVOX manually, or
- pass `--engine-path`, or
- set `VOICEVOX_ENGINE_PATH`.

### No audio plays

- Confirm your OS default audio output.
- Confirm VOICEVOX Engine works at `http://localhost:50021/version`.
- Try `--dry-run` first to confirm the CLI parses your message.

### Different speaker

Use `--speaker <id>` or set `VOICEVOX_SPEAKER_ID`.
