import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { extract as tarExtract } from "tar";
import type {
  BackendHealthStatus,
  PythonHypothesisResult,
  PythonInitStatus,
  PythonInterpreterSource,
} from "./src/types/hypothesis.ts";

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PYTHON_BACKEND_DIR = path.resolve(__dirname, "python_backend");
const PYTHON_SCRIPT_PATH = path.join(PYTHON_BACKEND_DIR, "agent_adapter.py");
const ENGINE_REQUIREMENTS_PATH = path.join(
  PYTHON_BACKEND_DIR,
  "requirements-engine.txt"
);
const LOCAL_VENV_DIR = path.join(__dirname, ".python_venv");
const TMP_VENV_DIR = path.join(os.tmpdir(), "agent_hypo_venv");
const LOCAL_STANDALONE_DIR = path.join(__dirname, ".python_runtime");
const TMP_STANDALONE_DIR = path.join(os.tmpdir(), "agent_hypo_python");

const STANDALONE_PINNED_TAG = "20261201";
const STANDALONE_PINNED_VERSION = "3.11.18";

interface LocalRuntimeState {
  status: PythonInitStatus;
  statusLabel: string;
  statusDetail?: string;
  pythonSource: PythonInterpreterSource | null;
  searchedLocations: string[];
  pythonAvailable: boolean;
  pythonVersion: string | null;
  numpyAvailable: boolean;
  numpyVersion: string | null;
  scipyAvailable: boolean;
  scipyVersion: string | null;
  pythonExecutable: string | null;
  venvPath: string | null;
  error?: string;
  hasAttemptedAutoInit: boolean;
}

interface AdapterHealthPayload {
  status?: string;
  python_version?: string;
  python_executable?: string;
  numpy_available?: boolean;
  numpy_version?: string;
  scipy_available?: boolean;
  scipy_version?: string;
}

interface BasePythonResolution {
  executable: string;
  version: string;
  source: PythonInterpreterSource;
}

const runtimeState: LocalRuntimeState = {
  status: "initializing",
  statusLabel: "Initializing Python Environment",
  statusDetail: "Checking configured and system Python interpreters…",
  pythonSource: null,
  searchedLocations: [],
  pythonAvailable: false,
  pythonVersion: null,
  numpyAvailable: false,
  numpyVersion: null,
  scipyAvailable: false,
  scipyVersion: null,
  pythonExecutable: null,
  venvPath: null,
  hasAttemptedAutoInit: false,
};

let inFlightInit: Promise<LocalRuntimeState> | null = null;

export function getPythonBackendUrl(): string {
  return (process.env.PYTHON_BACKEND_URL || "").trim().replace(/\/+$/, "");
}

function getVenvPythonPath(venvDir: string): string {
  return process.platform === "win32"
    ? path.join(venvDir, "Scripts", "python.exe")
    : path.join(venvDir, "bin", "python");
}

function getStandalonePythonPath(runtimeDir: string): string {
  return process.platform === "win32"
    ? path.join(runtimeDir, "python", "python.exe")
    : path.join(runtimeDir, "python", "bin", "python3");
}

function isDirWritable(dirPath: string): boolean {
  try {
    fs.accessSync(dirPath, fs.constants.W_OK);
    const probeDir = path.join(dirPath, `.write_probe_${process.pid}_${Date.now()}`);
    fs.mkdirSync(probeDir);
    fs.rmdirSync(probeDir);
    return true;
  } catch {
    return false;
  }
}

function chooseWritableDir(localDir: string, tmpDir: string): string {
  if (fs.existsSync(localDir) && isDirWritable(localDir)) {
    return localDir;
  }
  if (isDirWritable(__dirname)) {
    return localDir;
  }
  return tmpDir;
}

function buildSearchCandidates(): Array<{
  candidate: string;
  source: PythonInterpreterSource;
  requiresFileCheck: boolean;
}> {
  const candidates: Array<{
    candidate: string;
    source: PythonInterpreterSource;
    requiresFileCheck: boolean;
  }> = [];
  const seen = new Set<string>();
  const add = (
    candidate: string,
    source: PythonInterpreterSource,
    requiresFileCheck: boolean
  ) => {
    const trimmed = candidate.trim();
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    candidates.push({ candidate: trimmed, source, requiresFileCheck });
  };

  const configured = (process.env.PYTHON_EXECUTABLE || "").trim();
  if (configured) {
    add(configured, "env_var", path.isAbsolute(configured));
  }

  for (const cmd of ["python3", "python", "python3.12", "python3.11", "python3.10"]) {
    add(cmd, "path", false);
  }

  const standardPaths = [
    "/usr/bin/python3",
    "/usr/local/bin/python3",
    "/bin/python3",
    "/usr/bin/python3.12",
    "/usr/bin/python3.11",
    "/usr/bin/python3.10",
    "/usr/local/bin/python3.12",
    "/usr/local/bin/python3.11",
    "/usr/local/bin/python3.10",
    "/opt/conda/bin/python3",
    "/opt/python/bin/python3",
    "/opt/homebrew/bin/python3",
    path.join(os.homedir(), ".local", "bin", "python3"),
    "/usr/bin/python",
    "/usr/local/bin/python",
  ];
  for (const absPath of standardPaths) {
    add(absPath, "standard_path", true);
  }

  return candidates;
}

async function probePython3Binary(
  candidate: string
): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(
      candidate,
      [
        "-c",
        "import platform, sys; print(f'{sys.version_info.major}|{platform.python_version()}')",
      ],
      { timeout: 5000 }
    );
    const [majorStr, version] = stdout.trim().split("|");
    if (majorStr === "3" && version) {
      return version;
    }
    return null;
  } catch {
    return null;
  }
}

async function findWorkingBasePython(): Promise<{
  resolution: BasePythonResolution | null;
  searchedLocations: string[];
}> {
  const searchedLocations: string[] = [];

  if (process.env.AGENT_HYPO_SKIP_SYSTEM_PYTHON === "1") {
    searchedLocations.push("(system Python scan skipped for fresh-environment verification)");
    return { resolution: null, searchedLocations };
  }

  const candidates = buildSearchCandidates();
  for (const item of candidates) {
    searchedLocations.push(item.candidate);
    if (item.requiresFileCheck && !fs.existsSync(item.candidate)) {
      continue;
    }
    const version = await probePython3Binary(item.candidate);
    if (version) {
      return {
        resolution: {
          executable: item.candidate,
          version,
          source: item.source,
        },
        searchedLocations,
      };
    }
  }

  return { resolution: null, searchedLocations };
}

function getStandaloneTargetTriple(): string | null {
  const arch =
    process.arch === "x64"
      ? "x86_64"
      : process.arch === "arm64"
        ? "aarch64"
        : null;
  if (!arch) return null;

  if (process.platform === "linux") {
    const isMusl =
      fs.existsSync("/lib/ld-musl-x86_64.so.1") ||
      fs.existsSync("/lib/ld-musl-aarch64.so.1");
    return `${arch}-unknown-linux-${isMusl ? "musl" : "gnu"}`;
  }
  if (process.platform === "darwin") {
    return `${arch}-apple-darwin`;
  }
  return null;
}

async function resolveStandaloneDownloadUrl(triple: string): Promise<string> {
  const pinnedAsset = `cpython-${STANDALONE_PINNED_VERSION}+${STANDALONE_PINNED_TAG}-${triple}-install_only.tar.gz`;
  const pinnedUrl = `https://github.com/astral-sh/python-build-standalone/releases/download/${STANDALONE_PINNED_TAG}/${encodeURIComponent(pinnedAsset)}`;

  const headController = new AbortController();
  const headTimer = setTimeout(() => headController.abort(), 15000);
  try {
    const headRes = await fetch(pinnedUrl, {
      method: "HEAD",
      signal: headController.signal,
    });
    if (headRes.ok) {
      return pinnedUrl;
    }
  } catch {
    // Fall back to latest release metadata lookup
  } finally {
    clearTimeout(headTimer);
  }

  const apiController = new AbortController();
  const apiTimer = setTimeout(() => apiController.abort(), 15000);
  try {
    const apiRes = await fetch(
      "https://api.github.com/repos/astral-sh/python-build-standalone/releases/latest",
      {
        headers: { "User-Agent": "agent-hypo-runtime-setup" },
        signal: apiController.signal,
      }
    );
    if (!apiRes.ok) {
      throw new Error(`GitHub release lookup failed (HTTP ${apiRes.status})`);
    }
    const release = (await apiRes.json()) as {
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };
    const pattern = new RegExp(
      `^cpython-3\\.11\\.\\d+\\+\\d+-${triple}-install_only\\.tar\\.gz$`
    );
    const match = release.assets?.find(
      (a) => a.name && pattern.test(a.name) && a.browser_download_url
    );
    if (!match?.browser_download_url) {
      throw new Error(`No standalone Python 3.11 archive available for ${triple}`);
    }
    return match.browser_download_url;
  } finally {
    clearTimeout(apiTimer);
  }
}

async function findOrProvisionStandalonePython(): Promise<BasePythonResolution> {
  const runtimeDirs = [
    process.env.AGENT_HYPO_STANDALONE_DIR?.trim() || "",
    LOCAL_STANDALONE_DIR,
    TMP_STANDALONE_DIR,
  ].filter(Boolean);

  for (const dir of runtimeDirs) {
    const candidate = getStandalonePythonPath(dir);
    if (fs.existsSync(candidate)) {
      const version = await probePython3Binary(candidate);
      if (version) {
        return {
          executable: candidate,
          version,
          source: "standalone_runtime",
        };
      }
    }
  }

  const triple = getStandaloneTargetTriple();
  if (!triple) {
    throw new Error(
      `Portable Python auto-provisioning is not supported on ${process.platform}/${process.arch}.`
    );
  }

  const targetRuntimeDir =
    process.env.AGENT_HYPO_STANDALONE_DIR?.trim() ||
    chooseWritableDir(LOCAL_STANDALONE_DIR, TMP_STANDALONE_DIR);
  fs.mkdirSync(targetRuntimeDir, { recursive: true });

  const archivePath = path.join(
    os.tmpdir(),
    `agent_hypo_python_${process.pid}_${Date.now()}.tar.gz`
  );

  try {
    const downloadUrl = await resolveStandaloneDownloadUrl(triple);
    console.log(
      `[AGENT HYPO][Python] No system Python found. Provisioning standalone Python (${triple}) from ${downloadUrl}...`
    );

    const dlController = new AbortController();
    const dlTimer = setTimeout(() => dlController.abort(), 90000);
    try {
      const res = await fetch(downloadUrl, { signal: dlController.signal });
      if (!res.ok || !res.body) {
        throw new Error(`Download failed (HTTP ${res.status})`);
      }
      const readable = Readable.fromWeb(
        res.body as unknown as import("node:stream/web").ReadableStream<Uint8Array>
      );
      await pipeline(readable, fs.createWriteStream(archivePath));
    } finally {
      clearTimeout(dlTimer);
    }

    await tarExtract({
      file: archivePath,
      cwd: targetRuntimeDir,
    });
  } finally {
    if (fs.existsSync(archivePath)) {
      fs.rmSync(archivePath, { force: true });
    }
  }

  const standalonePython = getStandalonePythonPath(targetRuntimeDir);
  if (!fs.existsSync(standalonePython)) {
    throw new Error(
      `Standalone Python extraction finished without creating ${standalonePython}`
    );
  }

  const version = await probePython3Binary(standalonePython);
  if (!version) {
    throw new Error(
      `Extracted standalone Python binary at ${standalonePython} failed to execute.`
    );
  }

  return {
    executable: standalonePython,
    version,
    source: "standalone_runtime",
  };
}

async function verifyInterpreterHealth(
  pythonExecutable: string
): Promise<AdapterHealthPayload | null> {
  try {
    const { stdout } = await execFileAsync(
      pythonExecutable,
      [PYTHON_SCRIPT_PATH, "--health"],
      { timeout: 10000 }
    );
    const parsed = JSON.parse(stdout) as AdapterHealthPayload;
    if (
      parsed.status === "ok" &&
      parsed.numpy_available === true &&
      parsed.scipy_available === true
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

async function hasPip(pythonExecutable: string): Promise<boolean> {
  try {
    await execFileAsync(pythonExecutable, ["-m", "pip", "--version"], {
      timeout: 5000,
    });
    return true;
  } catch {
    return false;
  }
}

async function createIsolatedVenv(
  basePython: string,
  venvDir: string
): Promise<string> {
  const venvPython = getVenvPythonPath(venvDir);

  if (fs.existsSync(venvPython)) {
    try {
      await execFileAsync(venvPython, ["--version"], { timeout: 5000 });
      return venvPython;
    } catch {
      fs.rmSync(venvDir, { recursive: true, force: true });
    }
  }

  try {
    await execFileAsync(basePython, ["-m", "venv", venvDir], {
      timeout: 30000,
    });
    if (fs.existsSync(venvPython)) {
      return venvPython;
    }
  } catch {
    fs.rmSync(venvDir, { recursive: true, force: true });
  }

  await execFileAsync(basePython, ["-m", "venv", "--without-pip", venvDir], {
    timeout: 30000,
  });

  if (!fs.existsSync(venvPython)) {
    throw new Error(
      `Virtual environment creation succeeded without creating interpreter at ${venvPython}`
    );
  }

  return venvPython;
}

async function ensurePipInVenv(venvPython: string): Promise<void> {
  if (await hasPip(venvPython)) {
    return;
  }

  const getPipPath = path.join(
    os.tmpdir(),
    `agent_hypo_get_pip_${process.pid}_${Date.now()}.py`
  );
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);

  try {
    const res = await fetch("https://bootstrap.pypa.io/get-pip.py", {
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Failed to download get-pip.py (HTTP ${res.status})`);
    }
    const scriptText = await res.text();
    fs.writeFileSync(getPipPath, scriptText, "utf8");

    await execFileAsync(
      venvPython,
      [getPipPath, "--no-cache-dir", "--no-warn-script-location"],
      {
        timeout: 120000,
        maxBuffer: 10 * 1024 * 1024,
      }
    );
  } finally {
    clearTimeout(timer);
    if (fs.existsSync(getPipPath)) {
      fs.rmSync(getPipPath, { force: true });
    }
  }

  if (!(await hasPip(venvPython))) {
    throw new Error(
      "pip bootstrap completed, but `python -m pip` is still unavailable."
    );
  }
}

async function installEngineDependencies(venvPython: string): Promise<void> {
  if (!fs.existsSync(ENGINE_REQUIREMENTS_PATH)) {
    throw new Error(`Missing requirements file: ${ENGINE_REQUIREMENTS_PATH}`);
  }

  await execFileAsync(
    venvPython,
    [
      "-m",
      "pip",
      "install",
      "--no-cache-dir",
      "--prefer-binary",
      "--disable-pip-version-check",
      "-r",
      ENGINE_REQUIREMENTS_PATH,
    ],
    {
      timeout: 180000,
      maxBuffer: 15 * 1024 * 1024,
    }
  );
}

function setStateInitializing(detail?: string) {
  runtimeState.status = "initializing";
  runtimeState.statusLabel = "Initializing Python Environment";
  runtimeState.statusDetail = detail;
  runtimeState.error = undefined;
}

function setStateInstalling(detail?: string) {
  runtimeState.status = "installing";
  runtimeState.statusLabel = "Installing Dependencies";
  runtimeState.statusDetail = detail;
  runtimeState.error = undefined;
}

function setStateReady(params: {
  pythonVersion: string;
  numpyVersion: string | null;
  scipyVersion: string | null;
  pythonExecutable: string;
  venvPath: string | null;
  pythonSource: PythonInterpreterSource;
  statusDetail: string;
}) {
  runtimeState.status = "ready";
  runtimeState.statusLabel = "Python + SciPy Ready";
  runtimeState.statusDetail = params.statusDetail;
  runtimeState.pythonSource = params.pythonSource;
  runtimeState.pythonAvailable = true;
  runtimeState.pythonVersion = params.pythonVersion;
  runtimeState.numpyAvailable = true;
  runtimeState.numpyVersion = params.numpyVersion;
  runtimeState.scipyAvailable = true;
  runtimeState.scipyVersion = params.scipyVersion;
  runtimeState.pythonExecutable = params.pythonExecutable;
  runtimeState.venvPath = params.venvPath;
  runtimeState.error = undefined;
}

function setStateUnavailable(errorMsg: string, detail?: string) {
  runtimeState.status = "unavailable";
  runtimeState.statusLabel = "Python Engine Unavailable";
  runtimeState.statusDetail = detail;
  runtimeState.numpyAvailable = false;
  runtimeState.numpyVersion = null;
  runtimeState.scipyAvailable = false;
  runtimeState.scipyVersion = null;
  runtimeState.error = errorMsg;
}

function resolveVenvTargetDir(): string {
  const override = (process.env.AGENT_HYPO_VENV_DIR || "").trim();
  if (override) return override;
  return chooseWritableDir(LOCAL_VENV_DIR, TMP_VENV_DIR);
}

async function performLocalInitialization(): Promise<LocalRuntimeState> {
  runtimeState.hasAttemptedAutoInit = true;
  setStateInitializing("Checking existing isolated Python environments…");

  try {
    // 1. Check if an existing isolated venv already passes the genuine health check (no reinstall!)
    const candidateVenvs = Array.from(
      new Set(
        [
          (process.env.AGENT_HYPO_VENV_DIR || "").trim(),
          LOCAL_VENV_DIR,
          TMP_VENV_DIR,
        ].filter(Boolean)
      )
    );

    if (process.env.AGENT_HYPO_SKIP_SYSTEM_PYTHON !== "1") {
      for (const candidateVenv of candidateVenvs) {
        const candidatePy = getVenvPythonPath(candidateVenv);
        if (fs.existsSync(candidatePy)) {
          const health = await verifyInterpreterHealth(candidatePy);
          if (health) {
            const usesStandalone =
              fs.existsSync(LOCAL_STANDALONE_DIR) ||
              fs.existsSync(TMP_STANDALONE_DIR);
            console.log(
              `[AGENT HYPO][Python] Reusing verified isolated environment at ${candidatePy} (NumPy ${health.numpy_version}, SciPy ${health.scipy_version})`
            );
            setStateReady({
              pythonVersion: health.python_version || "3.x",
              numpyVersion: health.numpy_version ?? null,
              scipyVersion: health.scipy_version ?? null,
              pythonExecutable: health.python_executable || candidatePy,
              venvPath: candidateVenv,
              pythonSource: usesStandalone ? "standalone_runtime" : "standard_path",
              statusDetail: `Verified isolated environment (${candidateVenv})`,
            });
            return { ...runtimeState };
          }
        }
      }
    }

    // 2. Locate preinstalled Python 3 via PYTHON_EXECUTABLE, PATH, or standard absolute paths
    setStateInitializing("Searching PYTHON_EXECUTABLE, PATH, and standard Python locations…");
    const searchResult = await findWorkingBasePython();
    runtimeState.searchedLocations = searchResult.searchedLocations;
    let basePython = searchResult.resolution;

    // 3. If no system Python interpreter was found anywhere, provision portable standalone Python
    if (!basePython) {
      setStateInstalling(
        "No preinstalled Python 3 found; downloading portable standalone Python 3.11 runtime…"
      );
      try {
        basePython = await findOrProvisionStandalonePython();
      } catch (provisionErr) {
        const reason =
          provisionErr instanceof Error
            ? provisionErr.message
            : String(provisionErr);
        const configuredEnv = (process.env.PYTHON_EXECUTABLE || "").trim();
        const envHint = configuredEnv
          ? ` (configured PYTHON_EXECUTABLE="${configuredEnv}" was not executable)`
          : "";
        setStateUnavailable(
          `Python 3 interpreter could not be found in PYTHON_EXECUTABLE, PATH, or standard locations${envHint}, and portable Python provisioning failed (${reason}). Deploy python_backend/main.py externally and set PYTHON_BACKEND_URL.`,
          "Python 3 interpreter missing and portable provisioning failed"
        );
        return { ...runtimeState };
      }
    }

    runtimeState.pythonAvailable = true;
    runtimeState.pythonVersion = basePython.version;
    runtimeState.pythonSource = basePython.source;

    // 4. Check if base Python already includes verified NumPy + SciPy
    if (basePython.source !== "standalone_runtime") {
      const baseHealth = await verifyInterpreterHealth(basePython.executable);
      if (baseHealth) {
        console.log(
          `[AGENT HYPO][Python] Verified Python ${baseHealth.python_version} (${basePython.source}: ${basePython.executable}) with NumPy ${baseHealth.numpy_version} & SciPy ${baseHealth.scipy_version}`
        );
        setStateReady({
          pythonVersion: baseHealth.python_version || basePython.version,
          numpyVersion: baseHealth.numpy_version ?? null,
          scipyVersion: baseHealth.scipy_version ?? null,
          pythonExecutable: baseHealth.python_executable || basePython.executable,
          venvPath: null,
          pythonSource: basePython.source,
          statusDetail: `Using Python ${baseHealth.python_version} (${basePython.source})`,
        });
        return { ...runtimeState };
      }
    }

    // 5. Missing dependencies -> create isolated virtual environment & install NumPy + SciPy
    const targetVenvDir = resolveVenvTargetDir();
    setStateInstalling(
      `Creating isolated environment and installing NumPy + SciPy with ${basePython.executable}…`
    );
    console.log(
      `[AGENT HYPO][Python] Installing NumPy + SciPy in isolated venv ${targetVenvDir} using ${basePython.executable} (${basePython.source})...`
    );
    const venvPython = await createIsolatedVenv(
      basePython.executable,
      targetVenvDir
    );
    runtimeState.venvPath = targetVenvDir;
    runtimeState.pythonExecutable = venvPython;

    await ensurePipInVenv(venvPython);
    await installEngineDependencies(venvPython);

    // 6. Genuine verification using the exact same interpreter before marking ready
    setStateInitializing("Verifying NumPy, SciPy, and hyp_test_tool3_agent_v2 imports…");
    const verified = await verifyInterpreterHealth(venvPython);
    if (!verified) {
      setStateUnavailable(
        "Dependencies installed, but importing NumPy/SciPy in the Python health check failed.",
        "Health verification failed after installation"
      );
      return { ...runtimeState };
    }

    const detailPrefix =
      basePython.source === "standalone_runtime"
        ? `Provisioned portable Python ${verified.python_version}`
        : `Isolated Python ${verified.python_version} (${basePython.source})`;
    console.log(
      `[AGENT HYPO][Python] Isolated environment verified: ${verified.python_executable} (Python ${verified.python_version}, NumPy ${verified.numpy_version}, SciPy ${verified.scipy_version})`
    );
    setStateReady({
      pythonVersion: verified.python_version || basePython.version,
      numpyVersion: verified.numpy_version ?? null,
      scipyVersion: verified.scipy_version ?? null,
      pythonExecutable: verified.python_executable || venvPython,
      venvPath: targetVenvDir,
      pythonSource: basePython.source,
      statusDetail: `${detailPrefix} · NumPy ${verified.numpy_version} · SciPy ${verified.scipy_version}`,
    });
    return { ...runtimeState };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const shortMsg = rawMsg.split("\n")[0]?.trim() || "Unknown setup error";
    console.error("[AGENT HYPO][Python Setup Error]", rawMsg);
    setStateUnavailable(
      `Automatic Python dependency installation failed (${shortMsg}). Click Retry Setup or configure PYTHON_BACKEND_URL with the external FastAPI backend.`,
      "Dependency installation failed"
    );
    return { ...runtimeState };
  } finally {
    inFlightInit = null;
  }
}

export function initPythonEnvironmentOnStartup(): Promise<LocalRuntimeState> {
  if (getPythonBackendUrl()) {
    return Promise.resolve({ ...runtimeState });
  }
  if (runtimeState.status === "ready" && runtimeState.pythonExecutable) {
    return Promise.resolve({ ...runtimeState });
  }
  if (inFlightInit) {
    return inFlightInit;
  }
  if (runtimeState.hasAttemptedAutoInit && runtimeState.status === "unavailable") {
    return Promise.resolve({ ...runtimeState });
  }
  inFlightInit = performLocalInitialization();
  return inFlightInit;
}

export function retryPythonEnvironmentSetup(): Promise<LocalRuntimeState> {
  if (getPythonBackendUrl()) {
    return Promise.resolve({ ...runtimeState });
  }
  if (inFlightInit) {
    return inFlightInit;
  }
  runtimeState.hasAttemptedAutoInit = false;
  inFlightInit = performLocalInitialization();
  return inFlightInit;
}

export async function getPythonRuntimeHealth(): Promise<BackendHealthStatus> {
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY);
  const remoteUrl = getPythonBackendUrl();

  if (remoteUrl) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`${remoteUrl}/health`, {
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) {
        return {
          ok: false,
          geminiConfigured,
          pythonMode: "fastapi_remote",
          pythonStatus: "unavailable",
          statusLabel: "Python Engine Unavailable",
          statusDetail: `FastAPI backend returned HTTP ${res.status}`,
          pythonSource: "fastapi_remote",
          pythonAvailable: false,
          pythonVersion: null,
          numpyAvailable: false,
          numpyVersion: null,
          scipyAvailable: false,
          scipyVersion: null,
          pythonExecutable: null,
          venvPath: null,
          backendEndpointConfigured: true,
          canRetry: true,
          error: `FastAPI backend responded with HTTP ${res.status}`,
        };
      }
      const data = (await res.json()) as {
        python_version?: string;
        numpy_available?: boolean;
        numpy_version?: string | null;
        scipy_available?: boolean;
        scipy_version?: string | null;
      };
      const ready = Boolean(data.scipy_available);
      return {
        ok: ready,
        geminiConfigured,
        pythonMode: "fastapi_remote",
        pythonStatus: ready ? "ready" : "unavailable",
        statusLabel: ready
          ? "Python + SciPy Ready"
          : "Python Engine Unavailable",
        statusDetail: ready
          ? `Connected to FastAPI backend (${remoteUrl})`
          : "FastAPI backend reported SciPy is not available",
        pythonSource: "fastapi_remote",
        pythonAvailable: true,
        pythonVersion: data.python_version ?? null,
        numpyAvailable: Boolean(data.numpy_available ?? data.scipy_available),
        numpyVersion: data.numpy_version ?? null,
        scipyAvailable: Boolean(data.scipy_available),
        scipyVersion: data.scipy_version ?? null,
        pythonExecutable: remoteUrl,
        venvPath: null,
        backendEndpointConfigured: true,
        canRetry: !ready,
        error: ready
          ? undefined
          : "FastAPI backend reported SciPy is not available.",
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        geminiConfigured,
        pythonMode: "fastapi_remote",
        pythonStatus: "unavailable",
        statusLabel: "Python Engine Unavailable",
        statusDetail: `Unable to reach FastAPI backend at ${remoteUrl}`,
        pythonSource: "fastapi_remote",
        pythonAvailable: false,
        pythonVersion: null,
        numpyAvailable: false,
        numpyVersion: null,
        scipyAvailable: false,
        scipyVersion: null,
        pythonExecutable: null,
        venvPath: null,
        backendEndpointConfigured: true,
        canRetry: true,
        error: `Cannot reach Python FastAPI backend at ${remoteUrl}: ${message}`,
      };
    }
  }

  if (!runtimeState.hasAttemptedAutoInit && !inFlightInit) {
    void initPythonEnvironmentOnStartup();
  }

  return {
    ok: runtimeState.status === "ready",
    geminiConfigured,
    pythonMode: "local_python_cli",
    pythonStatus: runtimeState.status,
    statusLabel: runtimeState.statusLabel,
    statusDetail: runtimeState.statusDetail,
    pythonSource: runtimeState.pythonSource,
    searchedLocations: runtimeState.searchedLocations,
    pythonAvailable: runtimeState.pythonAvailable,
    pythonVersion: runtimeState.pythonVersion,
    numpyAvailable: runtimeState.numpyAvailable,
    numpyVersion: runtimeState.numpyVersion,
    scipyAvailable: runtimeState.scipyAvailable,
    scipyVersion: runtimeState.scipyVersion,
    pythonExecutable: runtimeState.pythonExecutable,
    venvPath: runtimeState.venvPath,
    backendEndpointConfigured: false,
    canRetry: runtimeState.status === "unavailable",
    error: runtimeState.error,
  };
}

export async function executeInitializedPython(
  params: Record<string, unknown>
): Promise<PythonHypothesisResult> {
  const payload = {
    ...params,
    alpha: 0.05,
  };
  const remoteUrl = getPythonBackendUrl();

  if (remoteUrl) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const res = await fetch(`${remoteUrl}/api/hyp-test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) {
        const text = await res.text();
        return {
          status: "error",
          error: `Python FastAPI backend error (HTTP ${res.status}): ${text}`,
        };
      }

      const data = (await res.json()) as PythonHypothesisResult;
      if (data.engine) {
        data.engine.execution_mode = "fastapi_remote";
      }
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        status: "error",
        error: `Failed to connect to Python FastAPI backend (${remoteUrl}): ${message}`,
      };
    }
  }

  if (inFlightInit) {
    await inFlightInit;
  } else if (!runtimeState.hasAttemptedAutoInit) {
    await initPythonEnvironmentOnStartup();
  }

  if (runtimeState.status !== "ready" || !runtimeState.pythonExecutable) {
    return {
      status: "error",
      error:
        runtimeState.error ||
        "Python Engine Unavailable. Please retry Python environment initialization from Engine Status.",
    };
  }

  try {
    const { stdout } = await execFileAsync(
      runtimeState.pythonExecutable,
      [PYTHON_SCRIPT_PATH, "--json", JSON.stringify(payload)],
      { timeout: 15000 }
    );
    const data = JSON.parse(stdout) as PythonHypothesisResult;
    if (data.engine) {
      data.engine.execution_mode = "local_python_cli";
    }
    return data;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      status: "error",
      error: `Python execution error: ${message}`,
    };
  }
}
