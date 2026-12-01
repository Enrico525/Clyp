// Processo principal do Clyp: sobe o backend Python, os motores Docker e abre a janela.
const { app, BrowserWindow, protocol, net, dialog } = require("electron");
const { spawn, execFileSync } = require("node:child_process");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { createServer } = require("node:net");

const DEV = !app.isPackaged;
const ROOT = path.resolve(__dirname, "..");
const RES = DEV ? ROOT : process.resourcesPath;
const FRONTEND_DIR = DEV ? path.join(ROOT, "frontend", "out") : path.join(RES, "frontend");

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

let backend = null;

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function startBackend(port) {
  const env = { ...process.env, CLYP_PORT: String(port), CLYP_COMPOSE_FILE: path.join(RES, "docker-compose.yml") };
  if (!DEV) env.CLYP_FFMPEG_PATH = path.join(RES, "ffmpeg", "ffmpeg.exe"); // dev usa o FFmpeg do PATH
  const [cmd, args, cwd] = DEV
    ? ["uv", ["run", "python", "run.py", "--port", String(port)], path.join(ROOT, "backend")]
    : [path.join(RES, "backend", "clyp-backend.exe"), ["--port", String(port)], path.join(RES, "backend")];
  backend = spawn(cmd, args, { cwd, env, windowsHide: true });
  backend.stdout.on("data", (d) => process.stdout.write(`[backend] ${d}`));
  backend.stderr.on("data", (d) => process.stderr.write(`[backend] ${d}`));
  backend.on("exit", (code) => console.log(`[backend] saiu com código ${code}`));
}

async function waitForHealth(base, timeoutMs = 30000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      if ((await fetch(`${base}/api/health`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Backend não respondeu em ${timeoutMs / 1000}s`);
}

function stopBackend() {
  // Síncrono: um taskkill assíncrono morre junto com o Electron antes de rodar.
  // /T derruba também os filhos (uv -> python -> python).
  if (!backend?.pid) return;
  try {
    execFileSync("taskkill", ["/pid", String(backend.pid), "/T", "/F"], { windowsHide: true });
  } catch {}
  backend = null;
}

async function main() {
  protocol.handle("app", (req) => {
    const { pathname } = new URL(req.url);
    let rel = decodeURIComponent(pathname);
    if (rel.endsWith("/")) rel += "index.html";
    const file = path.normalize(path.join(FRONTEND_DIR, rel));
    if (!file.startsWith(FRONTEND_DIR)) return new Response("forbidden", { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });

  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  startBackend(port);
  try {
    await waitForHealth(base);
  } catch (e) {
    dialog.showErrorBox("Clyp", String(e.message));
    app.quit();
    return;
  }

  // Sobe os motores em segundo plano; o dashboard mostra o estado.
  fetch(`${base}/api/engines/up`, { method: "POST" })
    .then((r) => r.json())
    .then((r) => console.log(`[engines] ok=${r.ok}\n${r.output}`))
    .catch((e) => console.error("[engines]", e));

  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 640,
    backgroundColor: "#0b0c0f",
    title: "Clyp",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      additionalArguments: [`--clyp-api=${base}`],
      contextIsolation: true,
      sandbox: true,
    },
  });
  win.loadURL(process.env.CLYP_DEV_URL ?? "app://clyp/");
}

if (!app.requestSingleInstanceLock()) app.quit();
app.whenReady().then(main);
app.on("window-all-closed", () => app.quit());
app.on("before-quit", stopBackend);
