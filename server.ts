import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express, { type Request, type Response } from "express";
import {
  GoogleGenAI,
  Type,
  type Content,
  type FunctionDeclaration,
} from "@google/genai";
import type {
  HypothesisTestInputs,
  PythonHypothesisResult,
} from "./src/types/hypothesis.ts";
import {
  executeInitializedPython,
  getPythonRuntimeHealth,
  initPythonEnvironmentOnStartup,
  retryPythonEnvironmentSetup,
} from "./pythonEnvManager.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const PRIMARY_GEMINI_MODEL = "gemini-4-hydrogen";
const FALLBACK_GEMINI_MODEL = "gemini-3.1-flash-lite";
const GEMINI_MODEL_CHAIN = [PRIMARY_GEMINI_MODEL, FALLBACK_GEMINI_MODEL];
const GEMINI_ATTEMPT_TIMEOUT_MS = 25000;

let lastGeminiErrorState: { code: string; message: string } | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function isTransientGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes("503") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("500") ||
    msg.includes("INTERNAL") ||
    msg.includes("GEMINI_TIMEOUT") ||
    msg.includes("ETIMEDOUT") ||
    msg.includes("ECONNRESET") ||
    msg.includes("fetch failed")
  );
}

function formatFriendlyGeminiError(err: unknown): {
  code: string;
  userMessage: string;
  httpStatus: number;
  logMessage: string;
} {
  const logMessage = err instanceof Error ? err.stack || err.message : String(err);
  const raw = err instanceof Error ? err.message : String(err);

  if (raw.includes("GEMINI_API_KEY is not configured")) {
    return {
      code: "missing_key",
      userMessage:
        "Gemini API key is not configured on the server (GEMINI_API_KEY missing). Check Settings > Secrets.",
      httpStatus: 500,
      logMessage,
    };
  }
  if (raw.includes("GEMINI_TIMEOUT") || raw.includes("ETIMEDOUT")) {
    return {
      code: "timeout",
      userMessage:
        "Gemini API request timed out. Direct Python execution remains available in the Inputs tab.",
      httpStatus: 504,
      logMessage,
    };
  }
  if (raw.includes("503") || raw.includes("UNAVAILABLE")) {
    return {
      code: "service_unavailable",
      userMessage:
        "Gemini API is temporarily experiencing high demand (503 UNAVAILABLE). Please try again in a moment.",
      httpStatus: 503,
      logMessage,
    };
  }
  if (raw.includes("429") || raw.includes("RESOURCE_EXHAUSTED")) {
    return {
      code: "rate_limited",
      userMessage:
        "Gemini API quota or rate limit reached (429 RESOURCE_EXHAUSTED). Wait briefly or verify quota/billing in Settings > Secrets.",
      httpStatus: 429,
      logMessage,
    };
  }
  if (
    raw.includes("API_KEY_INVALID") ||
    raw.includes("PERMISSION_DENIED") ||
    raw.includes("403") ||
    raw.includes("401")
  ) {
    return {
      code: "invalid_key",
      userMessage:
        "Gemini API key authorization failed (403/invalid key). Verify GEMINI_API_KEY in Settings > Secrets.",
      httpStatus: 403,
      logMessage,
    };
  }
  if (raw.includes("404") || raw.includes("NOT_FOUND")) {
    return {
      code: "model_not_found",
      userMessage:
        "The configured Gemini model could not be reached (404 NOT_FOUND). Check the runtime model configuration.",
      httpStatus: 502,
      logMessage,
    };
  }
  return {
    code: "upstream_error",
    userMessage:
      "Unable to reach the Gemini API right now. Your Python statistical engine operates independently.",
    httpStatus: 502,
    logMessage,
  };
}

function getGeminiHealthFields(): {
  geminiStatus: "configured" | "missing_key" | "error";
  geminiStatusLabel: string;
  lastGeminiError: string | null;
  lastGeminiErrorCode: string | null;
} {
  if (!process.env.GEMINI_API_KEY) {
    return {
      geminiStatus: "missing_key",
      geminiStatusLabel: "Gemini Key Missing",
      lastGeminiError:
        "GEMINI_API_KEY is not configured in this runtime environment.",
      lastGeminiErrorCode: "missing_key",
    };
  }
  if (lastGeminiErrorState) {
    return {
      geminiStatus: "error",
      geminiStatusLabel:
        lastGeminiErrorState.code === "rate_limited"
          ? "Gemini Rate Limited"
          : lastGeminiErrorState.code === "invalid_key"
            ? "Gemini Auth Error"
            : "Gemini API Error",
      lastGeminiError: lastGeminiErrorState.message,
      lastGeminiErrorCode: lastGeminiErrorState.code,
    };
  }
  return {
    geminiStatus: "configured",
    geminiStatusLabel: "Gemini Ready",
    lastGeminiError: null,
    lastGeminiErrorCode: null,
  };
}

async function generateContentWithTimeout(
  ai: GoogleGenAI,
  model: string,
  params: Omit<Parameters<GoogleGenAI["models"]["generateContent"]>[0], "model">
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const res = await Promise.race([
      ai.models.generateContent({
        ...params,
        model,
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`GEMINI_TIMEOUT after ${GEMINI_ATTEMPT_TIMEOUT_MS}ms`));
        }, GEMINI_ATTEMPT_TIMEOUT_MS);
      }),
    ]);
    lastGeminiErrorState = null;
    return res;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  model: string,
  params: Omit<Parameters<GoogleGenAI["models"]["generateContent"]>[0], "model">,
  maxAttempts = 2
) {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await generateContentWithTimeout(ai, model, params);
    } catch (err) {
      lastErr = err;
      const transient = isTransientGeminiError(err);
      console.warn(
        `[AGENT HYPO][Gemini] model=${model} attempt=${attempt}/${maxAttempts} failed:`,
        err instanceof Error ? err.message : String(err)
      );
      if (!transient || attempt === maxAttempts) {
        throw err;
      }
      const jitterMs = Math.floor(Math.random() * 250);
      const delayMs = 500 * Math.pow(2, attempt - 1) + jitterMs;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastErr;
}

async function generateContentWithRetryAndFallback(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI["models"]["generateContent"]>[0], "model">,
  modelChain: string[] = GEMINI_MODEL_CHAIN
) {
  let lastErr: unknown;
  for (let i = 0; i < modelChain.length; i++) {
    const model = modelChain[i];
    try {
      const response = await generateContentWithRetry(ai, model, params, 2);
      return { response, modelUsed: model };
    } catch (err) {
      lastErr = err;
      if (i < modelChain.length - 1) {
        console.warn(
          `[AGENT HYPO][Gemini] Primary/current model ${model} unavailable after retries; falling back to ${modelChain[i + 1]}.`
        );
      }
    }
  }
  throw lastErr;
}

const runHypothesisTestDeclaration: FunctionDeclaration = {
  name: "run_hypothesis_test",
  description:
    "Execute the deterministic Python statistical engine (hyp_test_tool3_agent_v2.py) for a one-sample Z-test or T-test at alpha = 0.05. Always call this tool whenever inputs are confirmed or any parameter/direction changes.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      variable_name: {
        type: Type.STRING,
        description: "Name of the research variable being tested.",
      },
      variable_description: {
        type: Type.STRING,
        description: "Short contextual description of the research variable.",
      },
      sample_size: {
        type: Type.INTEGER,
        description: "Sample size n (must be >= 2 for T-test, >= 1 for Z-test).",
      },
      sample_mean: {
        type: Type.NUMBER,
        description: "Observed sample mean (x-bar).",
      },
      hypothesized_mean: {
        type: Type.NUMBER,
        description: "Hypothesized population mean (mu_0).",
      },
      pop_std_known: {
        type: Type.BOOLEAN,
        description:
          "True if the population standard deviation (sigma) is known (selects Z-test); False if unknown and sample standard deviation (s) is used (selects T-test).",
      },
      std_dev: {
        type: Type.NUMBER,
        description:
          "Standard deviation value (must be > 0). Population sigma if pop_std_known is true, otherwise sample s.",
      },
      test_direction: {
        type: Type.STRING,
        description:
          "Direction of the hypothesis test: 'right-tailed' (H0: mu <= mu0, Ha: mu > mu0), 'left-tailed' (H0: mu >= mu0, Ha: mu < mu0), or 'two-tailed' (H0: mu = mu0, Ha: mu != mu0).",
      },
    },
    required: [
      "variable_name",
      "variable_description",
      "sample_size",
      "sample_mean",
      "hypothesized_mean",
      "pop_std_known",
      "std_dev",
      "test_direction",
    ],
  },
};

function compactPythonResultForGemini(
  result: PythonHypothesisResult | null
): Record<string, unknown> | null {
  if (!result) return null;
  const clone = { ...(result as unknown as Record<string, unknown>) };
  delete clone.chart_data;
  delete clone.raw_engine_output;
  return clone;
}

function buildSystemInstruction(
  currentInputs: HypothesisTestInputs,
  latestPythonResult: PythonHypothesisResult | null
): string {
  const compactResult = compactPythonResultForGemini(latestPythonResult);
  return [
    "You are AGENT HYPO, a professional One-Sample Hypothesis Testing Assistant.",
    "STRICT SCOPE & BOUNDARIES:",
    "- Focus exclusively on one-sample Z-tests and one-sample T-tests at a fixed significance level of alpha = 0.05.",
    "- Never mention course names, university names, or assignment labels.",
    "- NEVER calculate, estimate, round independently, modify, or fabricate standard error, test statistics, degrees of freedom, p-values, critical values, or hypothesis outcomes yourself.",
    "- ALWAYS delegate every statistical calculation to the `run_hypothesis_test` tool (Handoff 1: Gemini -> Python).",
    "- When `run_hypothesis_test` returns its JSON result (Handoff 2: Python -> Gemini), provide a concise, non-repetitive interpretation anchored strictly to Python's exact values and verdict.",
    "- Do NOT echo or repeat the full input parameter table or list all three tail p-values—those are already shown in the Analytical Workspace.",
    "- Focus your interpretation on three tight points: (1) why the selected Z-test or T-test is appropriate, (2) why H0 is rejected or not rejected (comparing the selected p-value to alpha = 0.05 and citing the test statistic), and (3) what the result means practically in the research context. End with a brief sentence inviting follow-up questions.",
    "- Format ordinary p-values to 6 decimal places (e.g., 0.003119) and use scientific notation (e.g., 9.4123e-11) for extremely small positive p-values instead of writing 0.000000.",
    "- If the user changes any input or asks to test a different tail direction (e.g., switching from right-tailed to left-tailed or two-tailed) or changes population SD known/unknown, you MUST call `run_hypothesis_test` again.",
    "- If the user asks to run the sample test case or confirms running the preloaded test case, immediately call `run_hypothesis_test` using the currently loaded inputs below.",
    "- If inputs are incomplete or ambiguous (especially one-tailed null direction: H0: mu <= mu0 vs H0: mu >= mu0), ask concise, clear clarifying questions before calling the tool.",
    "- If `run_hypothesis_test` returns an error, clearly explain the exact validation or backend error returned by Python and guide the user on what to fix.",
    "",
    "CURRENT WORKSPACE INPUTS:",
    JSON.stringify(currentInputs, null, 2),
    "",
    compactResult
      ? `LATEST VERIFIED PYTHON OUTPUT:\n${JSON.stringify(compactResult, null, 2)}`
      : "LATEST VERIFIED PYTHON OUTPUT: None yet.",
  ].join("\n");
}

function buildInterpretationPrompt(result: PythonHypothesisResult): string {
  const compactResult = compactPythonResultForGemini(result);
  return [
    "Provide a concise, plain-language statistical interpretation (roughly 3 short paragraphs or 3 crisp bullets plus 1 follow-up prompt) of the verified Python hypothesis test output below.",
    "Do NOT repeat the full input parameter table or list unused tail p-values—those are already displayed in the workspace.",
    "Do NOT alter any numeric value, p-value, critical value, degrees of freedom, or decision returned by Python.",
    "Format ordinary p-values to 6 decimal places and use scientific notation for extremely small positive p-values instead of writing 0.000000.",
    "Cover strictly:",
    "1. Test Choice: Why the selected One-Sample Z-Test or T-Test (and tail direction) fits these conditions.",
    "2. Statistical Decision: Why H0 is rejected or not rejected based on the selected p-value vs. alpha = 0.05 and test statistic.",
    "3. Practical Research Meaning: What this implies for the variable in context, followed by a brief invitation for follow-up questions.",
    "",
    "VERIFIED PYTHON OUTPUT JSON:",
    JSON.stringify(compactResult, null, 2),
  ].join("\n");
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  // Begin automatic Python + NumPy + SciPy environment verification/setup at startup (non-blocking)
  void initPythonEnvironmentOnStartup();

  app.get("/api/health", async (_req: Request, res: Response) => {
    const status = await getPythonRuntimeHealth();
    res.json({
      ...status,
      ...getGeminiHealthFields(),
      primaryGeminiModel: PRIMARY_GEMINI_MODEL,
      fallbackGeminiModel: FALLBACK_GEMINI_MODEL,
    });
  });

  app.post("/api/python/retry", async (_req: Request, res: Response) => {
    await retryPythonEnvironmentSetup();
    const status = await getPythonRuntimeHealth();
    res.json({
      ...status,
      ...getGeminiHealthFields(),
      primaryGeminiModel: PRIMARY_GEMINI_MODEL,
      fallbackGeminiModel: FALLBACK_GEMINI_MODEL,
    });
  });

  app.post("/api/run-python", async (req: Request, res: Response) => {
    const body = (req.body || {}) as { inputs?: Record<string, unknown> };
    const inputs = body.inputs ?? (req.body as Record<string, unknown>);
    const result = await executeInitializedPython(inputs);
    if (result.status === "error") {
      const isConnectionErr =
        result.error?.includes("Failed to connect") ||
        result.error?.includes("execution error") ||
        result.error?.includes("Python Engine Unavailable");
      res.status(isConnectionErr ? 503 : 400).json({ result });
      return;
    }
    res.json({ result });
  });

  app.post("/api/interpret", async (req: Request, res: Response) => {
    try {
      const body = req.body as { result?: PythonHypothesisResult };
      if (!body?.result || body.result.status !== "success") {
        res.status(400).json({
          error: "A successful Python result object is required for interpretation.",
        });
        return;
      }

      const ai = getGeminiClient();
      const { response, modelUsed } = await generateContentWithRetryAndFallback(ai, {
        contents: buildInterpretationPrompt(body.result),
        config: {
          systemInstruction:
            "You are AGENT HYPO. Interpret verified Python statistical output in clear academic/research prose without changing any numbers or decisions.",
        },
      });

      const interpretation = response.text?.trim();
      if (!interpretation) {
        res.status(502).json({
          error: "Gemini returned an empty interpretation. Your Python results remain preserved.",
        });
        return;
      }

      res.json({
        interpretation,
        modelUsed,
      });
    } catch (err) {
      const friendly = formatFriendlyGeminiError(err);
      lastGeminiErrorState = { code: friendly.code, message: friendly.userMessage };
      console.error("[AGENT HYPO][/api/interpret Error]", friendly.logMessage);
      res.status(friendly.httpStatus).json({
        error: friendly.userMessage,
        geminiErrorCode: friendly.code,
      });
    }
  });

  app.post("/api/chat", async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        messages?: Array<{ role: "user" | "assistant"; content: string }>;
        currentInputs?: HypothesisTestInputs;
        latestPythonResult?: PythonHypothesisResult | null;
      };

      const rawMessages = Array.isArray(body.messages) ? body.messages : [];
      if (rawMessages.length === 0) {
        res.status(400).json({ error: "At least one chat message is required." });
        return;
      }

      const currentInputs = body.currentInputs as HypothesisTestInputs;
      const latestPythonResult = body.latestPythonResult ?? null;
      const ai = getGeminiClient();

      const contents: Content[] = rawMessages.map((msg) => ({
        role: msg.role === "assistant" ? "model" : "user",
        parts: [{ text: msg.content }],
      }));

      const systemInstruction = buildSystemInstruction(
        currentInputs,
        latestPythonResult
      );

      const { response: response1, modelUsed: model1 } =
        await generateContentWithRetryAndFallback(ai, {
          contents,
          config: {
            systemInstruction,
            tools: [{ functionDeclarations: [runHypothesisTestDeclaration] }],
          },
        });

      const previousContent = response1.candidates?.[0]?.content;
      const toolCall = response1.functionCalls?.find(
        (fc) => fc.name === "run_hypothesis_test"
      );

      if (!toolCall || !previousContent) {
        res.json({
          reply:
            response1.text?.trim() ||
            "Please confirm your test inputs or let me know if you would like to run the loaded sample test case.",
          modelUsed: model1,
          handoff: null,
        });
        return;
      }

      // Handoff 1 -> Execute actual Python statistical engine
      const toolArgs = (toolCall.args ?? {}) as Record<string, unknown>;
      const pythonResult = await executeInitializedPython(toolArgs);
      const pythonSucceeded = pythonResult.status === "success";

      const isPythonEnvFailure =
        !pythonSucceeded &&
        Boolean(
          pythonResult.error?.includes("Python 3 interpreter") ||
            pythonResult.error?.includes("Python Engine Unavailable") ||
            pythonResult.error?.includes("Failed to connect to Python")
        );

      if (isPythonEnvFailure) {
        res.json({
          reply: `Python runtime error: ${pythonResult.error}`,
          interpretation: null,
          geminiError: null,
          modelUsed: model1,
          handoff: {
            handoff1Succeeded: true,
            pythonSucceeded: false,
            handoff2Succeeded: false,
            stage: "python_error",
            toolName: "run_hypothesis_test",
            modelUsed: model1,
            requestedArgs: toolArgs,
            pythonResult,
          },
        });
        return;
      }

      // Handoff 2 -> Return verified Python JSON (excluding bulky chart coordinates) back to Gemini for interpretation
      const compactForGemini = compactPythonResultForGemini(pythonResult);
      const followUpContents: Content[] = [
        ...contents,
        previousContent,
        {
          role: "user",
          parts: [
            {
              functionResponse: {
                id: toolCall.id,
                name: "run_hypothesis_test",
                response: { result: compactForGemini },
              },
            },
          ],
        },
      ];

      let finalText = "";
      let modelUsedForHandoff2 = model1;
      let handoff2Succeeded = false;
      let geminiHandoff2Error: string | null = null;

      try {
        // First try same model with preserved thoughtSignature & functionResponse
        const res2 = await generateContentWithRetry(
          ai,
          model1,
          {
            contents: followUpContents,
            config: {
              systemInstruction,
              tools: [{ functionDeclarations: [runHypothesisTestDeclaration] }],
            },
          },
          2
        );
        finalText = res2.text?.trim() || "";
        handoff2Succeeded = Boolean(finalText);
      } catch (primaryHandoff2Err) {
        console.warn(
          `[AGENT HYPO][/api/chat] Handoff 2 on ${model1} failed, attempting fallback model:`,
          primaryHandoff2Err instanceof Error
            ? primaryHandoff2Err.message
            : String(primaryHandoff2Err)
        );
        const remainingModels = GEMINI_MODEL_CHAIN.filter((m) => m !== model1);
        if (pythonSucceeded && remainingModels.length > 0) {
          try {
            const fallbackRes = await generateContentWithRetryAndFallback(
              ai,
              {
                contents: buildInterpretationPrompt(pythonResult),
                config: {
                  systemInstruction:
                    "You are AGENT HYPO. Interpret verified Python statistical output in clear academic/research prose without changing any numbers or decisions.",
                },
              },
              remainingModels
            );
            finalText = fallbackRes.response.text?.trim() || "";
            modelUsedForHandoff2 = fallbackRes.modelUsed;
            handoff2Succeeded = Boolean(finalText);
          } catch (fallbackErr) {
            const friendly = formatFriendlyGeminiError(fallbackErr);
            console.error("[AGENT HYPO][/api/chat Handoff 2 Error]", friendly.logMessage);
            geminiHandoff2Error = friendly.userMessage;
          }
        } else {
          const friendly = formatFriendlyGeminiError(primaryHandoff2Err);
          console.error("[AGENT HYPO][/api/chat Handoff 2 Error]", friendly.logMessage);
          geminiHandoff2Error = friendly.userMessage;
        }
      }

      if (!handoff2Succeeded) {
        // Preserve actual Python results even if Gemini Handoff 2 fails
        const preservedNotice = pythonSucceeded
          ? `Python executed ${pythonResult.test_type} and saved the verified statistical results (${pythonResult.outcomes?.technical_outcome}), but Gemini could not generate the narrative explanation right now. ${geminiHandoff2Error || ""}`.trim()
          : `Python returned a validation error: ${pythonResult.error}`;

        res.json({
          reply: preservedNotice,
          interpretation: null,
          geminiError: geminiHandoff2Error,
          modelUsed: model1,
          handoff: {
            handoff1Succeeded: true,
            pythonSucceeded,
            handoff2Succeeded: false,
            stage: pythonSucceeded ? "agentic_python_only" : "python_error",
            toolName: "run_hypothesis_test",
            modelUsed: model1,
            requestedArgs: toolArgs,
            pythonResult,
          },
        });
        return;
      }

      res.json({
        reply: finalText,
        interpretation: pythonSucceeded ? finalText : null,
        modelUsed: modelUsedForHandoff2,
        handoff: {
          handoff1Succeeded: true,
          pythonSucceeded,
          handoff2Succeeded: true,
          stage: pythonSucceeded ? "agentic_completed" : "python_error",
          toolName: "run_hypothesis_test",
          modelUsed: modelUsedForHandoff2,
          requestedArgs: toolArgs,
          pythonResult,
        },
      });
    } catch (err) {
      const friendly = formatFriendlyGeminiError(err);
      lastGeminiErrorState = { code: friendly.code, message: friendly.userMessage };
      console.error("[AGENT HYPO][/api/chat Error]", friendly.logMessage);
      res.status(friendly.httpStatus).json({
        error: friendly.userMessage,
        geminiErrorCode: friendly.code,
      });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, "index.html");
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send("Build output not found. Run npm run build first.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AGENT HYPO server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Fatal server startup error:", err);
  process.exit(1);
});
