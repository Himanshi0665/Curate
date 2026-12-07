'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { uploadResources } from '@/backend/actions/resources'

type Resource = {
  id: string
  file_name: string
}

type Subject = {
  id: string
  name: string
  resources: Resource[]
}

export default function SubjectCard({ subject }: { subject: Subject }) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function handleFileSelect(files: FileList | null) {
    if (!files || files.length === 0) return
    const pdfs = Array.from(files).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    )

    if (pdfs.length === 0) {
      setError('Please select PDF files only.')
      return
    }

    setError(null)
    startTransition(async () => {
      const formData = new FormData()
      pdfs.forEach((file) => formData.append('files', file))
      
      const result = await uploadResources(subject.id, formData)
      if (!result.success) {
        setError(result.error)
      }
    })
  }

  return (
    <div className="border border-neutral-200 rounded-sm p-4 bg-white flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <Link href={`/dashboard/${subject.id}`} className="hover:underline">
          <h3 className="text-sm font-medium text-neutral-900 uppercase tracking-wider">{subject.name}</h3>
        </Link>
        <span className="text-[11px] text-neutral-400 shrink-0 ml-2">
          {subject.resources.length === 0
            ? 'No PDFs'
            : `${subject.resources.length} file${subject.resources.length > 1 ? 's' : ''}`}
        </span>
      </div>

      {subject.resources.length > 0 && (
        <ul className="flex flex-col gap-1.5 mt-1">
          {subject.resources.map((res) => (
            <li
              key={res.id}
              className="px-2.5 py-1.5 bg-neutral-50 border border-neutral-200 rounded-sm text-xs text-neutral-700 truncate"
              title={res.file_name}
            >
              {res.file_name}
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p className="text-xs text-red-600 bg-red-50 border border-red-200 p-2 rounded-sm mt-2">
          {error}
        </p>
      )}

      <label className={`mt-2 flex items-center justify-center gap-2 px-3 py-2 border border-dashed border-neutral-300 rounded-sm bg-neutral-50 cursor-pointer hover:border-neutral-400 transition-colors ${isPending ? 'opacity-50 cursor-wait' : ''}`}>
        <svg
          className="w-3.5 h-3.5 text-neutral-400 shrink-0"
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
        <span className="text-xs text-neutral-600 font-medium">
          {isPending ? 'Uploading...' : 'Add PDF'}
        </span>
        <input
          type="file"
          accept=".pdf,application/pdf"
          multiple
          disabled={isPending}
          className="hidden"
          onChange={(e) => {
            handleFileSelect(e.target.files)
            e.target.value = '' // Reset input so same file can be selected again
          }}
        />
      </label>

      <Link
        href={`/dashboard/${subject.id}`}
        className="mt-1 flex items-center justify-center w-full px-3 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-medium rounded-sm transition-colors"
      >
        Start Studying &rarr;
      </Link>
    </div>
  )
}
