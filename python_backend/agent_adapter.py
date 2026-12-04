"""
agent_adapter.py
Thin JSON/CLI adapter around the approved hyp_test_tool3_agent_v2.py module.
Preserves hyp_test_tool3_agent_v2.py completely unchanged while providing:
  - Normalized parameter parsing from web/Gemini tool calls
  - Structured JSON formatting for the AGENT HYPO workspace & FastAPI
  - SciPy runtime health verification
"""

from __future__ import annotations

import argparse
import json
import math
import platform
import sys
from typing import Any, Dict

import numpy  # type: ignore
import scipy  # type: ignore

from hyp_test_tool3_agent_v2 import run_hypothesis_test
from viz_helper import build_distribution_chart_data


def _normalize_direction_to_engine(raw: Any) -> str:
    val = str(raw or "").strip().lower().replace("_", "-")
    mapping = {
        "right-tailed": "right",
        "right": "right",
        "upper": "right",
        "greater": "right",
        "le": "right",
        "left-tailed": "left",
        "left": "left",
        "lower": "left",
        "less": "left",
        "ge": "left",
        "two-tailed": "two",
        "two": "two",
        "two-sided": "two",
        "eq": "two",
    }
    if val not in mapping:
        raise ValueError("Choose left, right, or two.")
    return mapping[val]


def _direction_to_ui(test_type: str) -> str:
    return {
        "right": "right-tailed",
        "left": "left-tailed",
        "two": "two-tailed",
    }[test_type]


def _parse_bool(raw: Any) -> bool:
    if isinstance(raw, bool):
        return raw
    if isinstance(raw, str):
        norm = raw.strip().lower()
        if norm in {"true", "1", "yes", "known", "y"}:
            return True
        if norm in {"false", "0", "no", "unknown", "n"}:
            return False
    raise ValueError("population_sd_known must be True or False.")


def _parse_int(raw: Any, field: str) -> int:
    if isinstance(raw, bool) or raw is None or raw == "":
        raise ValueError("Sample size must be a whole number of at least 2.")
    try:
        f = float(raw)
    except (TypeError, ValueError) as exc:
        raise ValueError("Sample size must be a whole number of at least 2.") from exc
    if not math.isfinite(f) or not f.is_integer():
        raise ValueError("Sample size must be a whole number of at least 2.")
    return int(f)


def _parse_float(raw: Any, field: str) -> float:
    if isinstance(raw, bool) or raw is None or raw == "":
        raise ValueError(f"'{field}' must be a valid finite number.")
    try:
        val = float(raw)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"'{field}' must be a valid finite number.") from exc
    if not math.isfinite(val):
        raise ValueError(f"'{field}' must be a finite number.")
    return val


def _format_symbol_hypothesis(expr: str, prefix: str) -> str:
    formatted = (
        expr.replace("mu", "μ")
        .replace("<=", "≤")
        .replace(">=", "≥")
        .replace("!=", "≠")
    )
    return f"{prefix}: {formatted}"


def execute_from_dict(params: Dict[str, Any]) -> Dict[str, Any]:
    engine_meta = {
        "python_version": platform.python_version(),
        "python_executable": sys.executable,
        "numpy_available": True,
        "numpy_version": getattr(numpy, "__version__", "unknown"),
        "scipy_available": True,
        "scipy_version": getattr(scipy, "__version__", "unknown"),
        "calculation_backend": "hyp_test_tool3_agent_v2.py (scipy.stats)",
    }

    if not isinstance(params, dict):
        return {"status": "error", "error": "Input payload must be a JSON object.", "engine": engine_meta}

    try:
        alpha_raw = params.get("alpha", 0.05)
        alpha = _parse_float(alpha_raw, "alpha")
        if abs(alpha - 0.05) > 1e-9:
            raise ValueError("Significance level (alpha) is fixed at 0.05.")

        samp_size = _parse_int(params.get("sample_size"), "sample_size")
        samp_mean = _parse_float(params.get("sample_mean"), "sample_mean")
        test_val = _parse_float(params.get("hypothesized_mean"), "hypothesized_mean")
        sd = _parse_float(params.get("std_dev"), "std_dev")
        pop_sd_known = _parse_bool(params.get("pop_std_known", False))
        test_type = _normalize_direction_to_engine(params.get("test_direction"))

        variable_name_raw = params.get("variable_name")
        variable_description_raw = params.get("variable_description")
        variable_name_arg = "" if variable_name_raw is None else str(variable_name_raw)
        variable_description_arg = (
            "" if variable_description_raw is None else str(variable_description_raw)
        )

        # Call the approved hyp_test_tool3_agent_v2.py statistical engine verbatim.
        raw_result = run_hypothesis_test(
            samp_size=samp_size,
            samp_mean=samp_mean,
            test_val=test_val,
            sd=sd,
            population_sd_known=pop_sd_known,
            test_type=test_type,
            variable_description=variable_description_arg,
            variable_name=variable_name_arg,
        )
    except ValueError as exc:
        return {"status": "error", "error": str(exc), "engine": engine_meta}

    ui_direction = _direction_to_ui(raw_result["test_type"])
    is_z = raw_result["population_sd_known"]
    test_type_label = "One-Sample Z-Test" if is_z else "One-Sample T-Test"
    stat_label = "Z-statistic" if is_z else "T-statistic"
    stat_symbol = "z" if is_z else "t"
    sd_label = (
        "Population Standard Deviation (σ)"
        if is_z
        else "Sample Standard Deviation (s)"
    )

    crit = raw_result["critical_values"]
    if raw_result["test_type"] == "right":
        tail_label = "One-tailed (Right-tailed)"
        comparison_phrase = "less than or equal to"
        alt_phrase = "greater than"
        active_crit_rule = f"{stat_symbol} > {crit['right_0.05']:.5f}"
    elif raw_result["test_type"] == "left":
        tail_label = "One-tailed (Left-tailed)"
        comparison_phrase = "greater than or equal to"
        alt_phrase = "less than"
        active_crit_rule = f"{stat_symbol} < {crit['left_0.05']:.5f}"
    else:
        tail_label = "Two-tailed"
        comparison_phrase = "equal to"
        alt_phrase = "not equal to"
        active_crit_rule = f"|{stat_symbol}| > {crit['right_0.025']:.5f}"

    mu_0_fmt = f"{raw_result['hypothesized_mean']:g}"
    var_name = raw_result["variable_name"]
    var_desc = raw_result["variable_description"]

    return {
        "status": "success",
        "inputs": {
            "variable_name": var_name,
            "variable_description": var_desc,
            "sample_size": raw_result["sample_size"],
            "sample_mean": raw_result["sample_mean"],
            "hypothesized_mean": raw_result["hypothesized_mean"],
            "pop_std_known": raw_result["population_sd_known"],
            "std_dev": raw_result["sd"],
            "test_direction": ui_direction,
            "alpha": raw_result["alpha"],
        },
        "test_type": test_type_label,
        "test_direction": ui_direction,
        "tail_label": tail_label,
        "hypotheses": {
            "null_symbolic": _format_symbol_hypothesis(raw_result["null_hypothesis"], "H₀"),
            "alternative_symbolic": _format_symbol_hypothesis(
                raw_result["alternative_hypothesis"], "Hₐ"
            ),
            "null_text": f"The population mean of {var_name} ({var_desc}) is {comparison_phrase} {mu_0_fmt}.",
            "alternative_text": f"The population mean of {var_name} ({var_desc}) is {alt_phrase} {mu_0_fmt}.",
        },
        "sample_info": {
            "variable_name": var_name,
            "variable_description": var_desc,
            "sample_size": raw_result["sample_size"],
            "sample_mean": raw_result["sample_mean"],
            "hypothesized_mean": raw_result["hypothesized_mean"],
            "pop_std_known": raw_result["population_sd_known"],
            "sd_label": sd_label,
            "std_dev": raw_result["sd"],
        },
        "statistics": {
            "standard_error": float(raw_result["standard_error"]),
            "statistic_label": stat_label,
            "statistic_symbol": stat_symbol,
            "test_statistic": float(raw_result["test_statistic"]),
            "degrees_of_freedom": raw_result["degrees_of_freedom"],
            "alpha": raw_result["alpha"],
            "p_values": {
                "left_tailed": float(raw_result["p_left"]),
                "right_tailed": float(raw_result["p_right"]),
                "two_tailed": float(raw_result["p_two_sided"]),
                "selected": float(raw_result["selected_p_value"]),
            },
            "critical_values": {
                "alpha_0_05": {
                    "left": float(crit["left_0.05"]),
                    "right": float(crit["right_0.05"]),
                },
                "alpha_0_025": {
                    "left": float(crit["left_0.025"]),
                    "right": float(crit["right_0.025"]),
                },
                "active_rejection_rule": active_crit_rule,
                "active_critical_values": [
                    float(v) for v in raw_result["selected_critical_values"]
                ],
            },
        },
        "outcomes": {
            "reject_null": raw_result["reject_null"],
            "technical_outcome": raw_result["technical_outcome"],
            "practical_outcome": raw_result["practical_outcome"],
        },
        "chart_data": build_distribution_chart_data(raw_result),
        "raw_engine_output": raw_result,
        "engine": engine_meta,
    }


def _main() -> int:
    parser = argparse.ArgumentParser(
        description="Execute approved hyp_test_tool3_agent_v2.py engine for AGENT HYPO."
    )
    parser.add_argument("--json", dest="json_payload", help="JSON string of inputs")
    parser.add_argument("--health", action="store_true", help="Check Python & SciPy status")
    args = parser.parse_args()

    if args.health:
        print(
            json.dumps(
                {
                    "status": "ok",
                    "python_version": platform.python_version(),
                    "python_executable": sys.executable,
                    "numpy_available": True,
                    "numpy_version": getattr(numpy, "__version__", "unknown"),
                    "scipy_available": True,
                    "scipy_version": getattr(scipy, "__version__", "unknown"),
                }
            )
        )
        return 0

    try:
        raw_data = args.json_payload if args.json_payload else sys.stdin.read()
        params = json.loads(raw_data)
    except Exception as exc:
        print(json.dumps({"status": "error", "error": f"Invalid JSON input: {exc}"}))
        return 1

    print(json.dumps(execute_from_dict(params)))
    return 0


if __name__ == "__main__":
    raise SystemExit(_main())
