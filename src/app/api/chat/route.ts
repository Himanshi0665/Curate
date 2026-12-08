import { createClient } from '@/backend/supabase/server';
import { google, type GoogleLanguageModelOptions } from '@ai-sdk/google';
import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  isTextUIPart,
  streamText,
  type UIMessage,
  type UIMessageChunk
} from 'ai';
import { getGeminiEmbedding } from '@/backend/actions/geminiEmbedding';
const RAG_CONFIG = {
  MATCH_COUNT: 5,
  // Minimum cosine similarity for a chunk to count as relevant. Chosen from measured
  // scores on a real PDF: relevant chunks scored ~0.62+, an unrelated question topped
  // out at ~0.54. Only 3 test questions, so re-tune this with an evaluation set later.
  SIMILARITY_THRESHOLD: 0.6,
  // Gemini 3.x thinking tokens count against this limit, so leave room for the answer.
  MAX_OUTPUT_TOKENS: 2048,
  // Upper limit for the whole model call, retries included. Without it, a request
  // Google never answers waits for Node's default 5-minute headers timeout.
  MODEL_TIMEOUT_MS: 60_000
};

// Fixed reply when no chunk passes the threshold (the model is not called).
const NO_ANSWER_TEXT = 'I cannot find the answer in the provided resources.';

// Chat model can be changed with GEMINI_CHAT_MODEL (e.g. when a model is overloaded).
// Embeddings are separate and always use gemini-embedding-2.
const CHAT_MODEL = process.env.GEMINI_CHAT_MODEL || 'gemini-3.7-flash';

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return new Response('Unauthorized', { status: 401 });
  }

  const rawBody = await req.text();
  let body: { messages: UIMessage[]; activeResourceIds: string[] };
  try {
    body = JSON.parse(rawBody);
  } catch (e) {
    console.log('API /chat JSON parse failed');
    return new Response('Invalid JSON', { status: 400 });
  }
  const { messages, activeResourceIds } = body;

  if (!activeResourceIds || activeResourceIds.length === 0) {
    return new Response('No resources selected', { status: 400 });
  }

  const lastMessage = messages[messages.length - 1];
  
  if (lastMessage.role !== 'user') {
    return new Response('Last message must be from user', { status: 400 });
  }

  // The question is stored in the message's text parts
  const questionText = lastMessage.parts
    .filter(isTextUIPart)
    .map((part) => part.text)
    .join('');

  // 1. Embed the user's query
  const formattedQuery = `task: search result | query: ${questionText}`;
  const queryEmbedding = await getGeminiEmbedding(formattedQuery);

  // 2. Perform Similarity Search
  // Our RPC strictly enforces RLS because it is run under the user's authenticated context
  const { data: chunks, error: rpcError } = await supabase.rpc('match_document_chunks', {
    query_embedding: queryEmbedding,
    match_threshold: RAG_CONFIG.SIMILARITY_THRESHOLD,
    match_count: RAG_CONFIG.MATCH_COUNT,
    filter_resource_ids: activeResourceIds
  });

  if (rpcError) {
    console.error('Vector search error:', rpcError);
    return new Response('Internal Server Error', { status: 500 });
  }

  // Empty-context guard: with no relevant chunks, don't call the model at all
  // (it may answer from general knowledge). Send the fixed reply in the same
  // UI message stream format the chat expects.
  if (!chunks || chunks.length === 0) {
    const stream = createUIMessageStream({
      execute: ({ writer }) => {
        writer.write({ type: 'start', messageMetadata: { sources: [] } });
        writer.write({ type: 'text-start', id: 'no-answer' });
        writer.write({ type: 'text-delta', id: 'no-answer', delta: NO_ANSWER_TEXT });
        writer.write({ type: 'text-end', id: 'no-answer' });
        writer.write({ type: 'finish' });
      }
    });
    return createUIMessageStreamResponse({ stream });
  }

  // 3. Format Context for Claude and for the Client
  let contextText = '';
  const authoritativeSources = chunks?.map((chunk: any, index: number) => {
    const sourceIndex = index + 1;
    contextText += `\n[Source ${sourceIndex}]\nFile: ${chunk.file_name}\nPage: ${chunk.page_number}\nContent:\n${chunk.content}\n`;
    return {
      index: sourceIndex,
      id: chunk.id,
      file_name: chunk.file_name,
      page_number: chunk.page_number
    };
  }) || [];

  const systemPrompt = `
You are an academic assistant. Your purpose is to help the user understand the provided study materials.

STRICT GROUNDING RULES:
1. You must answer the user's question using ONLY the provided context blocks below.
2. If the provided context does not contain the necessary information, you must reply "I cannot find the answer in the provided resources" and nothing else.
3. Do not invent, infer, or use outside knowledge to fill gaps.
4. When you state a fact from the context, you must cite it using the exact Source tag in brackets, like [1], [2], etc.
5. Place citations immediately after the relevant sentence.
6. Do NOT invent filenames or page numbers in your text. Only use the bracketed integer indices.

CONTEXT BLOCKS:
${contextText}
`;

  // Filter history to last 5 messages to save tokens
  const recentMessages = messages.slice(-5);

  try {
    // UI messages (with parts) must be converted to model messages for streamText
    const modelMessages = await convertToModelMessages(recentMessages);

    const result = await streamText({
      model: google(CHAT_MODEL),
      system: systemPrompt,
      messages: modelMessages,
      maxOutputTokens: RAG_CONFIG.MAX_OUTPUT_TOKENS,
      timeout: { totalMs: RAG_CONFIG.MODEL_TIMEOUT_MS },
      // Keep thinking short so most of the token budget goes to the answer.
      // thinkingLevel is the Gemini 3+ control (thinkingBudget is for Gemini 2.5).
      providerOptions: {
        google: {
          thinkingConfig: { thinkingLevel: 'low' }
        } satisfies GoogleLanguageModelOptions
      },
    });

    const uiStream = result.toUIMessageStream({
      messageMetadata: () => ({ sources: authoritativeSources }),
      // Errors that happen while streaming: log on the server, send a generic message
      onError: (err) => {
        console.error('streamText stream error:', err);
        return 'Something went wrong';
      }
    });

    // A timeout ends the stream with an 'abort' chunk, which the chat UI treats
    // like the user pressing stop (no message, no error). Turn it into an error
    // so the UI shows "Something went wrong" with a Try again button.
    const stream = uiStream.pipeThrough(
      new TransformStream<UIMessageChunk, UIMessageChunk>({
        transform(chunk, controller) {
          if (chunk.type === 'abort') {
            console.error('streamText aborted:', chunk.reason);
            controller.enqueue({ type: 'error', errorText: 'Something went wrong' });
          } else {
            controller.enqueue(chunk);
          }
        }
      })
    );

    return createUIMessageStreamResponse({ stream });
  } catch (err) {
    console.error('streamText error:', err);
    return new Response(JSON.stringify({ error: 'Something went wrong' }), { status: 500 });
  }
}
