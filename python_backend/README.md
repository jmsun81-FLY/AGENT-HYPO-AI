# AGENT HYPO — Python Statistical Engine & FastAPI Backend Guide

## Environment & Engine Integration Summary

- **Approved Statistical Engine**: `python_backend/hyp_test_tool3_agent_v2.py` (exact approved source, unmodified).
- **Original Reference Code**: `python_backend/hyp_test_tool2.py` (preserved unchanged for reference).
- **JSON/CLI Adapter**: `python_backend/agent_adapter.py` calls `hyp_test_tool3_agent_v2.run_hypothesis_test(...)` directly and passes its deterministic calculations and outcomes back to the Express/Gemini server.
- **Runtime Verification**: **Python 3.11.2** and **SciPy 1.10.1** (`python3-scipy`) are installed and verified in the local container (`scipy.stats.t` and `scipy.stats.norm`).

---

## Optional: Running as a Standalone FastAPI Microservice

If deploying the Node.js frontend/orchestrator separately from Python:

1. **Install Python dependencies**:
   ```bash
   cd python_backend
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   ```
2. **Start FastAPI**:
   ```bash
   uvicorn main:app --host 0.0.0.0 --port 8000
   ```
3. **Configure endpoint**:
   Set `PYTHON_BACKEND_URL="http://localhost:8000"` (or your deployed FastAPI URL).
4. **Verify execution**:
   ```bash
   curl http://localhost:8000/health
   curl http://localhost:3000/api/health
   ```
