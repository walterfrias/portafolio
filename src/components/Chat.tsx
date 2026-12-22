import { useEffect, useRef, useState } from 'react';

type Message = { role: 'user' | 'assistant'; content: string };

const SUGGESTIONS = [
  'What has Walter built?',
  'Is he available for freelance work?',
  '¿Qué problemas reales resolvió?',
];

// Keep in sync with MAX_TURNS in src/pages/api/chat.ts (must be odd so history starts with a user turn).
const MAX_HISTORY = 19;

// On touch screens, focusing the input pops the keyboard (and on iOS zooms the page),
// so only autofocus where there's a real pointer.
const canAutoFocus = () => window.matchMedia('(pointer: fine)').matches;

export default function Chat() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open && canAutoFocus()) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  function close() {
    setOpen(false);
    toggleRef.current?.focus();
  }

  async function send(text: string) {
    const content = text.trim();
    if (!content || loading) return;

    const history = [...messages, { role: 'user' as const, content }];
    setMessages([...history, { role: 'assistant', content: '' }]);
    setInput('');
    setLoading(true);

    const appendToReply = (chunk: string) =>
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        return [...prev.slice(0, -1), { ...last, content: last.content + chunk }];
      });

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history.slice(-MAX_HISTORY) }),
      });

      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null);
        appendToReply(data?.error ?? 'Something went wrong. Please try again later.');
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        appendToReply(decoder.decode(value, { stream: true }));
      }
    } catch {
      appendToReply('Network error. Please check your connection and try again.');
    } finally {
      // The API rejects empty turns, so never keep one in the history.
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        return last.content ? prev : [...prev.slice(0, -1), { ...last, content: 'No response. Please try again.' }];
      });
      setLoading(false);
      if (canAutoFocus()) inputRef.current?.focus();
    }
  }

  return (
    <>
      <button
        ref={toggleRef}
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        aria-controls="portfolio-chat"
        className="field-chip fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full border border-accent/40 px-5 py-3 text-xs font-semibold uppercase tracking-widest shadow-lg shadow-black/20 transition-colors duration-200 hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
      >
        {open ? (
          'Close'
        ) : (
          <>
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <span className="nav-glow" style={{ animationDelay: '2.8s' }}>Ask about me</span>
          </>
        )}
      </button>

      {open && (
        <div
          id="portfolio-chat"
          role="dialog"
          aria-label="Chat about Walter"
          onKeyDown={(e) => e.key === 'Escape' && close()}
          className="fixed bottom-20 right-5 z-50 flex h-[min(32rem,calc(100dvh-7rem))] w-[calc(100vw-2.5rem)] max-w-sm flex-col overflow-hidden rounded-xl border border-line-strong bg-canvas shadow-2xl shadow-black/60"
        >
          <div className="border-b border-line px-4 py-3">
            <p className="text-sm font-semibold text-ink">Ask about Walter</p>
            <p className="text-xs text-muted">AI assistant · answers may contain mistakes</p>
          </div>

          <div ref={listRef} aria-live="polite" className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            {messages.length === 0 && (
              <div className="flex flex-col gap-2">
                <p className="mb-1 text-sm text-ink-soft">
                  Hi! Ask me about Walter's projects, skills or availability.
                </p>
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    className="w-fit rounded-full border border-secondary/40 px-3 py-1.5 text-left text-xs text-secondary transition-colors duration-200 hover:border-secondary hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            {messages.map((m, i) => (
              <div
                key={i}
                className={`max-w-[85%] whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-sm leading-relaxed ${
                  m.role === 'user' ? 'ml-auto bg-accent/10 text-ink' : 'bg-line/60 text-ink-soft'
                }`}
              >
                {m.content || <span className="text-muted">Thinking…</span>}
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="flex items-end gap-2 border-t border-line p-3"
          >
            <label htmlFor="chat-input" className="sr-only">
              Your question
            </label>
            <textarea
              id="chat-input"
              ref={inputRef}
              rows={1}
              maxLength={1000}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
              placeholder="Type a question…"
              className="max-h-28 flex-1 resize-none rounded-lg border border-line-strong bg-surface px-3 py-2 text-base sm:text-sm text-ink placeholder:text-faint focus:border-accent/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent text-canvas transition-opacity duration-200 hover:bg-accent-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:opacity-40"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </button>
          </form>
        </div>
      )}
    </>
  );
}
