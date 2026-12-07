import { redirect } from 'next/navigation'
import { createClient } from '@/backend/supabase/server'
import SubjectCard from '@/frontend/components/dashboard/SubjectCard'

export default async function DashboardPage(props: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const resolvedParams = props.searchParams ? await props.searchParams : {}
  const uploadError = resolvedParams.upload_error === 'true'
  const indexError = resolvedParams.index_error === 'true'

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  // Fetch the active goal and joined subjects + resources
  const { data: goals, error } = await supabase
    .from('goals')
    .select(`
      id,
      study_mode,
      academic_level,
      exam_type,
      company_name,
      deadline,
      subjects (
        id,
        name,
        resources (
          id,
          file_name
        )
      )
    `)
    .eq('user_id', user.id)
    .limit(1)

  if (error) {
    console.error('Failed to load goal:', error)
  }

  const activeGoal = goals?.[0]

  if (!activeGoal) {
    redirect('/onboarding')
  }

  // Format the title
  let goalTitle = 'Your Workspace'
  if (activeGoal.study_mode === 'school') {
    goalTitle = `Class ${activeGoal.academic_level} ${activeGoal.exam_type} Prep`
  } else if (activeGoal.study_mode === 'college') {
    goalTitle = `Semester ${activeGoal.academic_level} ${activeGoal.exam_type} Prep`
  } else if (activeGoal.study_mode === 'interview') {
    goalTitle = activeGoal.company_name 
      ? `${activeGoal.company_name} Interview Prep`
      : 'Interview Prep'
  }

  const deadlineFormatted = activeGoal.deadline 
    ? new Date(activeGoal.deadline).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      })
    : null

  return (
    <main className="min-h-screen bg-neutral-50 px-4 py-12">
      <div className="max-w-4xl mx-auto flex flex-col gap-8">
        
        {uploadError && (
          <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-sm text-sm font-medium shadow-sm">
            Some files failed to upload during onboarding. You can try adding them again below.
          </div>
        )}
        
        {indexError && !uploadError && (
          <div className="bg-amber-50 border border-amber-200 text-amber-700 px-4 py-3 rounded-sm text-sm font-medium shadow-sm">
            Some files were uploaded successfully but failed to process for chat indexing. They appear in your resources, but you cannot chat with them yet.
          </div>
        )}

        <div className="flex flex-col gap-1 border-b border-neutral-200 pb-6">
          <h1 className="text-xl font-medium text-neutral-900 tracking-tight">
            {goalTitle}
          </h1>
          {deadlineFormatted && (
            <p className="text-sm text-neutral-500">
              Target Deadline: <span className="font-medium text-neutral-700">{deadlineFormatted}</span>
            </p>
          )}
        </div>

        <div>
          <h2 className="text-sm font-medium text-neutral-500 uppercase tracking-wider mb-4">
            Subjects & Resources
          </h2>
          {(!activeGoal.subjects || activeGoal.subjects.length === 0) ? (
            <p className="text-sm text-neutral-400">No subjects found.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
              {activeGoal.subjects.map((subject: any) => (
                <SubjectCard key={subject.id} subject={subject} />
              ))}
            </div>
          )}
        </div>

      </div>
    </main>
  )
}
