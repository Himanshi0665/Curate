'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/backend/supabase/server'

export type AuthActionState = {
  error: string | null
}

/**
 * Signs up a new user with email and password.
 * On success, Supabase fires the on_auth_user_created trigger which
 * auto-inserts a row into public.users.
 * Redirects to /dashboard on success.
 */
export async function signUp(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const email = formData.get('email') as string
  const password = formData.get('password') as string

  if (!email || !password) {
    return { error: 'Email and password are required.' }
  }

  if (password.length < 6) {
    return { error: 'Password must be at least 6 characters.' }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signUp({ email, password })

  if (error) {
    // Surface a clean, readable version of Supabase's error messages
    if (error.message.includes('already registered') || error.message.includes('already exists')) {
      return { error: 'An account with this email already exists. Try signing in instead.' }
    }
    return { error: error.message }
  }

  // New users always start in onboarding
  redirect('/onboarding')
}

/**
 * Signs in an existing user with email and password.
 * Redirects to /onboarding if no goal exists, or /dashboard if onboarding completed.
 */
export async function signIn(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const email = formData.get('email') as string
  const password = formData.get('password') as string

  if (!email || !password) {
    return { error: 'Email and password are required.' }
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    if (
      error.message.includes('Invalid login credentials') ||
      error.message.includes('invalid_credentials')
    ) {
      return { error: 'Incorrect email or password. Please try again.' }
    }
    return { error: error.message }
  }

  // Check if user has completed onboarding (has at least one goal)
  if (data.user) {
    const { data: goals } = await supabase
      .from('goals')
      .select('id')
      .eq('user_id', data.user.id)
      .limit(1)

    if (!goals || goals.length === 0) {
      redirect('/onboarding')
    }
  }

  redirect('/dashboard')
}

