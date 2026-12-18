import { useEffect, useRef, useState } from 'react';
import { Globe, Send } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore.js';
import { useSocket } from '../../context/SocketContext.jsx';
import { PRIMARY_LANGUAGES } from '../../utils/languageUtils.js';

export function MessageComposer({ conversationId }) {
  const languages = useAuthStore((s) => s.languages);
  const { sendMessage, emitTypingStart, emitTypingStop, isConnected } = useSocket();

  const [text, setText] = useState('');
  const [inputLanguage, setInputLanguage] = useState('auto');
  const [isSending, setIsSending] = useState(false);

  const isTypingRef = useRef(false);
  const stopTimerRef = useRef(null);

  const stopTyping = () => {
    if (stopTimerRef.current) {
      clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
    if (isTypingRef.current) {
      isTypingRef.current = false;
      emitTypingStop(conversationId);
    }
  };

  useEffect(() => {
    setText('');
    return () => {
      stopTyping();
    };
  }, [conversationId]);

  function handleTextChange(e) {
    const val = e.target.value;
    setText(val);

    if (val.trim().length > 0) {
      if (!isTypingRef.current) {
        isTypingRef.current = true;
        emitTypingStart(conversationId);
      }
      if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
      stopTimerRef.current = setTimeout(() => {
        isTypingRef.current = false;
        emitTypingStop(conversationId);
      }, 2200);
    } else {
      stopTyping();
    }
  }

  async function handleSubmit(e) {
    if (e) e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || isSending) return;

    stopTyping();
    setText('');
    setIsSending(true);
    try {
      await sendMessage({ conversationId, text: trimmed, inputLanguage });
    } finally {
      setIsSending(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  }

  const languageOptions = languages?.length ? languages : PRIMARY_LANGUAGES;

  return (
    <form
      onSubmit={handleSubmit}
      className="border-t border-slate-800 bg-slate-900/60 px-4 sm:px-6 py-3 space-y-2"
    >
      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
        <label className="inline-flex items-center gap-1.5">
          <Globe className="h-3.5 w-3.5 text-indigo-400" />
          <span>Input language:</span>
          <select
            value={inputLanguage}
            onChange={(e) => setInputLanguage(e.target.value)}
            aria-label="Select input language"
            className="rounded-md border border-slate-700 bg-slate-950 px-2 py-0.5 text-[11px] text-slate-200 focus:border-indigo-500 focus:outline-none"
          >
            <option value="auto">Auto-detect (with profile fallback)</option>
            {languageOptions.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.name} ({lang.nativeName})
              </option>
            ))}
          </select>
        </label>

        {!isConnected && (
          <span className="text-amber-400">Reconnecting... (REST fallback active)</span>
        )}
      </div>

      <div className="flex items-end gap-2.5">
        <textarea
          rows={1}
          maxLength={4000}
          value={text}
          onChange={handleTextChange}
          onKeyDown={handleKeyDown}
          placeholder="Type a message in any language... (Enter to send)"
          className="flex-1 max-h-32 min-h-[42px] resize-none rounded-xl border border-slate-700/80 bg-slate-950 px-4 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!text.trim() || isSending}
          aria-label="Send message"
          className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-40 transition cursor-pointer"
        >
          <Send className="h-4 w-4" />
        </button>
      </div>
    </form>
  );
}
