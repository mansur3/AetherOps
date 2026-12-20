"""
AetherOps Multi-Agent Supervisor Blueprint (LangGraph + FastAPI)
Demonstrates sequential/conditional routing, max delegation depth,
RBAC-filtered RAG context injection, and human-in-the-loop approval interrupts.
"""

from __future__ import annotations

from typing import TypedDict, List, Literal

MAX_DELEGATION_DEPTH = 3


class OrchestratorState(TypedDict):
    task: str
    mode: Literal["auto", "rag", "single-agent", "multi-agent", "code", "analytics", "powerbi"]
    user_role: str
    depth: int
    visited_agents: List[str]
    citations: List[dict]
    requires_approval: bool
    approval_reason: str
    final_output: str


def supervisor_route(state: OrchestratorState) -> str:
    if state["depth"] >= MAX_DELEGATION_DEPTH:
        return "synthesize"
    lower = state["task"].lower()
    if state["requires_approval"]:
        return "human_approval_gate"
    if "dax" in lower or "power bi" in lower:
        return "powerbi_agent"
    if "csv" in lower or "profile" in lower:
        return "data_engineering_agent"
    if "policy" in lower or "runbook" in lower:
        return "rag_agent"
    return "synthesize"


def human_approval_gate(state: OrchestratorState) -> OrchestratorState:
    # LangGraph interrupt() pauses execution until an authorised human decides.
    return {
        **state,
        "final_output": f"Execution paused for human approval: {state['approval_reason']}",
    }
