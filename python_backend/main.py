"""
Minimal FastAPI backend wrapping hyp_test_tool3_agent_v2.py via agent_adapter.py.
"""

from __future__ import annotations

import platform
from typing import Any, Literal, Union

import numpy
import scipy
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from agent_adapter import execute_from_dict

app = FastAPI(
    title="AGENT HYPO Statistical Engine API",
    description="Deterministic Python/SciPy one-sample hypothesis testing service.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


class HypothesisTestRequest(BaseModel):
    variable_name: str = Field(..., description="Research variable name")
    variable_description: str = Field("", description="Variable description")
    sample_size: Union[int, float] = Field(..., description="Sample size n (>= 2)")
    sample_mean: float = Field(..., description="Observed sample mean")
    hypothesized_mean: float = Field(..., description="Hypothesized population mean")
    pop_std_known: bool = Field(..., description="True if population std dev is known")
    std_dev: float = Field(..., description="Sample or population standard deviation")
    test_direction: Literal["right-tailed", "left-tailed", "two-tailed"] = Field(
        ..., description="Test tail direction"
    )
    alpha: float = Field(0.05, description="Fixed significance level (0.05)")


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "backend": "fastapi",
        "python_version": platform.python_version(),
        "numpy_available": True,
        "numpy_version": getattr(numpy, "__version__", "unknown"),
        "scipy_available": True,
        "scipy_version": getattr(scipy, "__version__", "unknown"),
    }


@app.post("/api/hyp-test")
def execute_hypothesis_test(payload: HypothesisTestRequest) -> dict[str, Any]:
    return execute_from_dict(payload.model_dump())
