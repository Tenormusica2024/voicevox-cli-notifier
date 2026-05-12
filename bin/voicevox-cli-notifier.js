#!/usr/bin/env node
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";

const DEFAULT_ENGINE_URL = "http://localhost:50021";
const DEFAULT_SPEAKER_ID = 3; // ずんだもん ノーマル
const DEFAULT_SPEED_SCALE = 1.2;
const DEFAULT_TIMEOUT_MS = 5000;

function usage() {
  return `voicevox-cli-notifier

CLI-first VOICEVOX notification tool. It can speak a message from the command line
without registering a Claude MCP server.

Usage:
  voicevox-cli-notifier [options] <message>
  zundamon-speak [options] <message>

Options:
  --status <name>       Prefix status: start | progress | complete | error
  --speaker <id>        VOICEVOX speaker id (default: ${DEFAULT_SPEAKER_ID})
  --speed <number>      VOICEVOX speedScale (default: ${DEFAULT_SPEED_SCALE})
  --engine-url <url>    VOICEVOX Engine URL (default: ${DEFAULT_ENGINE_URL})
  --engine-path <path>  VOICEVOX Engine executable path for auto-start
  --timeout-ms <ms>     VOICEVOX API timeout in milliseconds (default: ${DEFAULT_TIMEOUT_MS})
  --no-auto-start       Do not start VOICEVOX Engine when it is not running
  --keep-engine         Do not stop the engine if this command started it
  --dry-run             Parse and print the final message without speaking
  -h, --help            Show this help

Environment:
  VOICEVOX_ENGINE_URL   Override engine URL
  VOICEVOX_ENGINE_PATH  Engine executable used for auto-start
  VOICEVOX_SPEAKER_ID   Override default speaker id
`;
}

function parseArgs(argv) {
  const options = {
    engineUrl: process.env.VOICEVOX_ENGINE_URL || DEFAULT_ENGINE_URL,
    enginePath: process.env.VOICEVOX_ENGINE_PATH || defaultEnginePath(),
    speakerId: Number(process.env.VOICEVOX_SPEAKER_ID || DEFAULT_SPEAKER_ID),
    speedScale: DEFAULT_SPEED_SCALE,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    autoStart: true,
    keepEngine: false,
    dryRun: false,
    status: "",
    help: false,
    messageParts: [],
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      options.help = true;
    } else if (arg === "--status") {
      options.status = readValue(argv, ++i, arg);
    } else if (arg === "--speaker") {
      options.speakerId = Number(readValue(argv, ++i, arg));
    } else if (arg === "--speed") {
      options.speedScale = Number(readValue(argv, ++i, arg));
    } else if (arg === "--engine-url") {
      options.engineUrl = readValue(argv, ++i, arg);
    } else if (arg === "--engine-path") {
      options.enginePath = readValue(argv, ++i, arg);
    } else if (arg === "--timeout-ms") {
      options.timeoutMs = Number(readValue(argv, ++i, arg));
    } else if (arg === "--no-auto-start") {
      options.autoStart = false;
    } else if (arg === "--keep-engine") {
      options.keepEngine = true;
    } else if (arg === "--dry-run") {
      options.dryRun = true;
    } else {
      options.messageParts.push(arg);
    }
  }

  if (!Number.isFinite(options.speakerId)) {
    throw new Error("--speaker must be a number");
  }
  if (!Number.isFinite(options.speedScale)) {
    throw new Error("--speed must be a number");
  }
  if (!Number.isFinite(options.timeoutMs) || options.timeoutMs <= 0) {
    throw new Error("--timeout-ms must be a positive number");
  }

  return options;
}

function readValue(argv, index, flag) {
  if (index >= argv.length || argv[index].startsWith("--")) {
    throw new Error(`${flag} requires a value`);
  }
  return argv[index];
}

function defaultEnginePath() {
  if (process.platform !== "win32") {
    return "";
  }
  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData) {
    return "";
  }
  return path.join(localAppData, "Programs", "VOICEVOX", "vv-engine", "run.exe");
}

function withStatusPrefix(message, status) {
  const prefixes = {
    start: "開始します。",
    progress: "実行中です。",
    complete: "完了しました。",
    error: "エラーが発生しました。",
  };
  return `${prefixes[status] || ""}${message}`;
}

function engineVersionUrl(engineUrl) {
  return new URL("/version", engineUrl);
}

async function isEngineRunning(engineUrl, timeoutMs) {
  try {
    const response = await httpRequest(engineVersionUrl(engineUrl), { method: "GET", timeoutMs });
    return response.statusCode >= 200 && response.statusCode < 300;
  } catch {
    return false;
  }
}

async function ensureEngine(options) {
  if (await isEngineRunning(options.engineUrl, 2000)) {
    return { started: false, process: null };
  }
  if (!options.autoStart) {
    throw new Error(`VOICEVOX Engine is not running at ${options.engineUrl}`);
  }
  if (!options.enginePath || !fs.existsSync(options.enginePath)) {
    throw new Error(
      `VOICEVOX Engine is not running and engine executable was not found. ` +
      `Set VOICEVOX_ENGINE_PATH or pass --engine-path.`
    );
  }

  const child = spawn(options.enginePath, [], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  child.unref();

  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (await isEngineRunning(options.engineUrl, 1000)) {
      return { started: true, process: child };
    }
    await sleep(500);
  }
  throw new Error("VOICEVOX Engine auto-start timed out after 30 seconds");
}

function stopStartedEngine(startState) {
  if (!startState?.started || !startState.process?.pid) {
    return;
  }
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/F", "/T", "/PID", String(startState.process.pid)], {
      stdio: "ignore",
      windowsHide: true,
    });
    return;
  }
  try {
    process.kill(-startState.process.pid, "SIGTERM");
  } catch {
    try { process.kill(startState.process.pid, "SIGTERM"); } catch {}
  }
}

async function synthesize(engineUrl, text, speakerId, speedScale, timeoutMs) {
  const audioQueryUrl = new URL("/audio_query", engineUrl);
  audioQueryUrl.searchParams.set("text", text);
  audioQueryUrl.searchParams.set("speaker", String(speakerId));

  const queryResponse = await httpRequest(audioQueryUrl, { method: "POST", timeoutMs });
  assertOk(queryResponse, "audio_query");
  const audioQuery = JSON.parse(queryResponse.body.toString("utf8"));
  audioQuery.speedScale = speedScale;

  const synthesisUrl = new URL("/synthesis", engineUrl);
  synthesisUrl.searchParams.set("speaker", String(speakerId));
  const synthesisResponse = await httpRequest(synthesisUrl, {
    method: "POST",
    timeoutMs,
    headers: { "Content-Type": "application/json" },
    body: Buffer.from(JSON.stringify(audioQuery), "utf8"),
  });
  assertOk(synthesisResponse, "synthesis");
  return synthesisResponse.body;
}

function assertOk(response, label) {
  if (response.statusCode < 200 || response.statusCode >= 300) {
    throw new Error(`${label} failed: HTTP ${response.statusCode} ${response.body.toString("utf8").slice(0, 200)}`);
  }
}

function httpRequest(url, { method = "GET", headers = {}, body = null, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(url, { method, headers, timeout: timeoutMs }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve({ statusCode: res.statusCode || 0, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy(new Error(`HTTP request timed out after ${timeoutMs}ms: ${url}`));
    });
    if (body) {
      req.write(body);
    }
    req.end();
  });
}

async function playAudio(audioBuffer) {
  const tempFile = path.join(os.tmpdir(), `voicevox_cli_${Date.now()}.wav`);
  fs.writeFileSync(tempFile, audioBuffer);
  try {
    if (process.platform === "win32") {
      const escaped = tempFile.replace(/'/g, "''");
      await runCommand("powershell", [
        "-NoProfile",
        "-WindowStyle",
        "Hidden",
        "-Command",
        `$player = New-Object System.Media.SoundPlayer; $player.SoundLocation = '${escaped}'; $player.PlaySync()`,
      ]);
    } else if (process.platform === "darwin") {
      await runCommand("afplay", [tempFile]);
    } else {
      await runCommand("aplay", [tempFile]);
    }
  } finally {
    try { fs.unlinkSync(tempFile); } catch {}
  }
}

function runCommand(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "ignore", windowsHide: true });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${command} exited with code ${code}`));
      }
    });
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(usage());
    return;
  }

  const rawMessage = options.messageParts.join(" ").trim();
  if (!rawMessage) {
    throw new Error("message is required. Use --help for usage.");
  }
  const message = withStatusPrefix(rawMessage.slice(0, 200), options.status);

  if (options.dryRun) {
    console.log(JSON.stringify({ message, speakerId: options.speakerId, engineUrl: options.engineUrl }, null, 2));
    return;
  }

  let startState = null;
  try {
    startState = await ensureEngine(options);
    const audio = await synthesize(options.engineUrl, message, options.speakerId, options.speedScale, options.timeoutMs);
    await playAudio(audio);
  } finally {
    if (!options.keepEngine) {
      stopStartedEngine(startState);
    }
  }
}

main().catch((error) => {
  console.error(`voicevox-cli-notifier: ${error.message}`);
  process.exit(1);
});
