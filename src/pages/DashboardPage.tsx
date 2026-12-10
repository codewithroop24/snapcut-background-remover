import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Download, ImagePlus, Sparkles } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../components/auth/AuthProvider';
import { authFetch } from '../lib/firebase';
import { useEditorStore } from '../store/editorStore';
import type { UsageDashboardDto } from '../types/api';
import { formatBytes } from '../utils/quota';

export function DashboardPage() {
  const { user, authReady } = useAuth();
  const navigate = useNavigate();
  const addToast = useEditorStore((s) => s.addToast);

  useEffect(() => {
    if (authReady && !user) {
      navigate('/login?redirect=/dashboard');
    }
  }, [authReady, user, navigate]);

  const { data, isLoading, isError, refetch } = useQuery<UsageDashboardDto>({
    queryKey: ['dashboard-usage', user?.uid],
    enabled: Boolean(authReady && user),
    queryFn: async () => {
      const res = await authFetch('/api/usage');
      if (!res.ok) throw new Error('Unable to load dashboard');
      return res.json();
    },
  });

  const handleDownloadJob = async (jobUuid: string) => {
    try {
      const res = await authFetch(`/api/jobs/${encodeURIComponent(jobUuid)}/download`);
      if (!res.ok) {
        addToast({
          type: 'error',
          title: 'File expired',
          description: 'Temporary 30-minute storage has elapsed for this result.',
        });
        void refetch();
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'snapcut-ai-result.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      addToast({ type: 'error', title: 'Download failed' });
    }
  };

  if (!authReady || isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-6">
        <div className="h-24 animate-pulse rounded-2xl border border-[#263449] bg-[#151D2B]" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-[#263449] bg-[#151D2B]" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-2xl border border-[#263449] bg-[#151D2B]" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6">
        <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
          Unable to load dashboard
        </h1>
        <p className="mt-2 text-sm text-[#94A3B8]">
          Please refresh or sign in again to synchronize your account metrics.
        </p>
        <button
          type="button"
          onClick={() => refetch()}
          className="brand-gradient mt-6 inline-flex h-11 items-center rounded-xl px-6 text-sm font-semibold text-[#F8FAFC]"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12 space-y-8">
      {/* Account Overview Header */}
      <div className="flex flex-col justify-between gap-6 rounded-2xl border border-[#263449] bg-[#151D2B] p-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-medium text-[#22C5E8]">{data.plan.name} Plan</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#F8FAFC]">
            {data.profile.fullName || data.profile.email}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#94A3B8]">
            <span>{data.profile.email}</span>
            <span aria-hidden="true">·</span>
            <span>Joined {new Date(data.profile.createdAt).toLocaleDateString()}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/pricing"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#263449] bg-[#101725] px-4 text-xs font-semibold text-[#F8FAFC] transition-colors hover:border-[#3B82F6] whitespace-nowrap shrink-0"
          >
            {data.plan.slug === 'free' ? 'Upgrade Plan' : 'View Pricing'}
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <Link
            to="/editor"
            className="brand-gradient inline-flex h-10 items-center gap-2 rounded-xl px-5 text-xs font-semibold text-[#F8FAFC] transition-opacity hover:opacity-95 whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Remove Background
          </Link>
        </div>
      </div>

      {/* Usage Statistics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#263449] bg-[#151D2B] p-5">
          <p className="text-xs text-[#94A3B8]">Daily Usage</p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#F8FAFC]">
            {data.usage.dailyUsed} / {data.usage.dailyLimit}
          </p>
          <p className="mt-1 text-xs text-[#94A3B8]">Resets daily (UTC)</p>
        </div>
        <div className="rounded-2xl border border-[#263449] bg-[#151D2B] p-5">
          <p className="text-xs text-[#94A3B8]">Monthly Usage</p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#F8FAFC]">
            {data.usage.monthlyUsed} / {data.usage.monthlyLimit}
          </p>
          <p className="mt-1 text-xs text-[#94A3B8]">Current billing cycle</p>
        </div>
        <div className="rounded-2xl border border-[#263449] bg-[#151D2B] p-5">
          <p className="text-xs text-[#94A3B8]">Remaining Credits</p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#22C5E8]">
            {data.usage.remainingCredits}
          </p>
          <p className="mt-1 text-xs text-[#94A3B8]">Available balance</p>
        </div>
        <div className="rounded-2xl border border-[#263449] bg-[#151D2B] p-5">
          <p className="text-xs text-[#94A3B8]">Processed Images</p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#F8FAFC]">
            {data.usage.totalCompleted}
          </p>
          <p className="mt-1 text-xs text-[#94A3B8]">Total completed cutouts</p>
        </div>
      </div>

      {/* Recent Activity */}
      <div className="rounded-2xl border border-[#263449] bg-[#151D2B]">
        <div className="flex items-center justify-between border-b border-[#263449] px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">Recent Activity</h2>
            <p className="text-xs text-[#94A3B8]">
              Outputs are retained temporarily for 30 minutes and automatically marked expired.
            </p>
          </div>
        </div>

        {data.recentJobs.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#263449] bg-[#101725] text-[#22C5E8]">
              <ImagePlus className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="mt-4 font-display text-base font-semibold text-[#F8FAFC]">
              No processed images yet
            </h3>
            <p className="mt-1.5 max-w-sm text-sm text-[#94A3B8]">
              Upload your first image in the editor to remove its background and export a
              transparent PNG.
            </p>
            <Link
              to="/editor"
              className="brand-gradient mt-5 inline-flex h-10 items-center rounded-xl px-5 text-xs font-semibold text-[#F8FAFC]"
            >
              Open Editor
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#263449] text-xs text-[#94A3B8]">
                  <th className="px-6 py-3 font-medium">Filename</th>
                  <th className="px-4 py-3 font-medium">Size</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                  <th className="px-6 py-3 text-right font-medium">Output</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#263449]">
                {data.recentJobs.map((job) => (
                  <tr key={job.jobUuid} className="hover:bg-[#101725]/60">
                    <td className="px-6 py-3.5 font-medium text-[#F8FAFC]">
                      <span className="block max-w-[220px] truncate">{job.originalFilename}</span>
                    </td>
                    <td className="font-mono-tabular px-4 py-3.5 text-xs text-[#94A3B8]">
                      {formatBytes(job.originalSize)}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span
                        className={
                          job.status === 'completed'
                            ? 'font-semibold text-[#22C5E8]'
                            : job.status === 'failed'
                              ? 'font-semibold text-[#EF4444]'
                              : 'text-[#94A3B8]'
                        }
                      >
                        {job.status.charAt(0).toUpperCase() + job.status.slice(1)}
                      </span>
                    </td>
                    <td className="font-mono-tabular px-4 py-3.5 text-xs text-[#94A3B8]">
                      {new Date(job.createdAt).toLocaleString()}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      {job.status === 'completed' && job.resultUrl ? (
                        <button
                          type="button"
                          onClick={() => handleDownloadJob(job.jobUuid)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#263449] bg-[#101725] px-3 text-xs font-semibold text-[#22C5E8] transition-colors hover:border-[#22C5E8]"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          Download PNG
                        </button>
                      ) : (
                        <span className="text-xs text-[#94A3B8]">
                          {job.status === 'expired' ? 'Expired' : 'Unavailable'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
