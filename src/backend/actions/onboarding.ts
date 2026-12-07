'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/backend/supabase/server'
import { indexPdf } from './indexPdf'

export type OnboardingResult = {
  success: boolean
  error: string | null
  uploadErrors: boolean
  indexErrors: boolean
}

export async function completeOnboarding(formData: FormData): Promise<OnboardingResult> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { success: false, error: 'Not authenticated', uploadErrors: false, indexErrors: false }
  }

  const step1DataRaw = formData.get('step1Data')
  const subjectsRaw = formData.get('subjects')

  if (!step1DataRaw || !subjectsRaw) {
    return { success: false, error: 'Missing onboarding data', uploadErrors: false, indexErrors: false }
  }

  const step1Data = JSON.parse(step1DataRaw as string)
  const subjects = JSON.parse(subjectsRaw as string) // Array of { id: string, name: string }

  // 1. Insert Goal
  const { data: goal, error: goalError } = await supabase
    .from('goals')
    .insert({
      user_id: user.id,
      study_mode: step1Data.study_mode,
      academic_level: step1Data.academic_level,
      exam_type: step1Data.exam_type,
      company_name: step1Data.company_name,
      deadline: step1Data.deadline,
    })
    .select('id')
    .single()

  if (goalError) {
    console.error('Goal insert error:', goalError)
    return { success: false, error: 'Failed to create your goal. Please try again.', uploadErrors: false, indexErrors: false }
  }

  // 2. Insert Subjects
  // We use the client-generated UUIDs so we can easily map files to them later.
  const subjectsToInsert = subjects.map((s: { id: string; name: string }) => ({
    id: s.id, 
    goal_id: goal.id,
    name: s.name,
  }))

  const { error: subjectsError } = await supabase
    .from('subjects')
    .insert(subjectsToInsert)

  if (subjectsError) {
    console.error('Subjects insert error:', subjectsError)
    // Clean up the goal we just created
    await supabase.from('goals').delete().eq('id', goal.id)
    return { success: false, error: 'Failed to save subjects. Please try again.', uploadErrors: false, indexErrors: false }
  }

  // 3. Upload Files & Insert Resources
  let hasUploadError = false
  let hasIndexError = false

  // We iterate over the subjects because we stored files in FormData with keys `file_${subject.id}`
  for (const subject of subjects) {
    const files = formData.getAll(`file_${subject.id}`) as File[]
    
    for (const file of files) {
      if (!(file instanceof File)) continue
      
      // File path: {user_id}/{subject_id}/{timestamp}_{filename}
      // This matches the Storage RLS policy checking (storage.foldername(name))[1]
      const safeFileName = file.name.replace(/[^a-zA-Z0-9.\-_]/g, '_')
      const filePath = `${user.id}/${subject.id}/${Date.now()}_${safeFileName}`

      // Upload to Storage bucket
      const { error: uploadError } = await supabase.storage
        .from('resources')
        .upload(filePath, file)

      if (uploadError) {
        console.error(`Failed to upload ${file.name}:`, uploadError)
        hasUploadError = true
        continue // Skip to next file
      }

      // Insert Resource row
      const { data: resourceRes, error: resourceError } = await supabase
        .from('resources')
        .insert({
          subject_id: subject.id,
          file_path: filePath,
          file_name: file.name,
        })
        .select('id')
        .single()

      if (resourceError || !resourceRes) {
        console.error(`Failed to insert resource row for ${file.name}:`, resourceError)
        hasUploadError = true
        // Best effort: we could delete from storage here, but omitting for simplicity/resilience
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
  }

  // Return success. The client handles the redirect.
  return { success: true, error: null, uploadErrors: hasUploadError, indexErrors: hasIndexError }
}
