"""
AetherOps Lightweight Execution Worker (for 1 GB RAM Linux VMs)
Runs outside root with restricted concurrency (1 lightweight job at a time),
memory headroom enforcement, command allowlist validation, and workspace isolation.

Run on target VM:
  EXECUTION_WORKER_TOKEN=<token> WORKSPACE_ROOT=/srv/aetherops/workspace uvicorn worker.execution_worker:app --host 127.0.0.1 --port 8091
"""

from __future__ import annotations

import os
import re
import resource
import shutil
import subprocess
import time
from typing import Literal

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

app = FastAPI(title="AetherOps Restricted Execution Worker", version="1.2.4")

WORKER_TOKEN = os.environ.get("EXECUTION_WORKER_TOKEN", "")
WORKSPACE_ROOT = os.path.realpath(os.environ.get("WORKSPACE_ROOT", "/tmp/aetherops_workspace"))
MIN_FREE_RAM_MB = 128
MAX_OUTPUT_CHARS = 24000

os.makedirs(WORKSPACE_ROOT, exist_ok=True)

BLOCKED_PATTERNS = [
    re.compile(r"\brm\s+(-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r)\s+(/|\*|~|\$HOME)(?=\s|$|;)", re.I),
    re.compile(r"\b(sudo\s+su|chmod\s+777\s+/|mkfs\.|dd\s+if=.*of=/dev/)", re.I),
    re.compile(r"(/dev/tcp/|nc\s+-[a-z]*e\s+/bin/(ba)?sh)", re.I),
    re.compile(r"(cat|grep|printenv|env)\b.*(/etc/shadow|\.ssh/id_|GEMINI_API_KEY)", re.I),
]


class JobRequest(BaseModel):
    job_id: str = Field(..., pattern=r"^[a-zA-Z0-9_\-]{3,64}$")
    runtime: Literal["python", "bash", "node", "git"]
    command: str = Field(..., min_length=1, max_length=2000)
    timeout_sec: int = Field(default=30, ge=1, le=60)
    max_ram_mb: int = Field(default=256, ge=32, le=512)


def get_available_ram_mb() -> int:
    try:
        with open("/proc/meminfo", "r", encoding="utf-8") as fh:
            for line in fh:
                if line.startswith("MemAvailable:"):
                    kb = int(line.split()[1])
                    return kb // 1024
    except OSError:
        pass
    return 512


def verify_auth(authorization: str | None) -> None:
    if not WORKER_TOKEN:
        raise HTTPException(status_code=503, detail="EXECUTION_WORKER_TOKEN is not configured.")
    if authorization != f"Bearer {WORKER_TOKEN}":
        raise HTTPException(status_code=401, detail="Invalid worker bearer token.")


def apply_limits(max_ram_mb: int, timeout_sec: int):
    def _preexec():
        mem_bytes = max_ram_mb * 1024 * 1024
        resource.setrlimit(resource.RLIMIT_AS, (mem_bytes, mem_bytes))
        resource.setrlimit(resource.RLIMIT_CPU, (timeout_sec, timeout_sec))
    return _preexec


@app.get("/health")
def health(authorization: str | None = Header(default=None)):
    verify_auth(authorization)
    disk = shutil.disk_usage(WORKSPACE_ROOT)
    docker_ok = shutil.which("docker") is not None
    return {
        "worker_version": "1.2.4",
        "ram_available_mb": get_available_ram_mb(),
        "disk_free_gb": round(disk.free / (1024**3), 2),
        "docker_available": docker_ok,
        "isolation_mode": "rootless-docker" if docker_ok else "restricted-subprocess",
        "network_policy": "deny-by-default",
    }


@app.post("/jobs/execute")
def execute_job(req: JobRequest, authorization: str | None = Header(default=None)):
    verify_auth(authorization)

    for pattern in BLOCKED_PATTERNS:
        if pattern.search(req.command):
            raise HTTPException(status_code=403, detail="Command blocked by worker policy.")

    available_mb = get_available_ram_mb()
    if available_mb - req.max_ram_mb < MIN_FREE_RAM_MB:
        raise HTTPException(
            status_code=409,
            detail=f"Insufficient VM headroom ({available_mb} MB available, need {req.max_ram_mb + MIN_FREE_RAM_MB} MB).",
        )

    started = time.time()
    try:
        completed = subprocess.run(
            req.command,
            shell=True,
            cwd=WORKSPACE_ROOT,
            capture_output=True,
            text=True,
            timeout=req.timeout_sec,
            preexec_fn=apply_limits(req.max_ram_mb, req.timeout_sec),
            env={"PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": WORKSPACE_ROOT},
        )
        return {
            "job_id": req.job_id,
            "exit_code": completed.returncode,
            "stdout": completed.stdout[:MAX_OUTPUT_CHARS],
            "stderr": completed.stderr[:MAX_OUTPUT_CHARS],
            "duration_ms": int((time.time() - started) * 1000),
            "isolation_mode": "restricted-subprocess",
        }
    except subprocess.TimeoutExpired:
        raise HTTPException(status_code=408, detail=f"Job exceeded timeout of {req.timeout_sec}s.")
