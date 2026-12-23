import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  User as UserIcon,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { FormError, FormField, formInputCls, FormSegmented } from './FormPrimitives';

type AuthMode = 'login' | 'signup' | 'reset';

function mapAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing.';
    case 'auth/popup-blocked':
      return 'Pop-up was blocked by your browser. Please allow pop-ups and retry.';
    case 'auth/network-request-failed':
      return 'Network error. Check your internet connection or continue offline.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet in Firebase Console (Authentication → Sign-in method → Email/Password). Use Google Sign-In for now or enable it in your Firebase project.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

interface AuthScreenProps {
  unverifiedUser?: User | null;
  onVerified?: () => void;
  onSignOut?: () => void;
  onContinueOffline: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  unverifiedUser,
  onVerified,
  onSignOut,
  onContinueOffline,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [notice, setNotice] = useState<string | undefined>();

  const handleGoogleSignIn = async () => {
    setError(undefined);
    setNotice(undefined);
    setBusy(true);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    setNotice(undefined);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Please enter your email address.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'reset') {
        await sendPasswordResetEmail(auth, cleanEmail);
        setNotice('Password reset link sent. Check your inbox (and spam folder).');
      } else if (mode === 'signup') {
        if (!name.trim()) {
          setError('Please enter your full name.');
          setBusy(false);
          return;
        }
        if (password.length < 6) {
          setError('Password must be at least 6 characters long.');
          setBusy(false);
          return;
        }
        if (password !== confirmPassword) {
          setError('Passwords do not match.');
          setBusy(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateProfile(cred.user, { displayName: name.trim() });
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Verification resend button remains available on the next screen
        }
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedUser) return;
    setError(undefined);
    setNotice(undefined);
    setBusy(true);
    try {
      await sendEmailVerification(unverifiedUser);
      setNotice('Verification email sent again. Check your inbox.');
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    if (!unverifiedUser) return;
    setError(undefined);
    setNotice(undefined);
    setBusy(true);
    try {
      await reload(unverifiedUser);
      if (auth.currentUser?.emailVerified) {
        // Force fresh ID token so Firestore rules see email_verified: true
        await auth.currentUser.getIdToken(true);
        onVerified?.();
      } else {
        setError('Your email is not verified yet. Click the link in your inbox, then tap Check Again.');
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#090a14] px-4 py-8 text-slate-100">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,_rgba(20,184,166,0.18),_rgba(168,85,247,0.12)_45%,_transparent_75%)]" />

      <div className="relative w-full max-w-md space-y-5">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <img src="/icon.svg" alt="Khata" className="h-14 w-14 rounded-2xl shadow-xl shadow-teal-950/40" />
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-white">Khata</h1>
          <p className="mt-1 text-sm text-slate-400">
            Multi-currency personal finance · Synced &amp; offline-ready
          </p>
        </div>

        {/* Auth Card */}
        <div className="rounded-3xl border border-white/12 bg-[#121424]/95 p-6 shadow-2xl backdrop-blur-md space-y-4">
          {unverifiedUser ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-500/20 text-teal-300">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">Verify your email</h2>
                  <p className="mt-1 text-xs text-slate-400">
                    We sent a verification link to{' '}
                    <span className="font-semibold text-slate-200">{unverifiedUser.email}</span>.
                    Verify to unlock private cloud sync across your Android app and web.
                  </p>
                </div>
              </div>

              <FormError message={error} />
              {notice && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/12 px-3 py-2.5 text-xs text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
                  <span>{notice}</span>
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCheckVerified}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-purple-600 text-xs font-bold text-white transition hover:opacity-95 disabled:opacity-50"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  <span>I&apos;ve Verified — Continue</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResendVerification}
                  className="h-10 w-full rounded-xl border border-white/12 bg-white/[0.03] text-xs font-semibold text-slate-200 transition hover:bg-white/[0.07] disabled:opacity-50"
                >
                  Resend Verification Email
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="w-full py-1.5 text-xs font-medium text-slate-400 hover:text-white"
                >
                  Use a different account
                </button>
              </div>
            </div>
          ) : (
            <>
              {mode !== 'reset' && (
                <FormSegmented<AuthMode>
                  value={mode}
                  onChange={(next) => {
                    setMode(next);
                    setError(undefined);
                    setNotice(undefined);
                  }}
                  options={[
                    { value: 'login', label: 'Sign In', activeClass: 'bg-teal-600' },
                    { value: 'signup', label: 'Create Account', activeClass: 'bg-purple-600' },
                  ]}
                />
              )}

              {mode === 'reset' && (
                <div>
                  <h2 className="text-base font-bold text-white">Reset password</h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Enter your account email and we&apos;ll send a reset link.
                  </p>
                </div>
              )}

              <FormError message={error} />
              {notice && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/12 px-3 py-2.5 text-xs text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
                  <span>{notice}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {mode === 'signup' && (
                  <FormField label="Full Name" required>
                    <div className="relative">
                      <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <input
                        type="text"
                        required
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Md Rahim"
                        className={`${formInputCls} pl-9`}
                      />
                    </div>
                  </FormField>
                )}

                <FormField label="Email Address" required>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className={`${formInputCls} pl-9`}
                    />
                  </div>
                </FormField>

                {mode !== 'reset' && (
                  <FormField label="Password" required hint={mode === 'signup' ? 'Min 6 chars' : undefined}>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <input
                        type={showPw ? 'text' : 'password'}
                        required
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className={`${formInputCls} pl-9 pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((v) => !v)}
                        aria-label={showPw ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-white"
                      >
                        {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </FormField>
                )}

                {mode === 'signup' && (
                  <FormField label="Confirm Password" required>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <input
                        type={showPw ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat password"
                        className={`${formInputCls} pl-9`}
                      />
                    </div>
                  </FormField>
                )}

                {mode === 'login' && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setError(undefined);
                        setNotice(undefined);
                      }}
                      className="text-xs font-medium text-teal-300 hover:text-teal-200"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-purple-600 text-sm font-bold text-white shadow-lg transition hover:opacity-95 disabled:opacity-50"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <span>
                        {mode === 'login'
                          ? 'Sign In'
                          : mode === 'signup'
                          ? 'Create Account'
                          : 'Send Reset Link'}
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>

                {mode === 'reset' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(undefined);
                      setNotice(undefined);
                    }}
                    className="w-full py-1 text-xs font-medium text-slate-400 hover:text-white"
                  >
                    Back to Sign In
                  </button>
                )}
              </form>

              {mode !== 'reset' && (
                <>
                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <div className="h-px flex-1 bg-white/10" />
                    <span>or</span>
                    <div className="h-px flex-1 bg-white/10" />
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGoogleSignIn}
                    className="flex h-10 w-full items-center justify-center gap-2.5 rounded-xl border border-white/14 bg-white/[0.04] text-sm font-semibold text-white transition hover:bg-white/[0.08] disabled:opacity-50"
                  >
                    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                      />
                      <path
                        fill="#34A853"
                        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                      />
                    </svg>
                    <span>Continue with Google</span>
                  </button>
                </>
              )}
            </>
          )}
        </div>

        {/* Offline / Device-only fallback */}
        <div className="flex flex-col items-center gap-2 text-center">
          <button
            type="button"
            onClick={onContinueOffline}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition hover:text-teal-300"
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>Continue offline on this device only</span>
          </button>
          <p className="text-xs text-slate-500">
            Receipt photos remain securely on your device &amp; Google Drive backups.
          </p>
        </div>
      </div>
    </div>
  );
};
