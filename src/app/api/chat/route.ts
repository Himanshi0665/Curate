import { createClient } from '@/backend/supabase/server';
import { google } from '@ai-sdk/google';
import { convertToModelMessages, isTextUIPart, streamText, type UIMessage } from 'ai';
import { getGeminiEmbedding } from '@/backend/actions/geminiEmbedding';
const RAG_CONFIG = {
  MATCH_COUNT: 5,
  SIMILARITY_THRESHOLD: 0.7,
  MAX_OUTPUT_TOKENS: 512
};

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
    });

    return result.toUIMessageStreamResponse({
      messageMetadata: () => ({ sources: authoritativeSources }),
      // Errors that happen while streaming: log on the server, send a generic message
      onError: (err) => {
        console.error('streamText stream error:', err);
        return 'Something went wrong';
      }
    });
  } catch (err) {
    console.error('streamText error:', err);
    return new Response(JSON.stringify({ error: 'Something went wrong' }), { status: 500 });
  }
}
