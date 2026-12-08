@AGENTS.md

# Curate 2.0: project context

Curate is a study app (Next.js + Supabase + Gemini) with PDF chat. It is being
upgraded into "Curate 2.0", an agentic AI study coach, as a demo for an
Agentic AI Developer role.

## Roadmap
- Keep the Next.js frontend.
- Later: a Python FastAPI + LangGraph backend, RAG with citations, agent
  memory, MCP tools, evaluation and guardrails.
- Phase 0 (audit + baseline commit): done.
- Phase 1 (current): fix the security bugs from the audit, in small batches.

## Known issues from the audit (check against the code before acting)
- src/app/api/chat/route.ts logs raw cookies and request bodies.
- src/backend/actions/indexPdf.ts is in a 'use server' file, so it is a
  callable server action with no auth check of its own.
- src/backend/actions/geminiEmbedding.ts puts the API key in the URL.
- The document_chunks table has no RLS.
- Chat may be broken with AI SDK v7.

## Working rules
- Inspect files before changing them. Never assume something exists.
- Make small changes, always on a branch, never directly on main.
- Do not push or merge unless the user asks.
- Preserve working functionality. Run `npm run build` after changes.
- Explain what changed and why, in simple language.
