from __future__ import annotations

import time
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from app.graph.nodes import (
    MAX_CANDIDATES_PER_QUERY,
    RESEARCH_QUERY_SYSTEM_PROMPT,
    RESEARCH_SYSTEM_PROMPT,
    _complete_validated,
    _extend_models,
    _research_judgement_user_prompt,
    _research_query_user_prompt,
    _updated_timings,
    validate_research_judgement,
    validate_research_plan,
)
from app.graph.state import PipelineDeps, PipelineState, iso_time
from app.models.llm import ExtractionResult, ResearchJudgement, ResearchPlan
from app.models.pipeline import ModelUsage
from app.models.submission import BusinessResearch
from app.models.trace import TraceToolCall
from app.rules.checks import state_name_for
from app.rules.research import (
    CollectedCandidate,
    ResearchQueryResult,
    anchors_from_extraction,
    assemble_research,
)
from app.trace import CallTrace, ResearchTraceData, search_tool_call

RESEARCH_NODE_ORDER: tuple[str, ...] = ("plan_queries", "search", "verify")


class ResearchState(TypedDict, total=False):
    extraction: ExtractionResult
    plan: ResearchPlan
    query_results: list[ResearchQueryResult]
    searched_at: str
    research: BusinessResearch
    models_used: list[ModelUsage]
    started_at: str
    plan_trace: CallTrace
    search_tool_calls: list[TraceToolCall]
    verify_trace: CallTrace


def plan_queries_node(state: ResearchState, deps: PipelineDeps) -> dict[str, object]:
    extraction = state["extraction"]
    state_name = state_name_for(extraction.locations[0].state)
    usage: list[ModelUsage] = []
    plan, trace = _complete_validated(
        deps,
        step="research_queries",
        messages=[
            {"role": "system", "content": RESEARCH_QUERY_SYSTEM_PROMPT},
            {"role": "user", "content": _research_query_user_prompt(extraction, state_name)},
        ],
        validator=validate_research_plan,
        usage_sink=usage,
    )
    return {
        "plan": plan,
        "models_used": _extend_models(state, usage),
        "plan_trace": trace,
    }


def search_node(state: ResearchState, deps: PipelineDeps) -> dict[str, object]:
    plan = state["plan"]
    query_results: list[ResearchQueryResult] = []
    tool_calls: list[TraceToolCall] = []
    for index, query in enumerate(plan.queries, start=1):
        query_id = f"q{index}"
        attempt = deps.search.search(query.query, query.purpose)
        tool_calls.append(search_tool_call(query.query, query.purpose, attempt))
        if not attempt.ok:
            query_results.append(
                ResearchQueryResult(query_id=query_id, query=query.query, ok=False)
            )
            continue
        collected: list[CollectedCandidate] = []
        for candidate_index, candidate in enumerate(
            attempt.candidates[:MAX_CANDIDATES_PER_QUERY], start=1
        ):
            collected.append(
                CollectedCandidate(
                    candidate_id=f"{query_id}-c{candidate_index}",
                    query_id=query_id,
                    position=candidate.position,
                    title=candidate.title,
                    url=candidate.url,
                    site_name=candidate.site_name,
                    snippet=candidate.snippet,
                )
            )
        query_results.append(
            ResearchQueryResult(
                query_id=query_id,
                query=query.query,
                ok=True,
                candidates=tuple(collected),
            )
        )
    return {
        "query_results": query_results,
        "searched_at": iso_time(deps.clock),
        "search_tool_calls": tool_calls,
    }


def verify_node(state: ResearchState, deps: PipelineDeps) -> dict[str, object]:
    extraction = state["extraction"]
    state_name = state_name_for(extraction.locations[0].state)
    anchors = anchors_from_extraction(extraction, state_name)
    query_results = state["query_results"]
    searched_at = state["searched_at"]
    usage: list[ModelUsage] = []
    provider_name = deps.search.provider_name

    if not any(result.ok for result in query_results):
        research = assemble_research(
            searched_at=searched_at,
            provider=provider_name,
            queries=query_results,
            judgement=None,
            anchors=anchors,
        )
        return {"research": research, "models_used": _extend_models(state, usage)}
    judgement, trace = _complete_validated(
        deps,
        step="research_judgement",
        messages=[
            {"role": "system", "content": RESEARCH_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": _research_judgement_user_prompt(
                    extraction, state_name, anchors, query_results
                ),
            },
        ],
        validator=validate_research_judgement,
        usage_sink=usage,
    )
    research = assemble_research(
        searched_at=searched_at,
        provider=provider_name,
        queries=query_results,
        judgement=judgement,
        anchors=anchors,
    )
    return {
        "research": research,
        "models_used": _extend_models(state, usage),
        "verify_trace": trace,
    }


def compile_research_subgraph(deps: PipelineDeps):
    graph = StateGraph(ResearchState)
    graph.add_node("plan_queries", lambda state: plan_queries_node(state, deps))
    graph.add_node("search", lambda state: search_node(state, deps))
    graph.add_node("verify", lambda state: verify_node(state, deps))
    graph.add_edge(START, "plan_queries")
    graph.add_edge("plan_queries", "search")
    graph.add_edge("search", "verify")
    graph.add_edge("verify", END)
    return graph.compile()


def make_research_node(deps: PipelineDeps):
    """Wrap the nested research subgraph as the parent pipeline's research node."""
    subgraph = compile_research_subgraph(deps)

    def research_node(state: PipelineState) -> dict[str, object]:
        started = time.perf_counter()
        result: ResearchState = subgraph.invoke(
            {
                "extraction": state["extraction"],
                "models_used": [],
                "started_at": iso_time(deps.clock),
            }
        )
        research = result.get("research")
        if research is None:
            raise RuntimeError("Research subgraph finished without a research result.")
        plan_trace = result.get("plan_trace")
        if plan_trace is None:
            raise RuntimeError("Research subgraph finished without trace data.")
        trace_data = ResearchTraceData(
            at=result.get("started_at") or result.get("searched_at") or iso_time(deps.clock),
            plan=plan_trace,
            search_calls=tuple(result.get("search_tool_calls", ())),
            verify=result.get("verify_trace"),
        )
        return {
            "research": research,
            "research_trace": trace_data,
            "models_used": _extend_models(state, result.get("models_used", [])),
            "timings_ms": _updated_timings(state, "research", started),
        }

    return research_node
