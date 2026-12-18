import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Camera, Check, CheckCircle2, Globe, Trash2 } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore.js';
import { Avatar } from '../../components/Avatar.jsx';
import { PRIMARY_LANGUAGES } from '../../utils/languageUtils.js';

/**
 * Resizes an uploaded image file to max 256x256 JPEG data URI so avatars
 * stay lightweight without requiring external object storage yet.
 */
function resizeImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxSize = 256;
        const scale = Math.min(maxSize / img.width, maxSize / img.height, 1);
        const width = Math.round(img.width * scale);
        const height = Math.round(img.height * scale);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function ProfilePage() {
  const user = useAuthStore((s) => s.user);
  const languages = useAuthStore((s) => s.languages);
  const updateProfile = useAuthStore((s) => s.updateProfile);

  const fileInputRef = useRef(null);
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [preferredLanguage, setPreferredLanguage] = useState(user?.preferredLanguage || 'en');

  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  async function handleFileSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');

    if (!file.type.startsWith('image/')) {
      setError('Please select a PNG, JPEG, or WebP image.');
      return;
    }

    try {
      const dataUri = await resizeImageFile(file);
      setAvatarUrl(dataUri);
      setSuccessMessage('');
    } catch (err) {
      setError(err.message || 'Could not process selected image.');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    setIsSaving(true);

    try {
      await updateProfile({
        displayName: displayName.trim(),
        bio: bio.trim(),
        avatarUrl: avatarUrl.trim() === '' ? null : avatarUrl.trim(),
        preferredLanguage,
      });
      setSuccessMessage('Profile updated successfully.');
    } catch (err) {
      const apiError = err.response?.data?.error;
      setError(apiError?.message || 'Failed to update profile.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/60 px-4 sm:px-6 py-4">
        <div className="mx-auto max-w-2xl flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-white transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Chats
          </Link>
          <span className="text-sm font-semibold text-indigo-400">Profile Settings</span>
        </div>
      </header>

      <main className="mx-auto max-w-2xl p-4 sm:p-6 py-8">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 sm:p-8 space-y-6"
        >
          {/* Avatar header */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-slate-800">
            <Avatar src={avatarUrl || null} name={displayName || user?.username} size="xl" />
            <div className="space-y-2 flex-1">
              <h1 className="text-xl font-bold">{user?.displayName}</h1>
              <p className="text-sm text-slate-400">
                @{user?.username} · {user?.email}
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Upload Photo
                </button>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setAvatarUrl('')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {successMessage}
            </div>
          )}

          {/* Display Name */}
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1.5">Display Name</label>
            <input
              type="text"
              required
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name"
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {/* Avatar URL */}
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1.5">
              Profile Picture URL <span className="text-slate-500 font-normal">(optional)</span>
            </label>
            <input
              type="text"
              value={avatarUrl.startsWith('data:') ? '' : avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder={
                avatarUrl.startsWith('data:')
                  ? 'Uploaded image ready (or paste a new https:// URL)'
                  : 'https://example.com/avatar.jpg'
              }
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {/* Bio */}
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1.5">
              Bio <span className="text-slate-500 font-normal">(max 160 chars)</span>
            </label>
            <textarea
              rows={2}
              maxLength={160}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell others a little about yourself..."
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none resize-none"
            />
          </div>

          {/* Preferred Language */}
          <div>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-300 mb-2">
              <Globe className="h-4 w-4 text-indigo-400" />
              Preferred Language
            </label>
            <p className="text-xs text-slate-400 mb-3">
              Incoming messages from other users will be automatically translated into this language.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {PRIMARY_LANGUAGES.map((lang) => {
                const selected = preferredLanguage === lang.code;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => setPreferredLanguage(lang.code)}
                    className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition cursor-pointer ${
                      selected
                        ? 'border-indigo-500 bg-indigo-500/15 text-white'
                        : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold">{lang.name}</p>
                      <p className="text-xs text-slate-400">{lang.nativeName}</p>
                    </div>
                    {selected && <Check className="h-4 w-4 text-indigo-400 shrink-0" />}
                  </button>
                );
              })}
            </div>

            {languages.length > 0 && (
              <div className="mt-3">
                <label className="block text-xs text-slate-400 mb-1">
                  Or choose another supported language
                </label>
                <select
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
                >
                  {languages.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.name} ({lang.nativeName})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 transition cursor-pointer"
            >
              {isSaving ? 'Saving changes...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
