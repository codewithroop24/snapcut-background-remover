import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, LogOut, Trash2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import type { z } from 'zod';
import { useAuth } from '../components/auth/AuthProvider';
import { authFetch, deleteFirebaseAccount } from '../lib/firebase';
import { profileUpdateSchema } from '../schemas/validation';
import { useEditorStore } from '../store/editorStore';
import type { UsageDashboardDto } from '../types/api';

type ProfileFormValues = z.infer<typeof profileUpdateSchema>;

export function SettingsPage() {
  const { user, authReady, signOutUser } = useAuth();
  const navigate = useNavigate();
  const addToast = useEditorStore((s) => s.addToast);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [cancellingSub, setCancellingSub] = useState(false);

  useEffect(() => {
    if (authReady && !user) {
      navigate('/login?redirect=/settings');
    }
  }, [authReady, user, navigate]);

  const { data, refetch } = useQuery<UsageDashboardDto>({
    queryKey: ['dashboard-usage', user?.uid],
    enabled: Boolean(authReady && user),
    queryFn: async () => {
      const res = await authFetch('/api/usage');
      if (!res.ok) throw new Error('Unable to load settings');
      return res.json();
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileUpdateSchema),
  });

  useEffect(() => {
    if (data?.profile.fullName) {
      reset({ fullName: data.profile.fullName });
    }
  }, [data?.profile.fullName, reset]);

  const onSaveProfile = async (values: ProfileFormValues) => {
    const res = await authFetch('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(values),
    });
    const body = await res.json();
    if (res.ok && body.success) {
      addToast({ type: 'success', title: 'Profile updated' });
      void refetch();
    } else {
      addToast({
        type: 'error',
        title: 'Update failed',
        description: body.error?.message ?? 'Unable to save profile.',
      });
    }
  };

  const handleCancelSubscription = async () => {
    setCancellingSub(true);
    try {
      const res = await authFetch('/api/cancel-subscription', { method: 'POST' });
      const body = await res.json();
      if (res.ok && body.success) {
        addToast({ type: 'success', title: 'Subscription cancelled' });
        void refetch();
      } else {
        addToast({
          type: 'error',
          title: 'Unable to cancel',
          description: body.error?.message ?? 'No active subscription found.',
        });
      }
    } finally {
      setCancellingSub(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') return;
    setDeleting(true);
    try {
      const res = await authFetch('/api/account', { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to remove account data');
      try {
        await deleteFirebaseAccount();
      } catch {
        await signOutUser();
      }
      addToast({ type: 'info', title: 'Account deleted' });
      navigate('/');
    } catch {
      addToast({
        type: 'error',
        title: 'Account deletion failed',
        description: 'Please re-authenticate and try again.',
      });
    } finally {
      setDeleting(false);
    }
  };

  if (!authReady || !user) return null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-12 space-y-8">
      <div className="border-b border-[#263449] pb-5">
        <h1 className="font-display text-2xl font-bold text-[#F8FAFC] sm:text-3xl">
          Account Settings
        </h1>
        <p className="mt-1.5 text-sm text-[#94A3B8]">
          Manage your profile, subscription, usage balance, and account security.
        </p>
      </div>

      {/* Profile Section */}
      <section className="rounded-2xl border border-[#263449] bg-[#151D2B] p-6">
        <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">Profile Information</h2>
        <form onSubmit={handleSubmit(onSaveProfile)} className="mt-5 space-y-4">
          <div>
            <label htmlFor="settings-name" className="block text-xs font-medium text-[#94A3B8]">
              Full Name
            </label>
            <input
              id="settings-name"
              type="text"
              {...register('fullName')}
              className="mt-1.5 h-11 w-full rounded-xl border border-[#263449] bg-[#0B0F18] px-3.5 text-sm text-[#F8FAFC] focus:border-[#22C5E8] focus:outline-none"
            />
            {errors.fullName && (
              <p className="mt-1 text-xs text-[#FCA5A5]">{errors.fullName.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="settings-email" className="block text-xs font-medium text-[#94A3B8]">
              Email Address
            </label>
            <input
              id="settings-email"
              type="email"
              disabled
              value={data?.profile.email ?? user.email ?? ''}
              className="mt-1.5 h-11 w-full rounded-xl border border-[#263449] bg-[#101725] px-3.5 text-sm text-[#94A3B8]"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="brand-gradient h-10 rounded-xl px-5 text-xs font-semibold text-[#F8FAFC] transition-opacity hover:opacity-95 disabled:opacity-60"
          >
            {isSubmitting ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </section>

      {/* Subscription & Usage */}
      <section className="rounded-2xl border border-[#263449] bg-[#151D2B] p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">
              Subscription & Usage
            </h2>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Current Plan:{' '}
              <strong className="text-[#F8FAFC]">{data?.plan.name ?? 'Free'}</strong> ·{' '}
              <span className="font-mono-tabular text-[#22C5E8]">
                {data?.usage.remainingCredits ?? 0} credits remaining
              </span>
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/pricing"
              className="inline-flex h-10 items-center rounded-xl border border-[#263449] bg-[#101725] px-4 text-xs font-semibold text-[#F8FAFC] hover:border-[#3B82F6]"
            >
              Manage Plans
            </Link>
            {data?.subscription && (
              <button
                type="button"
                disabled={cancellingSub}
                onClick={handleCancelSubscription}
                className="inline-flex h-10 items-center rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 text-xs font-semibold text-[#FCA5A5] hover:bg-[#EF4444]/20"
              >
                {cancellingSub ? 'Cancelling...' : 'Cancel Subscription'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Session & Account Deletion */}
      <section className="rounded-2xl border border-[#263449] bg-[#151D2B] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">Sign Out</h2>
            <p className="text-xs text-[#94A3B8]">End your active browser session.</p>
          </div>
          <button
            type="button"
            onClick={async () => {
              await signOutUser();
              navigate('/');
            }}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#263449] bg-[#101725] px-4 text-xs font-semibold text-[#F8FAFC] hover:border-[#3B82F6]"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Log Out
          </button>
        </div>

        <div className="border-t border-[#263449] pt-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#FCA5A5]">Delete Account</h2>
            <p className="text-xs text-[#94A3B8]">
              Permanently remove your profile, usage records, and processing history.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#EF4444]/50 bg-[#EF4444]/10 px-4 text-xs font-semibold text-[#FCA5A5] hover:bg-[#EF4444]/20"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete Account
          </button>
        </div>
      </section>

      {/* Account Deletion Confirmation Dialog */}
      {confirmDeleteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#263449] bg-[#151D2B] p-6">
            <div className="flex items-center gap-3 text-[#EF4444]">
              <AlertTriangle className="h-6 w-6 shrink-0" aria-hidden="true" />
              <h2 id="delete-dialog-title" className="font-display text-lg font-bold text-[#F8FAFC]">
                Confirm Permanent Account Deletion
              </h2>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#94A3B8]">
              This action cannot be undone. All credits, subscription state, and usage history will
              be permanently deleted. Type <strong className="text-[#F8FAFC]">DELETE</strong> to
              confirm.
            </p>
            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              aria-label="Type DELETE to confirm account deletion"
              placeholder="DELETE"
              className="mt-4 h-11 w-full rounded-xl border border-[#263449] bg-[#0B0F18] px-3.5 text-sm text-[#F8FAFC] focus:border-[#EF4444] focus:outline-none"
            />
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  setDeleteConfirmText('');
                }}
                className="h-10 rounded-xl border border-[#263449] bg-[#101725] px-4 text-xs font-semibold text-[#F8FAFC]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteConfirmText !== 'DELETE' || deleting}
                onClick={handleDeleteAccount}
                className="h-10 rounded-xl bg-[#EF4444] px-4 text-xs font-semibold text-white disabled:opacity-40"
              >
                {deleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
