import { redirect } from 'next/navigation'
import { createClient } from '@/backend/supabase/server'

export default async function HomePage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  // Check if user has completed onboarding (has at least one goal)
  const { data: goals } = await supabase
    .from('goals')
    .select('id')
    .eq('user_id', user.id)
    .limit(1)

  if (!goals || goals.length === 0) {
    redirect('/onboarding')
  }

  redirect('/dashboard')
}

