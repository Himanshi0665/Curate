'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/backend/supabase/server'
import { indexPdf } from './indexPdf'

export async function uploadResources(subjectId: string, formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { success: false, error: 'Not authenticated' }
  }

  const files = formData.getAll('files') as File[]
  let hasUploadError = false
  let hasIndexError = false

  for (const file of files) {
    if (!(file instanceof File)) continue
    
    const safeFileName = file.name.replace(/[^a-zA-Z0-9.\-_]/g, '_')
    const filePath = `${user.id}/${subjectId}/${Date.now()}_${safeFileName}`

    const { error: uploadError } = await supabase.storage
      .from('resources')
      .upload(filePath, file)

    if (uploadError) {
      console.error(`Failed to upload ${file.name}:`, uploadError)
      hasUploadError = true
      continue
    }

    const { data: resourceRes, error: resourceError } = await supabase
      .from('resources')
      .insert({
        subject_id: subjectId,
        file_path: filePath,
        file_name: file.name,
      })
      .select('id')
      .single()

    if (resourceError || !resourceRes) {
      console.error(`Failed to insert resource row for ${file.name}:`, resourceError)
      hasUploadError = true
    } else {
      try {
        const buffer = await file.arrayBuffer()
        await indexPdf(resourceRes.id, buffer)
      } catch (indexError) {
        console.error(`Failed to index ${file.name}:`, indexError)
        hasIndexError = true
      }
    }
  }

  // Revalidate the dashboard page to reflect the new resources
  revalidatePath('/dashboard')

  return { 
    success: !hasUploadError, 
    error: hasUploadError ? 'Some files failed to upload' : hasIndexError ? 'Some files failed to index' : null,
    indexingError: hasIndexError
  }
}
