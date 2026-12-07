import { createClient } from '@/backend/supabase/server';
import { indexPdf } from '@/backend/actions/indexPdf';

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return new Response('Unauthorized', { status: 401 });
  }

  // Find resources that don't have any document chunks
  const { data: resources, error: fetchError } = await supabase
    .from('resources')
    .select(`
      id,
      file_path,
      file_name,
      document_chunks (id)
    `);

  if (fetchError || !resources) {
    return new Response('Error fetching resources', { status: 500 });
  }

  const unindexedResources = resources.filter(r => !r.document_chunks || r.document_chunks.length === 0);

  let successCount = 0;
  let errorCount = 0;

  for (const resource of unindexedResources) {
    // 1. Download file from storage
    const { data: fileData, error: downloadError } = await supabase.storage
      .from('resources')
      .download(resource.file_path);

    if (downloadError || !fileData) {
      console.error(`Failed to download ${resource.file_name}`, downloadError);
      errorCount++;
      continue;
    }

    try {
      const buffer = await fileData.arrayBuffer();
      // 2. Re-run indexPdf
      await indexPdf(resource.id, buffer);
      successCount++;
    } catch (e) {
      console.error(`Failed to index ${resource.file_name}`, e);
      errorCount++;
    }
  }

  return Response.json({ success: true, processed: unindexedResources.length, successCount, errorCount });
}
