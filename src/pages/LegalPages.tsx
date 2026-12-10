import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Mail } from 'lucide-react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { contactSchema } from '../schemas/validation';
import { useEditorStore } from '../store/editorStore';

type ContactValues = z.infer<typeof contactSchema>;

export function PrivacyPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16 space-y-6">
      <h1 className="font-display text-3xl font-bold text-[#F8FAFC]">Privacy Policy</h1>
      <p className="text-xs text-[#94A3B8]">Last updated: December 2026</p>

      <section className="space-y-3 text-sm leading-relaxed text-[#94A3B8]">
        <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">
          1. Temporary Image Processing & 30-Minute Retention
        </h2>
        <p>
          SnapCut AI does not permanently store uploaded source images or background-removed PNG
          outputs. Uploaded assets and processed results are held strictly in temporary storage for a
          maximum of 30 minutes to allow download and browser refresh recovery, after which they are
          automatically purged and marked expired.
        </p>
      </section>

      <section className="space-y-3 text-sm leading-relaxed text-[#94A3B8]">
        <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">
          2. Third-Party AI Provider Transmission
        </h2>
        <p>
          To perform background removal, uploaded image data is transmitted over encrypted HTTPS to
          our configured AI background removal provider (such as remove.bg) and temporary asset
          storage (Cloudinary, when configured). Images are never used by SnapCut AI to train models.
        </p>
      </section>

      <section className="space-y-3 text-sm leading-relaxed text-[#94A3B8]">
        <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">
          3. Account, Billing & Deletion Rights
        </h2>
        <p>
          We collect your email address, display name, credit balance, and processing job metadata
          (filename, file size, timestamps) to manage quotas and billing. You may permanently delete
          your account and associated records anytime from the Settings page.
        </p>
      </section>
    </article>
  );
}

export function TermsPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16 space-y-6">
      <h1 className="font-display text-3xl font-bold text-[#F8FAFC]">Terms of Service</h1>
      <p className="text-xs text-[#94A3B8]">Last updated: December 2026</p>

      <section className="space-y-3 text-sm leading-relaxed text-[#94A3B8]">
        <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">
          1. Service Scope & Usage Limits
        </h2>
        <p>
          SnapCut AI provides automated AI background removal subject to the daily limits, monthly
          allowances, and credit balances associated with your active subscription plan. Automated
          abuse or circumvention of guest or account quotas is prohibited.
        </p>
      </section>

      <section className="space-y-3 text-sm leading-relaxed text-[#94A3B8]">
        <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">
          2. Content Ownership & Licensing
        </h2>
        <p>
          You retain full rights to the images you upload and the transparent PNG cutouts generated
          from them. Commercial usage on Business plans remains subject to underlying AI provider
          licensing terms.
        </p>
      </section>

      <section className="space-y-3 text-sm leading-relaxed text-[#94A3B8]">
        <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">
          3. Payments, Credits & Cancellations
        </h2>
        <p>
          Paid subscriptions and credit packs are verified server-side via Razorpay. Failed
          processing jobs automatically release reserved credits back to your balance. Subscriptions
          may be cancelled at any time from Account Settings.
        </p>
      </section>
    </article>
  );
}

export function ContactPage() {
  const addToast = useEditorStore((s) => s.addToast);
  const [submitted, setSubmitted] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactValues>({
    resolver: zodResolver(contactSchema),
  });

  const onSubmit = async (values: ContactValues) => {
    const res = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (res.ok && data.success) {
      setSubmitted(true);
      reset();
      addToast({ type: 'success', title: 'Message sent' });
    } else {
      addToast({
        type: 'error',
        title: 'Submission failed',
        description: data.error?.message ?? 'Unable to send message.',
      });
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="rounded-2xl border border-[#263449] bg-[#151D2B] p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#263449] bg-[#101725] text-[#22C5E8]">
            <Mail className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">Contact SnapCut AI</h1>
            <p className="text-sm text-[#94A3B8]">
              Questions about Business API access, billing, or support? Send us a note.
            </p>
          </div>
        </div>

        {submitted ? (
          <div className="mt-8 rounded-xl border border-[#22C5E8]/30 bg-[#101725] p-6 text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-[#22C5E8]" aria-hidden="true" />
            <h2 className="mt-3 font-display text-lg font-semibold text-[#F8FAFC]">
              Message received
            </h2>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Thank you for contacting SnapCut AI. Our team will respond shortly.
            </p>
            <button
              type="button"
              onClick={() => setSubmitted(false)}
              className="mt-5 h-10 rounded-xl border border-[#263449] bg-[#151D2B] px-5 text-xs font-semibold text-[#F8FAFC]"
            >
              Send another message
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="contact-name" className="block text-xs font-medium text-[#94A3B8]">
                  Name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  {...register('name')}
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#263449] bg-[#0B0F18] px-3.5 text-sm text-[#F8FAFC] focus:border-[#22C5E8] focus:outline-none"
                  placeholder="Jordan Lee"
                />
                {errors.name && (
                  <p className="mt-1 text-xs text-[#FCA5A5]">{errors.name.message}</p>
                )}
              </div>
              <div>
                <label htmlFor="contact-email" className="block text-xs font-medium text-[#94A3B8]">
                  Email
                </label>
                <input
                  id="contact-email"
                  type="email"
                  {...register('email')}
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#263449] bg-[#0B0F18] px-3.5 text-sm text-[#F8FAFC] focus:border-[#22C5E8] focus:outline-none"
                  placeholder="jordan@studio.com"
                />
                {errors.email && (
                  <p className="mt-1 text-xs text-[#FCA5A5]">{errors.email.message}</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="contact-subject" className="block text-xs font-medium text-[#94A3B8]">
                Subject
              </label>
              <input
                id="contact-subject"
                type="text"
                {...register('subject')}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#263449] bg-[#0B0F18] px-3.5 text-sm text-[#F8FAFC] focus:border-[#22C5E8] focus:outline-none"
                placeholder="Business API access inquiry"
              />
              {errors.subject && (
                <p className="mt-1 text-xs text-[#FCA5A5]">{errors.subject.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="contact-message" className="block text-xs font-medium text-[#94A3B8]">
                Message
              </label>
              <textarea
                id="contact-message"
                rows={4}
                {...register('message')}
                className="mt-1.5 w-full rounded-xl border border-[#263449] bg-[#0B0F18] p-3.5 text-sm text-[#F8FAFC] focus:border-[#22C5E8] focus:outline-none"
                placeholder="Tell us how we can help..."
              />
              {errors.message && (
                <p className="mt-1 text-xs text-[#FCA5A5]">{errors.message.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="brand-gradient h-11 w-full rounded-xl text-sm font-semibold text-[#F8FAFC] transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              {isSubmitting ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
