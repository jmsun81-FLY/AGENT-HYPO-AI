export type TestDirection = "right-tailed" | "left-tailed" | "two-tailed";

export type NullDirectionOption = "le" | "ge";

export interface HypothesisTestInputs {
  variable_name: string;
  variable_description: string;
  sample_size: number | string;
  sample_mean: number | string;
  hypothesized_mean: number | string;
  pop_std_known: boolean;
  std_dev: number | string;
  test_direction: TestDirection;
  alpha: number;
}

export type PythonInitStatus =
  | "initializing"
  | "installing"
  | "ready"
  | "unavailable";

export interface PythonEngineMetadata {
  python_version: string;
  python_executable?: string;
  numpy_available?: boolean;
  numpy_version?: string | null;
  scipy_available: boolean;
  scipy_version: string | null;
  calculation_backend: string;
  execution_mode?: "fastapi_remote" | "local_python_cli";
}

export interface DistributionChartPoint {
  x: number;
  y: number;
}

export interface DistributionChartData {
  distribution_name: string;
  is_z: boolean;
  degrees_of_freedom: number | null;
  test_type: "left" | "right" | "two";
  alpha: number;
  x_min: number;
  x_max: number;
  max_pdf: number;
  test_statistic: number;
  stat_pdf: number | null;
  is_off_scale: boolean;
  off_scale_side: "left" | "right" | null;
  critical_values: number[];
  critical_labels: string[];
  curve_points: DistributionChartPoint[];
  rejection_regions: DistributionChartPoint[][];
}

export interface PythonHypothesisResult {
  status: "success" | "error";
  error?: string;
  inputs?: {
    variable_name: string;
    variable_description: string;
    sample_size: number;
    sample_mean: number;
    hypothesized_mean: number;
    pop_std_known: boolean;
    std_dev: number;
    test_direction: TestDirection;
    alpha: number;
  };
  test_type?: "One-Sample Z-Test" | "One-Sample T-Test";
  test_direction?: TestDirection;
  tail_label?: string;
  hypotheses?: {
    null_symbolic: string;
    alternative_symbolic: string;
    null_text: string;
    alternative_text: string;
  };
  sample_info?: {
    variable_name: string;
    variable_description: string;
    sample_size: number;
    sample_mean: number;
    hypothesized_mean: number;
    pop_std_known: boolean;
    sd_label: string;
    std_dev: number;
  };
  statistics?: {
    standard_error: number;
    statistic_label: string;
    statistic_symbol: string;
    test_statistic: number;
    degrees_of_freedom: number | null;
    alpha: number;
    p_values: {
      left_tailed: number;
      right_tailed: number;
      two_tailed: number;
      selected: number;
    };
    critical_values: {
      alpha_0_05: {
        left: number;
        right: number;
      };
      alpha_0_025: {
        left: number;
        right: number;
      };
      active_rejection_rule: string;
      active_critical_values: number[];
    };
  };
  outcomes?: {
    reject_null: boolean;
    technical_outcome: string;
    practical_outcome: string;
  };
  chart_data?: DistributionChartData;
  engine?: PythonEngineMetadata;
}

export type PythonInterpreterSource =
  | "env_var"
  | "path"
  | "standard_path"
  | "standalone_runtime"
  | "fastapi_remote";

export type GeminiRuntimeStatus = "configured" | "missing_key" | "error";

export interface BackendHealthStatus {
  ok: boolean;
  geminiConfigured: boolean;
  geminiStatus?: GeminiRuntimeStatus;
  geminiStatusLabel?: string;
  lastGeminiError?: string | null;
  lastGeminiErrorCode?: string | null;
  primaryGeminiModel?: string;
  fallbackGeminiModel?: string;
  pythonMode: "fastapi_remote" | "local_python_cli";
  pythonStatus: PythonInitStatus;
  statusLabel: string;
  statusDetail?: string;
  pythonSource?: PythonInterpreterSource | null;
  searchedLocations?: string[];
  pythonAvailable: boolean;
  pythonVersion: string | null;
  numpyAvailable: boolean;
  numpyVersion: string | null;
  scipyAvailable: boolean;
  scipyVersion: string | null;
  pythonExecutable: string | null;
  venvPath: string | null;
  backendEndpointConfigured: boolean;
  canRetry?: boolean;
  error?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  handoffTrace?: {
    toolName: string;
    testType?: string;
    direction?: TestDirection;
    status: "executed" | "error";
    scipyAvailable?: boolean;
    modelUsed?: string;
    handoff2Succeeded?: boolean;
  };
}

export type WorkspaceTab = "inputs" | "hypotheses" | "python";

export type ExecutionMode = "none" | "direct_python" | "agentic_handoff";

export type HandoffStage =
  | "idle"
  | "sample_loaded"
  | "gemini_collecting"
  | "direct_python_running"
  | "direct_python_only"
  | "direct_python_with_gemini"
  | "agentic_python_only"
  | "agentic_completed"
  | "python_error"
  | "gemini_error";

export const DEFAULT_SAMPLE_INPUTS: HypothesisTestInputs = {
  variable_name: "Monthly milk consumption",
  variable_description: "Monthly milk consumption per respondent",
  sample_size: 40,
  sample_mean: 4.724,
  hypothesized_mean: 4,
  pop_std_known: false,
  std_dev: 1.579,
  test_direction: "right-tailed",
  alpha: 0.05,
};

export const EMPTY_CUSTOM_INPUTS: HypothesisTestInputs = {
  variable_name: "",
  variable_description: "",
  sample_size: "",
  sample_mean: "",
  hypothesized_mean: "",
  pop_std_known: false,
  std_dev: "",
  test_direction: "right-tailed",
  alpha: 0.05,
};
