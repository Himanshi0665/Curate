'use client'

import { useState, useRef, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { completeOnboarding } from '@/backend/actions/onboarding'

type StudyMode = 'school' | 'college' | 'interview' | null

const SCHOOL_EXAM_TYPES = ['Midterms', 'Final terms', 'Unit test'] as const
const COLLEGE_EXAM_TYPES = ['Midsems', 'Endsems'] as const

// ── Reusable small components ─────────────────────────────────────────────────

function FieldLabel({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <label
      htmlFor={htmlFor}
      className="block text-xs font-medium text-neutral-500 uppercase tracking-wider mb-1.5"
    >
      {children}
    </label>
  )
}

function TextInput({
  id,
  name,
  type = 'text',
  placeholder,
  required,
  min,
  max,
  value,
  onChange,
}: {
  id: string
  name: string
  type?: string
  placeholder?: string
  required?: boolean
  min?: number
  max?: number
  value?: string | number
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void
}) {
  return (
    <input
      id={id}
      name={name}
      type={type}
      placeholder={placeholder}
      required={required}
      min={min}
      max={max}
      value={value}
      onChange={onChange}
      className="w-full px-3 py-2.5 text-sm border border-neutral-200 rounded-sm bg-white text-neutral-900 placeholder:text-neutral-300 focus:outline-none focus:border-neutral-400 transition-colors"
    />
  )
}

function ModeCard({
  label,
  selected,
  onClick,
}: {
  label: string
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-4 py-3 text-sm rounded-sm border text-left transition-colors w-full ${
        selected
          ? 'border-neutral-900 bg-neutral-900 text-white font-medium'
          : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400'
      }`}
    >
      {label}
    </button>
  )
}

function ExamTypeGrid({
  options,
  selected,
  onSelect,
}: {
  options: readonly string[]
  selected: string
  onSelect: (v: string) => void
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          onClick={() => onSelect(opt)}
          className={`py-2 px-2 text-xs rounded-sm border text-center transition-colors ${
            selected === opt
              ? 'border-neutral-900 bg-neutral-900 text-white font-medium'
              : 'border-neutral-200 bg-white text-neutral-600 hover:border-neutral-400'
          }`}
        >
          {opt}
        </button>
      ))}
    </div>
  )
}

// ── Progress indicator ────────────────────────────────────────────────────────

function ProgressBar({ step }: { step: number }) {
  return (
    <div className="flex items-center gap-2 mb-8">
      {[1, 2, 3].map((s) => (
        <div key={s} className="flex items-center gap-2">
          <div
            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs transition-colors ${
              s === step
                ? 'bg-neutral-900 text-white font-medium'
                : s < step
                  ? 'bg-neutral-200 text-neutral-500'
                  : 'border border-neutral-200 text-neutral-300'
            }`}
          >
            {s}
          </div>
          {s < 3 && (
            <div
              className={`h-px w-8 transition-colors ${s < step ? 'bg-neutral-400' : 'bg-neutral-200'}`}
            />
          )}
        </div>
      ))}
      <span className="ml-2 text-xs text-neutral-400">Step {step} of 3</span>
    </div>
  )
}

// ── Step 1: Goal ──────────────────────────────────────────────────────────────

export function Step1Goal({
  onContinue,
}: {
  onContinue: (data: Step1Data) => void
}) {
  const [mode, setMode] = useState<StudyMode>(null)
  const [academicLevel, setAcademicLevel] = useState('')
  const [examType, setExamType] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [deadline, setDeadline] = useState('')
  const [error, setError] = useState<string | null>(null)

  function handleModeChange(next: StudyMode) {
    setMode(next)
    setAcademicLevel('')
    setExamType('')
    setCompanyName('')
    setError(null)
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (!mode) {
      setError('Please select a mode of study.')
      return
    }
    if ((mode === 'school' || mode === 'college') && !academicLevel) {
      setError(
        mode === 'school'
          ? 'Please enter your class.'
          : 'Please enter your semester.'
      )
      return
    }
    if ((mode === 'school' || mode === 'college') && !examType) {
      setError('Please select an exam type.')
      return
    }

    onContinue({
      study_mode: mode,
      academic_level: academicLevel ? parseInt(academicLevel, 10) : null,
      exam_type: examType || null,
      company_name: companyName.trim() || null,
      deadline: deadline || null,
    })
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      {/* Mode of study */}
      <div>
        <FieldLabel htmlFor="mode">What are you studying for?</FieldLabel>
        <p className="text-xs text-neutral-400 mb-3">
          We'll use this to track your pace and priorities.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <ModeCard
            label="School"
            selected={mode === 'school'}
            onClick={() => handleModeChange('school')}
          />
          <ModeCard
            label="College"
            selected={mode === 'college'}
            onClick={() => handleModeChange('college')}
          />
          <ModeCard
            label="Interview / OA prep"
            selected={mode === 'interview'}
            onClick={() => handleModeChange('interview')}
          />
        </div>
      </div>

      {/* School branch */}
      {mode === 'school' && (
        <div className="flex flex-col gap-4 border-t border-neutral-100 pt-4">
          <div>
            <FieldLabel htmlFor="academic_level">Which class?</FieldLabel>
            <TextInput
              id="academic_level"
              name="academic_level"
              type="number"
              placeholder="e.g. 10"
              min={1}
              max={12}
              value={academicLevel}
              onChange={(e) => setAcademicLevel(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="exam_type">Which exam?</FieldLabel>
            <ExamTypeGrid
              options={SCHOOL_EXAM_TYPES}
              selected={examType}
              onSelect={setExamType}
            />
          </div>
        </div>
      )}

      {/* College branch */}
      {mode === 'college' && (
        <div className="flex flex-col gap-4 border-t border-neutral-100 pt-4">
          <div>
            <FieldLabel htmlFor="academic_level">Which semester?</FieldLabel>
            <TextInput
              id="academic_level"
              name="academic_level"
              type="number"
              placeholder="e.g. 4"
              min={1}
              max={12}
              value={academicLevel}
              onChange={(e) => setAcademicLevel(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="exam_type">Which exam?</FieldLabel>
            <ExamTypeGrid
              options={COLLEGE_EXAM_TYPES}
              selected={examType}
              onSelect={setExamType}
            />
          </div>
        </div>
      )}

      {/* Interview branch */}
      {mode === 'interview' && (
        <div className="flex flex-col gap-4 border-t border-neutral-100 pt-4">
          <div>
            <FieldLabel htmlFor="company_name">Which company, if any?</FieldLabel>
            <TextInput
              id="company_name"
              name="company_name"
              placeholder="e.g. Google, Jane Street — or leave blank"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
            />
            <p className="mt-1.5 text-xs text-neutral-400">Optional — skip if preparing broadly.</p>
          </div>
        </div>
      )}

      {/* Deadline — shown once a mode is picked */}
      {mode && (
        <div className="border-t border-neutral-100 pt-4">
          <FieldLabel htmlFor="deadline">Target deadline</FieldLabel>
          <TextInput
            id="deadline"
            name="deadline"
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
          />
          <p className="mt-1.5 text-xs text-neutral-400">
            Optional — we'll use this for the pace tracker.
          </p>
        </div>
      )}

      {error && (
        <p className="text-sm text-red-600 border border-red-200 bg-red-50 rounded-sm px-3 py-2">
          {error}
        </p>
      )}

      <button
        type="submit"
        className="w-full py-2.5 px-4 text-sm font-medium bg-neutral-900 text-white rounded-sm hover:bg-neutral-700 transition-colors disabled:opacity-50"
      >
        Continue
      </button>
    </form>
  )
}

// ── Types ─────────────────────────────────────────────────────────────────────

export type Step1Data = {
  study_mode: 'school' | 'college' | 'interview'
  academic_level: number | null
  exam_type: string | null
  company_name: string | null
  deadline: string | null
}

export type Subject = {
  id: string // local-only ID for list key before DB save
  name: string
}

// ── Step 2: Add subjects ──────────────────────────────────────────────────────

export function Step2Subjects({
  onContinue,
}: {
  onContinue: (subjects: Subject[]) => void
}) {
  const [inputValue, setInputValue] = useState('')
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  function addSubject() {
    const trimmed = inputValue.trim()
    if (!trimmed) return
    const duplicate = subjects.some(
      (s) => s.name.toLowerCase() === trimmed.toLowerCase()
    )
    if (duplicate) {
      setError(`"${trimmed}" is already in your list.`)
      return
    }
    setSubjects((prev) => [
      ...prev,
      { id: crypto.randomUUID(), name: trimmed },
    ])
    setInputValue('')
    setError(null)
    inputRef.current?.focus()
  }

  function removeSubject(id: string) {
    setSubjects((prev) => prev.filter((s) => s.id !== id))
    inputRef.current?.focus()
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault()
      addSubject()
    }
  }

  function handleContinue(e: React.FormEvent) {
    e.preventDefault()
    if (subjects.length === 0) {
      setError('Add at least one subject to continue.')
      return
    }
    onContinue(subjects)
  }

  return (
    <form onSubmit={handleContinue} className="flex flex-col gap-5">
      <div>
        <FieldLabel htmlFor="subject-input">Add your subjects</FieldLabel>
        <p className="text-xs text-neutral-400 mb-3">
          Add the subjects or topics you need to cover for this goal.
        </p>

        {/* Input + Add button */}
        <div className="flex gap-2">
          <input
            ref={inputRef}
            id="subject-input"
            type="text"
            autoFocus
            value={inputValue}
            onChange={(e) => {
              setInputValue(e.target.value)
              setError(null)
            }}
            onKeyDown={handleKeyDown}
            placeholder="e.g. Data Structures and Algorithms"
            className="flex-1 px-3 py-2.5 text-sm border border-neutral-200 rounded-sm bg-white text-neutral-900 placeholder:text-neutral-300 focus:outline-none focus:border-neutral-400 transition-colors"
          />
          <button
            type="button"
            onClick={addSubject}
            className="px-4 py-2.5 text-sm font-medium border border-neutral-200 rounded-sm text-neutral-700 hover:border-neutral-400 hover:bg-neutral-50 transition-colors whitespace-nowrap"
          >
            Add
          </button>
        </div>
      </div>

      {/* Subject list */}
      {subjects.length > 0 && (
        <ul className="flex flex-col divide-y divide-neutral-100 border border-neutral-200 rounded-sm overflow-hidden">
          {subjects.map((subject, index) => (
            <li
              key={subject.id}
              className="flex items-center justify-between px-3 py-2.5 bg-white"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-xs text-neutral-300 tabular-nums w-4 shrink-0">
                  {index + 1}
                </span>
                <span className="text-sm text-neutral-800 truncate">
                  {subject.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => removeSubject(subject.id)}
                aria-label={`Remove ${subject.name}`}
                className="ml-3 text-neutral-300 hover:text-neutral-600 transition-colors shrink-0 text-base leading-none"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Empty state hint */}
      {subjects.length === 0 && !error && (
        <p className="text-xs text-neutral-300 text-center py-2">
          No subjects added yet.
        </p>
      )}

      {error && (
        <p className="text-sm text-red-600 border border-red-200 bg-red-50 rounded-sm px-3 py-2">
          {error}
        </p>
      )}

      <button
        type="submit"
        className="w-full py-2.5 px-4 text-sm font-medium bg-neutral-900 text-white rounded-sm hover:bg-neutral-700 transition-colors"
      >
        Continue
      </button>
    </form>
  )
}

// ── Step 3: Resources (Upload PDFs) ──────────────────────────────────────────

export type SubjectFileMap = Record<string, File[]> // subjectId -> array of selected PDF files

export function Step3Resources({
  subjects,
  isPending,
  serverError,
  onComplete,
  onSkip,
}: {
  subjects: Subject[]
  isPending: boolean
  serverError?: string | null
  onComplete: (fileMap: SubjectFileMap) => void
  onSkip: () => void
}) {
  const [fileMap, setFileMap] = useState<SubjectFileMap>({})
  const [error, setError] = useState<string | null>(null)

  function handleFileSelect(subjectId: string, files: FileList | null) {
    if (!files || files.length === 0) return
    const newFiles = Array.from(files).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    )

    if (newFiles.length === 0) {
      setError('Please select PDF files only.')
      return
    }

    setError(null)
    setFileMap((prev) => ({
      ...prev,
      [subjectId]: [...(prev[subjectId] || []), ...newFiles],
    }))
  }

  function handleRemoveFile(subjectId: string, fileIndex: number) {
    setFileMap((prev) => {
      const updated = [...(prev[subjectId] || [])]
      updated.splice(fileIndex, 1)
      return {
        ...prev,
        [subjectId]: updated,
      }
    })
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    onComplete(fileMap)
  }

  const displayError = error || serverError

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <div>
        <FieldLabel htmlFor="resources">Upload your study materials</FieldLabel>
        <p className="text-xs text-neutral-400">
          Upload PDFs for each subject. You can always add more later.
        </p>
      </div>

      <div className="flex flex-col gap-4">
        {subjects.map((subject) => {
          const subjectFiles = fileMap[subject.id] || []
          return (
            <div
              key={subject.id}
              className="border border-neutral-200 rounded-sm p-3.5 bg-neutral-50/50 flex flex-col gap-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-neutral-800 uppercase tracking-wider">
                  {subject.name}
                </span>
                <span className="text-[11px] text-neutral-400">
                  {subjectFiles.length === 0
                    ? 'No PDFs attached'
                    : `${subjectFiles.length} file${subjectFiles.length > 1 ? 's' : ''}`}
                </span>
              </div>

              {/* Upload Drop/Button Area */}
              <label className="flex items-center justify-center gap-2 px-3 py-2 border border-dashed border-neutral-300 rounded-sm bg-white cursor-pointer hover:border-neutral-400 transition-colors">
                <svg
                  className="w-4 h-4 text-neutral-400 shrink-0"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M12 4.5v15m7.5-7.5h-15"
                  />
                </svg>
                <span className="text-xs text-neutral-600 font-medium">Choose PDF</span>
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  multiple
                  className="hidden"
                  onChange={(e) => handleFileSelect(subject.id, e.target.files)}
                />
              </label>

              {/* Attached file list */}
              {subjectFiles.length > 0 && (
                <ul className="flex flex-col gap-1.5 mt-1">
                  {subjectFiles.map((file, idx) => (
                    <li
                      key={idx}
                      className="flex items-center justify-between px-2.5 py-1.5 bg-white border border-neutral-200 rounded-sm text-xs"
                    >
                      <span className="text-neutral-700 truncate max-w-[200px]">
                        {file.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveFile(subject.id, idx)}
                        aria-label={`Remove ${file.name}`}
                        className="text-neutral-300 hover:text-neutral-600 transition-colors ml-2 text-sm leading-none"
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        })}
      </div>

      {displayError && (
        <p className="text-sm text-red-600 border border-red-200 bg-red-50 rounded-sm px-3 py-2">
          {displayError}
        </p>
      )}

      {/* Footer buttons */}
      <div className="flex flex-col gap-2 pt-2 border-t border-neutral-100">
        <button
          type="submit"
          disabled={isPending}
          className="w-full py-2.5 px-4 text-sm font-medium bg-neutral-900 text-white rounded-sm hover:bg-neutral-700 disabled:opacity-50 transition-colors"
        >
          {isPending ? 'Saving...' : 'Complete setup'}
        </button>
        <button
          type="button"
          onClick={onSkip}
          disabled={isPending}
          className="w-full py-2 px-4 text-xs font-medium text-neutral-400 hover:text-neutral-600 disabled:opacity-50 transition-colors text-center"
        >
          Skip for now
        </button>
      </div>
    </form>
  )
}

// ── Onboarding shell ──────────────────────────────────────────────────────────

export default function OnboardingForm() {
  const [step, setStep] = useState(1)
  const [step1Data, setStep1Data] = useState<Step1Data | null>(null)
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [isPending, startTransition] = useTransition()
  const [serverError, setServerError] = useState<string | null>(null)
  const router = useRouter()

  function handleStep1Continue(data: Step1Data) {
    setStep1Data(data)
    setStep(2)
  }

  function handleStep2Continue(data: Subject[]) {
    setSubjects(data)
    setStep(3)
  }

  function executeOnboarding(fileMap: SubjectFileMap) {
    setServerError(null)
    startTransition(async () => {
      const formData = new FormData()
      formData.append('step1Data', JSON.stringify(step1Data))
      formData.append('subjects', JSON.stringify(subjects))

      Object.entries(fileMap).forEach(([subjectId, files]) => {
        files.forEach((file) => {
          formData.append(`file_${subjectId}`, file)
        })
      })

      const result = await completeOnboarding(formData)

      if (!result.success) {
        setServerError(result.error)
      } else {
        if (result.uploadErrors || result.indexErrors) {
          const params = new URLSearchParams()
          if (result.uploadErrors) params.append('upload_error', 'true')
          if (result.indexErrors) params.append('index_error', 'true')
          router.push(`/dashboard?${params.toString()}`)
        } else {
          router.push('/dashboard')
        }
      }
    })
  }

  function handleStep3Complete(fileMap: SubjectFileMap) {
    executeOnboarding(fileMap)
  }

  function handleStep3Skip() {
    executeOnboarding({})
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-neutral-50 px-4 py-12">
      <div className="w-full max-w-md">
        {/* Wordmark */}
        <div className="mb-8">
          <h1 className="text-lg font-medium text-neutral-900 tracking-tight">
            Curate
          </h1>
          <p className="mt-1 text-sm text-neutral-400">
            Let's set up your workspace
          </p>
        </div>

        <ProgressBar step={step} />

        <div className="border border-neutral-200 rounded-sm bg-white p-6">
          {step === 1 && <Step1Goal onContinue={handleStep1Continue} />}
          {step === 2 && <Step2Subjects onContinue={handleStep2Continue} />}
          {step === 3 && (
            <Step3Resources
              subjects={subjects}
              isPending={isPending}
              serverError={serverError}
              onComplete={handleStep3Complete}
              onSkip={handleStep3Skip}
            />
          )}
        </div>
      </div>
    </main>
  )
}

