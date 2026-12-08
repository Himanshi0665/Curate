'use client'

import { useState, useRef, useEffect } from 'react'
import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport, isTextUIPart, type UIMessage } from 'ai'
import Markdown, { type Components } from 'react-markdown'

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

// Citations inside Markdown: before rendering, each marker becomes an empty
// Markdown link to "#cite-1-2" (the source numbers). The custom <a> renderer
// below turns those links into badges. This keeps badges working inside bold
// text, lists and headings, without allowing any raw HTML.
const CITE_HREF_PREFIX = '#cite-'

// Code blocks (```...```) and inline code (`...`) are left untouched
const CODE_PATTERN = /(```[\s\S]*?```|`[^`\n]*`)/

function citationsToLinks(text: string) {
  return text
    .split(CODE_PATTERN)
    .map((piece, i) => {
      if (i % 2 === 1) return piece // odd indexes are code (from the capture group)
      return piece.replace(CITATION_PATTERN, (_marker, inner: string) => {
        const numbers = [...new Set(inner.match(/\d+/g) || [])]
        return `[](${CITE_HREF_PREFIX}${numbers.join('-')})`
      })
    })
    .join('')
}

// Tailwind's reset removes list bullets, heading sizes etc., so style Markdown here
const MARKDOWN_CLASSES = [
  'leading-relaxed space-y-3',
  '[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-1',
  '[&_h1]:text-lg [&_h1]:font-semibold [&_h2]:text-base [&_h2]:font-semibold [&_h3]:font-semibold',
  '[&_strong]:font-semibold [&_em]:italic',
  '[&_code]:font-mono [&_code]:text-[13px] [&_code]:bg-neutral-100 [&_code]:px-1 [&_code]:py-0.5 [&_code]:rounded',
  '[&_pre]:bg-neutral-100 [&_pre]:p-3 [&_pre]:rounded-lg [&_pre]:overflow-x-auto [&_pre_code]:bg-transparent [&_pre_code]:p-0',
  '[&_blockquote]:border-l-2 [&_blockquote]:border-neutral-300 [&_blockquote]:pl-3 [&_blockquote]:text-neutral-600',
].join(' ')

function markdownComponents(sources: CitationSource[]): Components {
  return {
    a: ({ href, children }) => {
      if (href?.startsWith(CITE_HREF_PREFIX)) {
        const numbers = href.slice(CITE_HREF_PREFIX.length).split('-').map(n => parseInt(n, 10))
        // Numbers that don't match a real source are dropped (no fake badges)
        return numbers.map((index) => {
          const source = sources.find(s => s.index === index)
          if (!source) return null
          return (
            <span key={index} className="inline-flex items-center mx-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-neutral-200 text-neutral-600 cursor-help" title={`Source Context`}>
              {source.file_name}, p. {source.page_number}
            </span>
          )
        })
      }
      // Ordinary links: open in a new tab, without giving the new page access to this one
      return (
        <a href={href} target="_blank" rel="noopener noreferrer" className="underline">
          {children}
        </a>
      )
    }
  }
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

  // Show the typing indicator until the first words of the answer arrive.
  // (status can already be 'streaming' before any text, e.g. while the model thinks.)
  const lastMessage = messages[messages.length - 1]
  const answerHasText = lastMessage?.role === 'assistant' && getMessageText(lastMessage).trim().length > 0
  const isWaitingForAnswer = isLoading && !answerHasText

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
  }, [messages, isWaitingForAnswer])

  function toggleResource(id: string) {
    setActiveResourceIds(prev => 
      prev.includes(id) ? prev.filter(rid => rid !== id) : [...prev, id]
    )
  }

  // Render an assistant answer as Markdown, with citation markers turned into badges.
  // skipHtml drops any raw HTML: answers can quote untrusted PDF text.
  function renderAssistantMarkdown(m: ChatMessage) {
    return (
      <div className={MARKDOWN_CLASSES}>
        <Markdown skipHtml components={markdownComponents(m.metadata?.sources || [])}>
          {citationsToLinks(getMessageText(m))}
        </Markdown>
      </div>
    )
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
                  {m.role === 'user' ? (
                    <div className="whitespace-pre-wrap leading-relaxed">{getMessageText(m)}</div>
                  ) : (
                    renderAssistantMarkdown(m)
                  )}
                </div>
              </div>
            )
          })}
          {isWaitingForAnswer && (
            <div className="flex justify-start" role="status" aria-live="polite">
              <div className="flex items-center gap-3 rounded-xl px-5 py-4 text-[15px] bg-white border border-neutral-200 text-neutral-500 shadow-sm">
                <span className="flex items-center gap-1" aria-hidden="true">
                  <span className="h-1.5 w-1.5 rounded-full bg-neutral-400 animate-bounce [animation-delay:-0.3s]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-neutral-400 animate-bounce [animation-delay:-0.15s]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-neutral-400 animate-bounce" />
                </span>
                <span>Thinking…</span>
              </div>
            </div>
          )}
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
