export async function getGeminiEmbedding(text: string): Promise<number[]> {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!apiKey) {
    throw new Error('GOOGLE_GENERATIVE_AI_API_KEY is not set');
  }

  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2:embedContent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify({
      content: { parts: [{ text }] },
      outputDimensionality: 1536
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gemini Embedding API Error: ${response.status} ${response.statusText} - ${errorText}`);
  }

  const data = await response.json();
  if (!data.embedding || !data.embedding.values) {
    throw new Error('Unexpected response format from Gemini Embedding API');
  }

  const vector = data.embedding.values;
  if (!Array.isArray(vector) || vector.length !== 1536) {
    throw new Error(`Invalid vector length from Gemini API: expected 1536, got ${vector?.length}`);
  }

  return vector;
}
