import { useEffect, useState } from 'react';
import { Loader2, MessageSquarePlus, Search, X } from 'lucide-react';
import * as userApi from '../../api/userApi.js';
import { useChatStore } from '../../store/useChatStore.js';
import { Avatar } from '../../components/Avatar.jsx';
import { formatLanguageName } from '../../utils/languageUtils.js';

export function UserSearchModal({ isOpen, onClose }) {
  const startDirectChat = useChatStore((s) => s.startDirectChat);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [startingUserId, setStartingUserId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setResults([]);
      setError('');
      return;
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const trimmed = query.trim();

    if (trimmed.length < 2) {
      setResults([]);
      setIsSearching(false);
      setError('');
      return undefined;
    }

    let cancelled = false;
    setIsSearching(true);
    setError('');

    const timer = setTimeout(async () => {
      try {
        const users = await userApi.searchUsers(trimmed);
        if (!cancelled) {
          setResults(users);
          setIsSearching(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.response?.data?.error?.message || 'Failed to search users');
          setIsSearching(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, isOpen]);

  if (!isOpen) return null;

  async function handleStartChat(userId) {
    setStartingUserId(userId);
    setError('');
    try {
      await startDirectChat(userId);
      onClose();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Could not start conversation');
    } finally {
      setStartingUserId(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-100">Find People to Chat</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-800">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, username, or exact email..."
              className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-10 pr-4 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="max-h-80 overflow-y-auto p-3 space-y-1.5">
          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          {query.trim().length < 2 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              Type at least 2 characters to search by name or email.
            </div>
          ) : isSearching ? (
            <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
              Searching users...
            </div>
          ) : results.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              No matching users found for &ldquo;{query.trim()}&rdquo;.
            </div>
          ) : (
            results.map((person) => (
              <div
                key={person.id}
                className="flex items-center justify-between gap-3 rounded-xl p-2.5 hover:bg-slate-800/70 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    src={person.avatarUrl}
                    name={person.displayName}
                    size="md"
                    showStatus
                    isOnline={person.isOnline}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-100 truncate">
                      {person.displayName}
                    </p>
                    <p className="text-xs text-slate-400 truncate">
                      @{person.username} · {formatLanguageName(person.preferredLanguage)}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={startingUserId === person.id}
                  onClick={() => handleStartChat(person.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 transition shrink-0 cursor-pointer"
                >
                  {startingUserId === person.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <MessageSquarePlus className="h-3.5 w-3.5" />
                  )}
                  Chat
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
