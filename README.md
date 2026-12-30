# Curate

**An AI study workspace where you upload your PDFs, ask questions, and get answers that cite the file and page they came from.**

Curate answers only from your own study material. If your PDFs don't contain anything relevant, it says so instead of guessing.

**Built with:** Next.js 16, React 19, TypeScript, Tailwind CSS, Supabase (Auth, Postgres + pgvector, Storage), Gemini and the Vercel AI SDK.

<!-- Add screenshots here, for example:
![Chat with citations](docs/chat.png)
-->

## Features

- **Goal-based setup.** Choose school, college or interview prep, set a deadline, add subjects and upload PDFs for each one.
- **Chat with your PDFs.** Each subject has its own chat, and you choose which PDFs to search.
- **Page-level citations.** Answers show badges such as `notes.pdf, p. 12`. Citation numbers that don't match a retrieved source are not shown.
- **No-match guard.** When no relevant text is found, the app sends a fixed reply and doesn't call the chat model.
- **Clear error handling.** Model calls stop after 60 seconds, and the chat shows a "Try again" button.
- **Safe formatting.** Answers support Markdown, and raw HTML is dropped because answers can quote untrusted PDF text.

## How it works

```mermaid
flowchart TD
  subgraph Upload
    A[PDF] --> B[Extract text page by page]
    B --> C[Split into overlapping chunks]
    C --> D[Create Gemini embeddings]
    D --> E[(Supabase Postgres + pgvector)]
  end
  subgraph Chat
    Q[Question] --> F[Embed the question]
    F --> G[Find the top 5 similar chunks]
    E --> G
    G --> H{Relevant chunks found?}
    H -->|No| I[Fixed reply, no chat model call]
    H -->|Yes| J[Gemini answers from the chunks]
    J --> K[Streamed answer with citations]
  end
```

| Setting | Value |
|---|---|
| Chunk size | About 1,000 characters, with a 200-character overlap |
| Embeddings | `gemini-embedding-2`, 1,536 dimensions |
| Retrieval | Top 5 chunks with cosine similarity above 0.6 |
| Chat model | `gemini-3.7-flash` by default, set with `GEMINI_CHAT_MODEL` |

The 0.6 threshold was chosen from a small manual check with 3 questions, so it still needs a proper evaluation.

## Getting started

You need Node.js 20.9 or newer, a [Supabase](https://supabase.com) project and a Gemini API key.

1. Clone the repo and install the packages:

   ```bash
   git clone https://github.com/Himanshi0665/Curate.git
   cd Curate
   npm install
   ```

2. In a new Supabase project, open the SQL Editor and run [`supabase/schema.sql`](supabase/schema.sql). It creates the tables, the search function and the private storage bucket. You don't need to run the file in `supabase/migrations`.

3. Copy the example environment file and fill in your keys:

   ```bash
   cp .env.example .env.local
   ```

   | Variable | Purpose |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon/public key |
   | `GOOGLE_GENERATIVE_AI_API_KEY` | Gemini key for embeddings and chat |
   | `GEMINI_CHAT_MODEL` | Optional: use a different Gemini chat model |

4. Start the app and open [http://localhost:3000](http://localhost:3000):

   ```bash
   npm run dev
   ```

## Project structure

```
src/
├── app/                  Pages and API routes
│   ├── api/chat/         Retrieval and streamed answers
│   ├── api/reindex/      Re-processes PDFs that failed to index
│   ├── dashboard/        Subjects, uploads and chat pages
│   ├── login/
│   └── onboarding/
├── backend/
│   ├── actions/          Auth, uploads, PDF indexing, embeddings
│   └── supabase/         Supabase clients
└── frontend/             UI components and styles
supabase/
└── schema.sql            Tables, access policies, vector search
```

## Current limitations

- This is a demo project. Security hardening is still in progress, so don't use it for private documents yet.
- Only PDFs with selectable text work. Scanned pages are not supported because there is no OCR.
- Chat history is not saved after you leave or refresh the page.
- There are no automated tests or answer-quality evaluation yet.

## Roadmap: Curate 2.0

The next version aims to turn Curate into an agentic study coach. These parts are **planned, not built yet**:

- [ ] Finish security hardening
- [ ] Python backend with FastAPI and LangGraph
- [ ] Agent memory
- [ ] MCP tools
- [ ] Evaluation and guardrails

## Author

**Himanshi Sharma** · [GitHub](https://github.com/Himanshi0665) · [LinkedIn](https://www.linkedin.com/in/himanshiiisharma/)
