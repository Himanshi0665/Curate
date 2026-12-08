'use client'

import { useState, useRef, useEffect } from 'react'
import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport, isTextUIPart, type UIMessage } from 'ai'

type Resource = {
  id: string
  file_name: string
}

type CitationSource = {
  index: number
  id: string
  file_name: string
  page_number: number
}

// A chat message whose metadata carries the citation sources sent by /api/chat
type ChatMessage = UIMessage<{ sources?: CitationSource[] }>

// A citation marker: [1], [1, 2], [Source 1] or [Source 1, Source 2]
const CITATION_PATTERN = /\[((?:Source\s*)?\d+(?:\s*,\s*(?:Source\s*)?\d+)*)\]/gi

// Join the text parts of a message into one string
function getMessageText(m: ChatMessage) {
  return m.parts.filter(isTextUIPart).map((part) => part.text).join('')
}

export default function SubjectChat({ resources }: { resources: Resource[] }) {
  // Select all resources by default
  const [activeResourceIds, setActiveResourceIds] = useState<string[]>(
    resources.map((r) => r.id)
  )

  const [transport] = useState(
    () => new DefaultChatTransport<ChatMessage>({ api: '/api/chat' })
  )
  const { messages, sendMessage, regenerate, status, error } = useChat<ChatMessage>({ transport })
  const isLoading = status === 'submitted' || status === 'streaming'
  
  const [localInput, setLocalInput] = useState('')

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!localInput.trim() || isLoading) return
    
    sendMessage(
      { text: localInput },
      { body: { activeResourceIds } }
    )

    setLocalInput('')
  }

  // Re-send the last question after a failed request
  const handleRetry = () => {
    if (isLoading) return
    regenerate({ body: { activeResourceIds } })
  }

  const messagesEndRef = useRef<HTMLDivElement>(null)

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  function toggleResource(id: string) {
    setActiveResourceIds(prev => 
      prev.includes(id) ? prev.filter(rid => rid !== id) : [...prev, id]
    )
  }

  // Replace citation markers with badges using message metadata.
  // Recognizes [1], [1, 2], [Source 1] and [Source 1, Source 2].
  // Numbers that don't match a real source are dropped (no fake badges).
  function renderContentWithCitations(m: ChatMessage) {
    const content = getMessageText(m)
    const latestSources = m.metadata?.sources || []

    // The capture group makes split() put each marker's inner text at the odd indexes
    const parts = content.split(CITATION_PATTERN)

    return parts.map((part: string, i: number) => {
      if (i % 2 === 0) return <span key={i}>{part}</span>

      const numbers = [...new Set((part.match(/\d+/g) || []).map(n => parseInt(n, 10)))]
      return numbers.map((index) => {
        const source = latestSources.find(s => s.index === index)
        if (!source) return null
        return (
          <span key={`${i}-${index}`} className="inline-flex items-center mx-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-neutral-200 text-neutral-600 cursor-help" title={`Source Context`}>
            {source.file_name}, p. {source.page_number}
          </span>
        )
      })
    })
  }

  return (
    <>
      {/* Left Panel: Checklist */}
      <aside className="w-72 border-r border-neutral-200 bg-neutral-50 flex flex-col">
        <div className="p-6 border-b border-neutral-200">
          <h2 className="text-xs font-semibold text-neutral-900 uppercase tracking-wider">Resources in Scope</h2>
          <p className="text-xs text-neutral-500 mt-1.5 leading-relaxed">Select the PDFs to search.</p>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-1">
          {resources.length === 0 ? (
            <p className="text-sm text-neutral-400 p-2">No PDFs uploaded yet.</p>
          ) : (
            resources.map(r => (
              <label key={r.id} className="flex items-start gap-3 p-2.5 rounded-md hover:bg-neutral-200/50 cursor-pointer group transition-colors">
                <input 
                  type="checkbox" 
                  className="mt-0.5 rounded-sm border-neutral-300 text-black focus:ring-black"
                  checked={activeResourceIds.includes(r.id)}
                  onChange={() => toggleResource(r.id)}
                />
                <span className="text-sm text-neutral-700 group-hover:text-black line-clamp-2 leading-snug">
                  {r.file_name}
                </span>
              </label>
            ))
          )}
        </div>
      </aside>

      {/* Right Panel: Chat */}
      <section className="flex-1 flex flex-col bg-white min-w-0">
        <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6">
          {messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-3">
              <h3 className="text-lg font-medium text-neutral-900">Ask a question about your selected study material.</h3>
              <p className="text-sm text-neutral-500">Answers are grounded only in your uploaded resources.</p>
            </div>
          )}
          
          {messages.map((m) => {
            const hasContent = getMessageText(m).trim().length > 0;
            if (m.role === 'assistant' && !hasContent) return null;
            
            return (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] rounded-xl px-5 py-4 text-[15px] ${m.role === 'user' ? 'bg-neutral-900 text-white' : 'bg-white border border-neutral-200 text-neutral-900 shadow-sm'}`}>
                  <div className="whitespace-pre-wrap leading-relaxed">{m.role === 'user' ? getMessageText(m) : renderContentWithCitations(m)}</div>
                </div>
              </div>
            )
          })}
          {error && (
            <div className="flex justify-start">
              <div className="flex items-center gap-3 rounded-xl px-5 py-3 text-sm bg-red-50 border border-red-200 text-red-700">
                <span>Something went wrong. Please try again.</span>
                <button
                  type="button"
                  onClick={handleRetry}
                  disabled={isLoading}
                  className="font-medium underline hover:text-red-900 disabled:opacity-50"
                >
                  Try again
                </button>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="p-4 md:p-6 bg-white border-t border-neutral-100">
          <form onSubmit={handleFormSubmit} className="relative max-w-4xl mx-auto flex shadow-sm rounded-lg">
            <input
              value={localInput}
              onChange={(e) => setLocalInput(e.target.value)}
              placeholder="Ask anything about the selected resources..."
              className="w-full pl-5 pr-24 py-4 bg-white border border-neutral-300 rounded-lg text-base text-neutral-900 focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent placeholder:text-neutral-400 transition-shadow"
              disabled={isLoading || resources.length === 0}
            />
            <button 
              type="submit" 
              disabled={isLoading || !localInput.trim() || resources.length === 0}
              className="absolute right-2 top-2 bottom-2 px-6 bg-neutral-900 hover:bg-black text-white text-sm font-medium rounded-md disabled:opacity-50 transition-colors"
            >
              {isLoading ? '...' : 'Send'}
            </button>
          </form>
        </div>
      </section>
    </>
  )
}
