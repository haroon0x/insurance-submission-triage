from __future__ import annotations

from uuid import uuid4

from langgraph.graph import END, START, StateGraph

from app.graph.nodes import (
    checks_routing_node,
    compose_report_node,
    extraction_node,
    finalize_node,
    intake_node,
)
from app.graph.research import make_research_node
from app.graph.state import PipelineDeps, PipelineState, utc_time
from app.models.pipeline import StoredRun
from app.packets import get_packet

PIPELINE_NODE_ORDER: tuple[str, ...] = (
    "intake",
    "extraction",
    "research",
    "checks_routing",
    "compose_report",
    "finalize",
)


def compile_pipeline(deps: PipelineDeps):
    graph = StateGraph(PipelineState)
    graph.add_node("intake", lambda state: intake_node(state, deps))
    graph.add_node("extraction", lambda state: extraction_node(state, deps))
    graph.add_node("research", make_research_node(deps))
    graph.add_node("checks_routing", lambda state: checks_routing_node(state, deps))
    graph.add_node("compose_report", lambda state: compose_report_node(state, deps))
    graph.add_node("finalize", lambda state: finalize_node(state, deps))

    graph.add_edge(START, "intake")
    graph.add_edge("intake", "extraction")
    graph.add_edge("extraction", "research")
    graph.add_edge("research", "checks_routing")
    graph.add_edge("checks_routing", "compose_report")
    graph.add_edge("compose_report", "finalize")
    graph.add_edge("finalize", END)
    return graph.compile()


def run_pipeline(packet_id: str, deps: PipelineDeps, compiled=None) -> StoredRun:
    get_packet(packet_id)
    runner = compiled if compiled is not None else compile_pipeline(deps)
    now = utc_time(deps.clock)
    initial_state: PipelineState = {
        "packet_id": packet_id,
        "run_id": f"run-{now.strftime('%Y%m%dT%H%M%SZ')}-{uuid4().hex[:8]}",
        "started_at": now.isoformat(),
        "models_used": [],
        "timings_ms": {},
    }
    final_state = runner.invoke(initial_state)
    stored = final_state.get("stored_run")
    if stored is None:
        raise RuntimeError("Pipeline finished without a stored run.")
    return stored
