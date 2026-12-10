import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { z } from 'zod';
import {
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../lib/firebase';
import {
  forgotPasswordSchema,
  loginSchema,
  signupSchema,
} from '../schemas/validation';
import { useEditorStore } from '../store/editorStore';

type LoginValues = z.infer<typeof loginSchema>;
type SignupValues = z.infer<typeof signupSchema>;
type ForgotValues = z.infer<typeof forgotPasswordSchema>;

function mapFirebaseAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/operation-not-allowed':
      return 'Email/password sign-in is not enabled in Firebase Console. Please sign in with Google or enable Email/Password in Firebase Authentication.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    default:
      return error instanceof Error ? error.message : 'Authentication failed. Please try again.';
  }
}

function AuthCardShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-md flex-col justify-center px-4 py-12 sm:px-6">
      <div className="rounded-2xl border border-[#263449] bg-[#151D2B] p-6 sm:p-8">
        <div className="flex flex-col items-center text-center">
          <img
            src="/assets/aistudio/image_db3f8297.png"
            alt="SnapCut AI"
            className="h-14 w-14 rounded-xl border border-[#263449] object-contain bg-[#0B0F18]"
          />
          <h1 className="mt-4 font-display text-2xl font-bold text-[#F8FAFC]">{title}</h1>
          <p className="mt-1.5 text-sm text-[#94A3B8]">{subtitle}</p>
        </div>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const redirect = params.get('redirect') || '/dashboard';
  const addToast = useEditorStore((s) => s.addToast);
  const [authError, setAuthError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
  });

  const handleGoogle = async () => {
    setAuthError(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      addToast({ type: 'success', title: 'Signed in with Google' });
      navigate(redirect);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const onSubmit = async (values: LoginValues) => {
    setAuthError(null);
    try {
      await signInWithEmail(values.email, values.password);
      addToast({ type: 'success', title: 'Welcome back to SnapCut AI' });
      navigate(redirect);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    }
  };

  return (
    <AuthCardShell
      title="Log in to SnapCut AI"
      subtitle="Access your background removal workspace, credits, and billing."
    >
      {authError && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-xs text-[#FCA5A5]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" aria-hidden="true" />
          <span>{authError}</span>
        </div>
      )}

      <button
        type="button"
        disabled={googleLoading}
        onClick={handleGoogle}
        className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-[#263449] bg-[#101725] text-sm font-semibold text-[#F8FAFC] transition-colors hover:border-[#3B82F6] disabled:opacity-60"
      >
        {googleLoading ? 'Connecting...' : 'Continue with Google'}
      </button>

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-[#263449]" />
        <span className="text-xs text-[#94A3B8]">or with email</span>
        <div className="h-px flex-1 bg-[#263449]" />
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div>
          <label htmlFor="login-email" className="block text-xs font-medium text-[#94A3B8]">
            Email Address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            {...register('email')}
            className="mt-1.5 h-11 w-full rounded-xl border border-[#263449] bg-[#0B0F18] px-3.5 text-sm text-[#F8FAFC] focus:border-[#22C5E8] focus:outline-none"
            placeholder="you@company.com"
          />
          {errors.email && (
            <p className="mt-1 text-xs text-[#FCA5A5]">{errors.email.message}</p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="login-password" className="block text-xs font-medium text-[#94A3B8]">
              Password
            </label>
            <Link to="/forgot-password" className="text-xs text-[#22C5E8] hover:underline">
              Forgot password?
            </Link>
          </div>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            {...register('password')}
            className="mt-1.5 h-11 w-full rounded-xl border border-[#263449] bg-[#0B0F18] px-3.5 text-sm text-[#F8FAFC] focus:border-[#22C5E8] focus:outline-none"
            placeholder="••••••••"
          />
          {errors.password && (
            <p className="mt-1 text-xs text-[#FCA5A5]">{errors.password.message}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="brand-gradient h-11 w-full rounded-xl text-sm font-semibold text-[#F8FAFC] transition-opacity hover:opacity-95 disabled:opacity-60"
        >
          {isSubmitting ? 'Signing in...' : 'Log In'}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-[#94A3B8]">
        Don&apos;t have an account?{' '}
        <Link to="/signup" className="font-semibold text-[#22C5E8] hover:underline">
          Sign up
        </Link>
      </p>
    </AuthCardShell>
  );
}

export function SignupPage() {
  const navigate = useNavigate();
  const addToast = useEditorStore((s) => s.addToast);
  const [authError, setAuthError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
  });

  const handleGoogle = async () => {
    setAuthError(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      addToast({ type: 'success', title: 'Account ready' });
      navigate('/dashboard');
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const onSubmit = async (values: SignupValues) => {
    setAuthError(null);
    try {
      await signUpWithEmail(values.fullName, values.email, values.password);
      addToast({
        type: 'success',
        title: 'Account created',
        description: 'Verification email sent. Welcome to SnapCut AI.',
      });
      navigate('/dashboard');
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    }
  };

  return (
    <AuthCardShell
      title="Create your SnapCut AI account"
      subtitle="Get started with free monthly background removal credits."
    >
      {authError && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-xs text-[#FCA5A5]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" aria-hidden="true" />
          <span>{authError}</span>
        </div>
      )}

      <button
        type="button"
        disabled={googleLoading}
        onClick={handleGoogle}
        className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-[#263449] bg-[#101725] text-sm font-semibold text-[#F8FAFC] transition-colors hover:border-[#3B82F6] disabled:opacity-60"
      >
        {googleLoading ? 'Connecting...' : 'Sign up with Google'}
      </button>

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-[#263449]" />
        <span className="text-xs text-[#94A3B8]">or register with email</span>
        <div className="h-px flex-1 bg-[#263449]" />
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div>
          <label htmlFor="signup-name" className="block text-xs font-medium text-[#94A3B8]">
            Full Name
          </label>
          <input
            id="signup-name"
            type="text"
            autoComplete="name"
            {...register('fullName')}
            className="mt-1.5 h-11 w-full rounded-xl border border-[#263449] bg-[#0B0F18] px-3.5 text-sm text-[#F8FAFC] focus:border-[#22C5E8] focus:outline-none"
            placeholder="Alex Rivera"
          />
          {errors.fullName && (
            <p className="mt-1 text-xs text-[#FCA5A5]">{errors.fullName.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="signup-email" className="block text-xs font-medium text-[#94A3B8]">
            Email Address
          </label>
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            {...register('email')}
            className="mt-1.5 h-11 w-full rounded-xl border border-[#263449] bg-[#0B0F18] px-3.5 text-sm text-[#F8FAFC] focus:border-[#22C5E8] focus:outline-none"
            placeholder="you@company.com"
          />
          {errors.email && (
            <p className="mt-1 text-xs text-[#FCA5A5]">{errors.email.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="signup-password" className="block text-xs font-medium text-[#94A3B8]">
            Password
          </label>
          <input
            id="signup-password"
            type="password"
            autoComplete="new-password"
            {...register('password')}
            className="mt-1.5 h-11 w-full rounded-xl border border-[#263449] bg-[#0B0F18] px-3.5 text-sm text-[#F8FAFC] focus:border-[#22C5E8] focus:outline-none"
            placeholder="Min 8 chars, letters + numbers"
          />
          {errors.password && (
            <p className="mt-1 text-xs text-[#FCA5A5]">{errors.password.message}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="brand-gradient h-11 w-full rounded-xl text-sm font-semibold text-[#F8FAFC] transition-opacity hover:opacity-95 disabled:opacity-60"
        >
          {isSubmitting ? 'Creating account...' : 'Create Account'}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-[#94A3B8]">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-[#22C5E8] hover:underline">
          Log in
        </Link>
      </p>
    </AuthCardShell>
  );
}

export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  const onSubmit = async (values: ForgotValues) => {
    setAuthError(null);
    try {
      await requestPasswordReset(values.email);
      setSent(true);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    }
  };

  return (
    <AuthCardShell
      title="Reset your password"
      subtitle="Enter your email address and we will send you a reset link."
    >
      {sent ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#22C55E]/15 text-[#22C5E8]">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="text-sm text-[#94A3B8]">
            If an account exists for that email, a password reset link has been sent.
          </p>
          <Link
            to="/login"
            className="brand-gradient inline-flex h-11 w-full items-center justify-center rounded-xl text-sm font-semibold text-[#F8FAFC]"
          >
            Back to Login
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {authError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-xs text-[#FCA5A5]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" aria-hidden="true" />
              <span>{authError}</span>
            </div>
          )}

          <div>
            <label htmlFor="reset-email" className="block text-xs font-medium text-[#94A3B8]">
              Email Address
            </label>
            <input
              id="reset-email"
              type="email"
              {...register('email')}
              className="mt-1.5 h-11 w-full rounded-xl border border-[#263449] bg-[#0B0F18] px-3.5 text-sm text-[#F8FAFC] focus:border-[#22C5E8] focus:outline-none"
              placeholder="you@company.com"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-[#FCA5A5]">{errors.email.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="brand-gradient h-11 w-full rounded-xl text-sm font-semibold text-[#F8FAFC] transition-opacity hover:opacity-95 disabled:opacity-60"
          >
            {isSubmitting ? 'Sending...' : 'Send Reset Link'}
          </button>

          <p className="text-center text-xs text-[#94A3B8]">
            Remembered it?{' '}
            <Link to="/login" className="font-semibold text-[#22C5E8] hover:underline">
              Back to login
            </Link>
          </p>
        </form>
      )}
    </AuthCardShell>
  );
}
