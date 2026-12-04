import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type {
  BackendHealthStatus,
  PythonHypothesisResult,
  PythonInitStatus,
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

interface LocalRuntimeState {
  status: PythonInitStatus;
  statusLabel: string;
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

const runtimeState: LocalRuntimeState = {
  status: "initializing",
  statusLabel: "Initializing Python Environment",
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

function isDirWritable(dirPath: string): boolean {
  try {
    fs.accessSync(dirPath, fs.constants.W_OK);
    const probeDir = path.join(dirPath, `.write_probe_${process.pid}`);
    fs.mkdirSync(probeDir);
    fs.rmdirSync(probeDir);
    return true;
  } catch {
    return false;
  }
}

function chooseWritableVenvDir(): string {
  if (fs.existsSync(LOCAL_VENV_DIR) && isDirWritable(LOCAL_VENV_DIR)) {
    return LOCAL_VENV_DIR;
  }
  if (isDirWritable(__dirname)) {
    return LOCAL_VENV_DIR;
  }
  return TMP_VENV_DIR;
}

function resolveBasePythonCandidates(): string[] {
  const candidates: string[] = [];
  const configured = (process.env.PYTHON_EXECUTABLE || "").trim();
  if (configured) candidates.push(configured);
  candidates.push("python3", "python");
  return Array.from(new Set(candidates));
}

async function findWorkingBasePython(): Promise<{
  executable: string;
  version: string;
} | null> {
  for (const candidate of resolveBasePythonCandidates()) {
    try {
      const { stdout } = await execFileAsync(
        candidate,
        ["-c", "import platform, sys; print(platform.python_version())"],
        { timeout: 5000 }
      );
      const version = stdout.trim();
      if (version) {
        return { executable: candidate, version };
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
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

  // If venv python already exists and runs, reuse it.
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
    // Debian/Ubuntu containers often lack python3-venv/ensurepip; clean partial dir and fall back to --without-pip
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
      throw new Error(
        `Failed to download get-pip.py (HTTP ${res.status})`
      );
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
    throw new Error("pip bootstrap completed, but `python -m pip` is still unavailable.");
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

function setStateInitializing(message?: string) {
  runtimeState.status = "initializing";
  runtimeState.statusLabel = "Initializing Python Environment";
  runtimeState.error = message;
}

function setStateInstalling() {
  runtimeState.status = "installing";
  runtimeState.statusLabel = "Installing Dependencies";
  runtimeState.error = undefined;
}

function setStateReady(params: {
  pythonVersion: string;
  numpyVersion: string | null;
  scipyVersion: string | null;
  pythonExecutable: string;
  venvPath: string | null;
}) {
  runtimeState.status = "ready";
  runtimeState.statusLabel = "Python + SciPy Ready";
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

function setStateUnavailable(errorMsg: string) {
  runtimeState.status = "unavailable";
  runtimeState.statusLabel = "Python Engine Unavailable";
  runtimeState.numpyAvailable = false;
  runtimeState.numpyVersion = null;
  runtimeState.scipyAvailable = false;
  runtimeState.scipyVersion = null;
  runtimeState.error = errorMsg;
}

async function performLocalInitialization(): Promise<LocalRuntimeState> {
  runtimeState.hasAttemptedAutoInit = true;
  setStateInitializing();

  try {
    // 1. Check if an existing isolated venv already passes the genuine health check (no reinstall!)
    for (const candidateVenv of [LOCAL_VENV_DIR, TMP_VENV_DIR]) {
      const candidatePy = getVenvPythonPath(candidateVenv);
      if (fs.existsSync(candidatePy)) {
        const health = await verifyInterpreterHealth(candidatePy);
        if (health) {
          console.log(
            `[AGENT HYPO][Python] Reusing verified isolated environment at ${candidatePy} (NumPy ${health.numpy_version}, SciPy ${health.scipy_version})`
          );
          setStateReady({
            pythonVersion: health.python_version || "3.x",
            numpyVersion: health.numpy_version ?? null,
            scipyVersion: health.scipy_version ?? null,
            pythonExecutable: health.python_executable || candidatePy,
            venvPath: candidateVenv,
          });
          return { ...runtimeState };
        }
      }
    }

    // 2. Locate base Python 3 interpreter
    const basePython = await findWorkingBasePython();
    if (!basePython) {
      setStateUnavailable(
        "Python 3 interpreter could not be found in this runtime environment."
      );
      return { ...runtimeState };
    }
    runtimeState.pythonAvailable = true;
    runtimeState.pythonVersion = basePython.version;

    // 3. Check if base Python already includes verified NumPy + SciPy
    const baseHealth = await verifyInterpreterHealth(basePython.executable);
    if (baseHealth) {
      console.log(
        `[AGENT HYPO][Python] Verified system Python ${baseHealth.python_version} with NumPy ${baseHealth.numpy_version} & SciPy ${baseHealth.scipy_version}`
      );
      setStateReady({
        pythonVersion: baseHealth.python_version || basePython.version,
        numpyVersion: baseHealth.numpy_version ?? null,
        scipyVersion: baseHealth.scipy_version ?? null,
        pythonExecutable: baseHealth.python_executable || basePython.executable,
        venvPath: null,
      });
      return { ...runtimeState };
    }

    // 4. Missing dependencies -> create isolated virtual environment & install NumPy + SciPy
    const targetVenvDir = chooseWritableVenvDir();
    console.log(
      `[AGENT HYPO][Python] NumPy/SciPy missing on ${basePython.executable}. Creating isolated environment at ${targetVenvDir}...`
    );
    const venvPython = await createIsolatedVenv(
      basePython.executable,
      targetVenvDir
    );
    runtimeState.venvPath = targetVenvDir;
    runtimeState.pythonExecutable = venvPython;

    setStateInstalling();
    console.log(
      `[AGENT HYPO][Python] Bootstrapping pip and installing NumPy + SciPy into ${venvPython}...`
    );
    await ensurePipInVenv(venvPython);
    await installEngineDependencies(venvPython);

    // 5. Genuine verification using the exact same interpreter before marking ready
    setStateInitializing();
    const verified = await verifyInterpreterHealth(venvPython);
    if (!verified) {
      setStateUnavailable(
        "Dependencies installed, but importing NumPy/SciPy in the Python health check failed."
      );
      return { ...runtimeState };
    }

    console.log(
      `[AGENT HYPO][Python] Isolated environment verified: ${verified.python_executable} (Python ${verified.python_version}, NumPy ${verified.numpy_version}, SciPy ${verified.scipy_version})`
    );
    setStateReady({
      pythonVersion: verified.python_version || basePython.version,
      numpyVersion: verified.numpy_version ?? null,
      scipyVersion: verified.scipy_version ?? null,
      pythonExecutable: verified.python_executable || venvPython,
      venvPath: targetVenvDir,
    });
    return { ...runtimeState };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const shortMsg = rawMsg.split("\n")[0]?.trim() || "Unknown setup error";
    console.error("[AGENT HYPO][Python Setup Error]", rawMsg);
    setStateUnavailable(
      `Automatic Python dependency installation failed (${shortMsg}). Use Retry Setup or configure PYTHON_BACKEND_URL with the FastAPI backend.`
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

  // Trigger startup check once if not yet initiated
  if (!runtimeState.hasAttemptedAutoInit && !inFlightInit) {
    void initPythonEnvironmentOnStartup();
  }

  return {
    ok: runtimeState.status === "ready",
    geminiConfigured,
    pythonMode: "local_python_cli",
    pythonStatus: runtimeState.status,
    statusLabel: runtimeState.statusLabel,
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
