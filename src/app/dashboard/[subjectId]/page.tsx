import { createClient } from '@/backend/supabase/server'
import { redirect } from 'next/navigation'
import SubjectChat from '@/frontend/components/chat/SubjectChat'

export default async function SubjectPage(props: { params: Promise<{ subjectId: string }> }) {
  const resolvedParams = await props.params
  const supabase = await createClient()
  
  // 1. Authenticate
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  // 2. Fetch subject details (verify ownership implicitly via RLS)
  const { data: subject, error: subjectError } = await supabase
    .from('subjects')
    .select('id, name')
    .eq('id', resolvedParams.subjectId)
    .single()

  if (subjectError || !subject) {
    redirect('/dashboard')
  }

  // 3. Fetch all resources for this subject
  const { data: resources } = await supabase
    .from('resources')
    .select('id, file_name')
    .eq('subject_id', subject.id)

  return (
    <main className="h-screen w-full flex flex-col overflow-hidden bg-white">
      {/* Header */}
      <header className="flex-none h-16 border-b border-neutral-200 px-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <a href="/dashboard" className="text-sm text-neutral-500 hover:text-black transition-colors">← Back</a>
          <h1 className="text-xl font-semibold text-neutral-900">{subject.name}</h1>
        </div>
      </header>

      {/* Two-panel layout */}
      <div className="flex-1 min-h-0 flex">
        <SubjectChat resources={resources || []} />
      </div>
    </main>
  )
}
