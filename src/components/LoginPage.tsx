import { useState } from 'react';
import { Eye, EyeOff, Loader2, Lock, User } from 'lucide-react';

interface LoginPageProps {
  onLogin: (userId: string, password: string) => Promise<{ ok: boolean; error?: string }>;
}

export function LoginPage({ onLogin }: LoginPageProps) {
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!userId.trim() || !password) {
      setError('Enter user ID and password.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await onLogin(userId.trim(), password);
      if (!res.ok) {
        setError(res.error || 'Invalid user ID or password.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f5f6f8] px-4 py-10">
      <div className="w-full max-w-[390px] rounded-2xl border border-slate-200/90 bg-white p-7 shadow-[0_4px_24px_rgba(15,23,42,0.05)] sm:p-8">
        {/* Wordmark — matches sidebar */}
        <div className="mb-7 text-center">
          <div className="text-[28px] font-bold tracking-tight text-slate-950 leading-none">
            PrepNotes
          </div>
          <div className="mt-1.5 text-[12.5px] font-medium text-slate-500">
            UPSC Principal · 09 Jan 2027
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-userid"
              className="mb-1.5 block text-[12.5px] font-semibold text-slate-700"
            >
              User ID
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="login-userid"
                type="text"
                autoComplete="username"
                autoFocus
                value={userId}
                onChange={(e) => {
                  setUserId(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Enter user ID"
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3.5 pl-10 text-[14.5px] text-slate-900 placeholder:text-slate-400 focus:border-[#2f6fed] focus:ring-2 focus:ring-blue-100 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="mb-1.5 block text-[12.5px] font-semibold text-slate-700"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Enter password"
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-10 pl-10 text-[14.5px] text-slate-900 placeholder:text-slate-400 focus:border-[#2f6fed] focus:ring-2 focus:ring-blue-100 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                aria-label="Toggle password visibility"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 px-3.5 py-2 text-[12.5px] font-medium text-rose-700 ring-1 ring-rose-200/80">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-[#2f6fed] py-2.5 text-[14.5px] font-semibold text-white shadow-xs transition hover:bg-[#245cd1] active:scale-[0.99] disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Sign In
          </button>
        </form>
      </div>
    </div>
  );
}
