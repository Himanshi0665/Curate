'use client'

import { useActionState, useState } from 'react'
import { signIn, signUp, type AuthActionState } from '@/backend/actions/auth'

type Tab = 'signin' | 'signup'

const initialState: AuthActionState = { error: null }

export default function LoginPage() {
  const [tab, setTab] = useState<Tab>('signin')

  const [signInState, signInAction, signInPending] = useActionState(
    signIn,
    initialState
  )
  const [signUpState, signUpAction, signUpPending] = useActionState(
    signUp,
    initialState
  )

  const activeState = tab === 'signin' ? signInState : signUpState
  const activeAction = tab === 'signin' ? signInAction : signUpAction
  const pending = tab === 'signin' ? signInPending : signUpPending

  function switchTab(next: Tab) {
    setTab(next)
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-neutral-50 px-4">
      <div className="w-full max-w-sm">
        {/* Wordmark */}
        <div className="mb-8">
          <h1 className="text-lg font-medium text-neutral-900 tracking-tight">
            Curate
          </h1>
          <p className="mt-1 text-sm text-neutral-400">
            Your personal study workspace
          </p>
        </div>

        {/* Card */}
        <div className="border border-neutral-200 rounded-sm bg-white">
          {/* Tabs */}
          <div className="flex border-b border-neutral-200">
            <button
              id="tab-signin"
              type="button"
              onClick={() => switchTab('signin')}
              className={`flex-1 py-3 text-sm transition-colors ${
                tab === 'signin'
                  ? 'font-medium text-neutral-900 border-b-2 border-neutral-900 -mb-px'
                  : 'text-neutral-400 hover:text-neutral-600'
              }`}
            >
              Sign in
            </button>
            <button
              id="tab-signup"
              type="button"
              onClick={() => switchTab('signup')}
              className={`flex-1 py-3 text-sm transition-colors ${
                tab === 'signup'
                  ? 'font-medium text-neutral-900 border-b-2 border-neutral-900 -mb-px'
                  : 'text-neutral-400 hover:text-neutral-600'
              }`}
            >
              Create account
            </button>
          </div>

          {/* Form */}
          <div className="p-6">
            <form action={activeAction} className="flex flex-col gap-5">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="email"
                  className="text-xs font-medium text-neutral-500 uppercase tracking-wider"
                >
                  Email
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@example.com"
                  className="w-full px-3 py-2.5 text-sm border border-neutral-200 rounded-sm bg-white text-neutral-900 placeholder:text-neutral-300 focus:outline-none focus:border-neutral-400 transition-colors"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="password"
                  className="text-xs font-medium text-neutral-500 uppercase tracking-wider"
                >
                  Password
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  autoComplete={
                    tab === 'signup' ? 'new-password' : 'current-password'
                  }
                  placeholder="••••••••"
                  className="w-full px-3 py-2.5 text-sm border border-neutral-200 rounded-sm bg-white text-neutral-900 placeholder:text-neutral-300 focus:outline-none focus:border-neutral-400 transition-colors"
                />
              </div>

              {activeState?.error && (
                <p className="text-sm text-red-600 border border-red-200 bg-red-50 rounded-sm px-3 py-2">
                  {activeState.error}
                </p>
              )}

              <button
                type="submit"
                disabled={pending}
                className="mt-1 w-full py-2.5 px-4 text-sm font-medium bg-neutral-900 text-white rounded-sm hover:bg-neutral-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {pending
                  ? tab === 'signup'
                    ? 'Creating account…'
                    : 'Signing in…'
                  : tab === 'signup'
                    ? 'Create account'
                    : 'Sign in'}
              </button>
            </form>
          </div>
        </div>

        {/* Footer */}
        <p className="mt-6 text-center text-xs text-neutral-400">
          By continuing, you agree to use this workspace responsibly.
        </p>
      </div>
    </main>
  )
}
