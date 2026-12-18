import { useState } from 'react';
import { AlertTriangle, Eye, Languages, Loader2, RefreshCw } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore.js';
import { useChatStore } from '../../store/useChatStore.js';
import { useSocket } from '../../context/SocketContext.jsx';
import { MessageStatusIcon } from '../../components/MessageStatusIcon.jsx';
import { formatLanguageName } from '../../utils/languageUtils.js';

function formatMessageTime(isoDate) {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function MessageBubble({ message, isOwn }) {
  const viewerLanguage = useAuthStore((s) => s.user?.preferredLanguage || 'en');
  const languages = useAuthStore((s) => s.languages);
  const retryTranslation = useChatStore((s) => s.retryTranslation);
  const { retrySendMessage } = useSocket();

  const [showOriginal, setShowOriginal] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [retryError, setRetryError] = useState('');

  const hasTranslation =
    !isOwn &&
    Boolean(message.translatedText) &&
    message.translatedText !== message.originalText;

  const needsOnDemandOrRetry =
    !isOwn &&
    !message.translatedText &&
    message.originalLanguage &&
    message.originalLanguage !== viewerLanguage;

  const isFailed = message.translationStatus === 'failed';

  const displayedText = isOwn
    ? message.originalText
    : hasTranslation && !showOriginal
      ? message.translatedText
      : message.originalText;

  const sourceLanguageLabel = formatLanguageName(message.originalLanguage, languages);
  const targetLanguageLabel = formatLanguageName(viewerLanguage, languages);

  async function handleRetry() {
    setIsRetrying(true);
    setRetryError('');
    try {
      await retryTranslation(message.conversationId, message.id, viewerLanguage);
    } catch (err) {
      setRetryError(
        err.response?.data?.error?.message || 'Translation still unavailable'
      );
    } finally {
      setIsRetrying(false);
    }
  }

  return (
    <div className={`flex w-full ${isOwn ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[85%] sm:max-w-[72%] rounded-2xl px-4 py-2.5 shadow-xs ${
          isOwn
            ? 'bg-indigo-600 text-white rounded-br-sm'
            : 'bg-slate-800/90 border border-slate-700/70 text-slate-100 rounded-bl-sm'
        }`}
      >
        {/* Clear distinction badge for translated incoming messages */}
        {hasTranslation && (
          <div className="mb-1.5 flex items-center justify-between gap-3 border-b border-slate-700/60 pb-1 text-[11px]">
            <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
              <Languages className="h-3 w-3 shrink-0" />
              {showOriginal
                ? `Original (${sourceLanguageLabel})`
                : `Translated from ${sourceLanguageLabel}`}
            </span>

            <button
              type="button"
              onClick={() => setShowOriginal((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-indigo-300 hover:bg-slate-700/70 hover:text-indigo-200 transition cursor-pointer"
            >
              <Eye className="h-3 w-3" />
              {showOriginal ? 'Show Translation' : 'Show Original'}
            </button>
          </div>
        )}

        <p dir="auto" className="text-sm leading-relaxed whitespace-pre-wrap break-words">
          {displayedText}
        </p>

        {/* Graceful failure or language-switch on-demand translation banner */}
        {needsOnDemandOrRetry && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
            <span className="inline-flex items-center gap-1">
              <AlertTriangle className="h-3 w-3 shrink-0 text-amber-400" />
              {isFailed
                ? 'Translation failed — showing original'
                : `Original in ${sourceLanguageLabel}`}
            </span>

            <button
              type="button"
              disabled={isRetrying}
              onClick={handleRetry}
              className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 font-medium text-amber-100 hover:bg-amber-500/30 disabled:opacity-50 transition cursor-pointer"
            >
              {isRetrying ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <RefreshCw className="h-3 w-3" />
              )}
              {isFailed ? 'Retry' : `Translate to ${targetLanguageLabel}`}
            </button>
          </div>
        )}

        {retryError && <p className="mt-1 text-[11px] text-rose-300">{retryError}</p>}
        {isOwn && message.messageStatus === 'failed' && (
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-rose-200">
            <span>{message.sendError || 'Failed to send'}</span>
            <button
              type="button"
              onClick={() => retrySendMessage(message)}
              className="inline-flex items-center gap-1 rounded bg-rose-500/30 px-2 py-0.5 font-medium text-white hover:bg-rose-500/40 cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        )}

        <div
          className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] ${
            isOwn ? 'text-indigo-200/85' : 'text-slate-400'
          }`}
        >
          <span className="uppercase tracking-wide opacity-80">
            {message.originalLanguage}
            {message.languageSource === 'auto' ? ' · auto' : ''}
          </span>
          <span>·</span>
          <span>{formatMessageTime(message.createdAt)}</span>
          {isOwn && <MessageStatusIcon status={message.messageStatus} />}
        </div>
      </div>
    </div>
  );
}
