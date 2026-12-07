'use server'

import * as path from 'path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { getGeminiEmbedding } from './geminiEmbedding';
import { createClient } from '../supabase/server';

// Basic sliding window chunker
function chunkText(text: string, pageNumber: number, chunkSize = 1000, overlap = 200) {
  const chunks = [];
  let startIndex = 0;
  
  while (startIndex < text.length) {
    let endIndex = startIndex + chunkSize;
    
    // Adjust endIndex to not split in the middle of a word if possible
    if (endIndex < text.length) {
      const nextSpace = text.indexOf(' ', endIndex);
      const prevSpace = text.lastIndexOf(' ', endIndex);
      
      // If there's a space nearby, break there
      if (prevSpace > startIndex + (chunkSize / 2)) {
        endIndex = prevSpace;
      } else if (nextSpace !== -1 && nextSpace < endIndex + 50) {
        endIndex = nextSpace;
      }
    }
    
    const chunkContent = text.slice(startIndex, endIndex).trim();
    if (chunkContent.length > 0) {
      chunks.push({
        content: chunkContent,
        page_number: pageNumber
      });
    }
    
    startIndex = endIndex - overlap;
    // Prevent infinite loop if overlap is larger than chunk
    if (startIndex <= 0) break;
  }
  
  return chunks;
}

export async function indexPdf(resourceId: string, fileBuffer: ArrayBuffer) {
  const supabase = await createClient();
  
  const { data: resourceData } = await supabase.from('resources').select('file_name').eq('id', resourceId).single();
  const fileName = resourceData?.file_name || 'none';
  
  // 1. Extract Text Page by Page
  const standardFontDataUrl = path.join(process.cwd(), 'node_modules/pdfjs-dist/standard_fonts').replace(/\\/g, '/') + '/';
  const loadingTask = pdfjsLib.getDocument({ 
    data: new Uint8Array(fileBuffer),
    standardFontDataUrl
  });
  const pdfDocument = await loadingTask.promise;
  
  const allChunks = [];
  
  for (let pageNum = 1; pageNum <= pdfDocument.numPages; pageNum++) {
    const page = await pdfDocument.getPage(pageNum);
    const textContent = await page.getTextContent();
    const pageText = textContent.items.map((item: any) => item.str).join(' ');
    
    // 2. Chunk the text for this page
    const pageChunks = chunkText(pageText, pageNum);
    allChunks.push(...pageChunks);
  }
  
  if (allChunks.length === 0) return;

  // 3. Generate Embeddings one by one and Store in Supabase
  // We use a small batch size for insertions to avoid payload limits,
  // but call the embedding helper sequentially as requested.
  const batchSize = 25;
  for (let i = 0; i < allChunks.length; i += batchSize) {
    const batch = allChunks.slice(i, i + batchSize);
    
    // Generate embeddings sequentially
    const embeddings: number[][] = [];
    for (const chunk of batch) {
      const formattedText = `title: ${fileName} | text: ${chunk.content}`;
      const embedding = await getGeminiEmbedding(formattedText);
      embeddings.push(embedding);
    }
    
    // 4. Store in Supabase
    const rowsToInsert = batch.map((chunk, index) => ({
      resource_id: resourceId,
      content: chunk.content,
      page_number: chunk.page_number,
      embedding: embeddings[index]
    }));
    
    const { error } = await supabase.from('document_chunks').insert(rowsToInsert);
    
    if (error) {
      console.error('Error inserting chunks:', error);
      throw new Error('Failed to insert document chunks');
    }
  }
}
