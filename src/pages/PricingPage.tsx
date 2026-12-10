import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Check, CreditCard, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../components/auth/AuthProvider';
import { authFetch } from '../lib/firebase';
import { useEditorStore } from '../store/editorStore';
import type { CreditPackDto, IntegrationStatusDto, PlanDto } from '../types/api';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function formatMoney(cents: number, currency: string) {
  if (cents === 0) return '₹0';
  const amount = cents / 100;
  return currency === 'INR' ? `₹${amount.toLocaleString('en-IN')}` : `$${amount.toFixed(0)}`;
}

async function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (window.Razorpay) return true;
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function PricingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const addToast = useEditorStore((s) => s.addToast);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [loadingTarget, setLoadingTarget] = useState<string | null>(null);
  const [configNotice, setConfigNotice] = useState<string | null>(null);

  const { data, isLoading } = useQuery<{
    plans: PlanDto[];
    creditPacks: CreditPackDto[];
    integrations: IntegrationStatusDto;
  }>({
    queryKey: ['plans'],
    queryFn: async () => {
      const res = await fetch('/api/plans');
      if (!res.ok) throw new Error('Unable to load pricing plans.');
      return res.json();
    },
  });

  const handleCheckout = async (payload: {
    type: 'subscription' | 'credits';
    planSlug?: string;
    creditPackId?: string;
  }) => {
    setConfigNotice(null);
    if (!user) {
      navigate('/login?redirect=/pricing');
      return;
    }

    if (payload.planSlug === 'free') {
      navigate('/editor');
      return;
    }

    const key = payload.planSlug ?? payload.creditPackId ?? 'checkout';
    setLoadingTarget(key);

    try {
      const res = await authFetch('/api/create-payment', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          billingCycle,
        }),
      });
      const orderData = await res.json();

      if (!res.ok || !orderData.success) {
        if (orderData.error?.code === 'PAYMENT_PROVIDER_NOT_CONFIGURED') {
          setConfigNotice(orderData.error.message);
        } else {
          addToast({
            type: 'error',
            title: 'Checkout error',
            description: orderData.error?.message ?? 'Unable to initiate payment.',
          });
        }
        setLoadingTarget(null);
        return;
      }

      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded || !window.Razorpay) {
        addToast({
          type: 'error',
          title: 'Payment script unavailable',
          description: 'Could not load Razorpay Checkout.',
        });
        setLoadingTarget(null);
        return;
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'SnapCut AI',
        description:
          payload.type === 'subscription'
            ? `${payload.planSlug?.toUpperCase()} Plan (${billingCycle})`
            : 'SnapCut AI Credit Pack',
        order_id: orderData.orderId,
        prefill: {
          email: user.email ?? '',
          name: user.displayName ?? '',
        },
        theme: { color: '#2563EB' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const verifyRes = await authFetch('/api/verify-payment', {
            method: 'POST',
            body: JSON.stringify({
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            }),
          });
          const verifyData = await verifyRes.json();
          if (verifyRes.ok && verifyData.success) {
            addToast({
              type: 'success',
              title: 'Payment verified',
              description: 'Your plan and credits have been updated.',
            });
            navigate('/dashboard');
          } else {
            addToast({
              type: 'error',
              title: 'Verification failed',
              description: verifyData.error?.message ?? 'Could not verify payment.',
            });
          }
        },
      });
      rzp.open();
    } catch {
      addToast({
        type: 'error',
        title: 'Checkout unavailable',
        description: 'Network error while connecting to payment service.',
      });
    } finally {
      setLoadingTarget(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#F8FAFC] sm:text-4xl [text-wrap:balance]">
          Simple, predictable pricing for every workflow
        </h1>
        <p className="mt-3 text-sm text-[#94A3B8] sm:text-base">
          Server-verified quotas with monthly subscriptions, annual savings, and pay-per-use credit
          packs.
        </p>

        {/* Billing Cycle Toggle */}
        <div className="mt-8 inline-flex items-center gap-1 rounded-xl border border-[#263449] bg-[#101725] p-1">
          <button
            type="button"
            onClick={() => setBillingCycle('monthly')}
            className={`h-9 rounded-lg px-4 text-xs font-semibold transition-colors ${
              billingCycle === 'monthly'
                ? 'brand-gradient text-[#F8FAFC]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle('annual')}
            className={`h-9 rounded-lg px-4 text-xs font-semibold transition-colors ${
              billingCycle === 'annual'
                ? 'brand-gradient text-[#F8FAFC]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Annual (2 months free)
          </button>
        </div>
      </div>

      {configNotice && (
        <div
          role="alert"
          className="mx-auto mt-8 flex max-w-3xl items-start gap-3 rounded-2xl border border-[#3B82F6]/40 bg-[#151D2B] p-5 text-sm text-[#94A3B8]"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#22C5E8]" aria-hidden="true" />
          <div>
            <p className="font-semibold text-[#F8FAFC]">Razorpay Payment Configuration Required</p>
            <p className="mt-1">{configNotice}</p>
          </div>
        </div>
      )}

      {/* Subscription Tiers */}
      <div className="mt-12 grid gap-6 lg:grid-cols-3">
        {isLoading
          ? [1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-96 animate-pulse rounded-2xl border border-[#263449] bg-[#151D2B]"
              />
            ))
          : (data?.plans ?? []).map((plan) => {
              const priceCents =
                billingCycle === 'annual' ? plan.annualPriceCents : plan.monthlyPriceCents;
              const isPro = plan.slug === 'pro';
              return (
                <div
                  key={plan.slug}
                  className={`flex flex-col rounded-2xl border p-7 ${
                    isPro ? 'border-[#3B82F6] bg-[#151D2B]' : 'border-[#263449] bg-[#151D2B]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-xl font-bold text-[#F8FAFC]">{plan.name}</h2>
                    {isPro && (
                      <span className="text-xs font-semibold text-[#22C5E8]">Recommended</span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-[#94A3B8]">{plan.tagline}</p>

                  <div className="mt-6 flex items-baseline gap-1.5">
                    <span className="font-display text-4xl font-bold text-[#F8FAFC] tabular-nums">
                      {formatMoney(priceCents, plan.currency)}
                    </span>
                    {priceCents > 0 && (
                      <span className="text-xs text-[#94A3B8]">
                        / {billingCycle === 'annual' ? 'year' : 'month'}
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex items-center gap-3 border-y border-[#263449] py-3 text-xs text-[#94A3B8] tabular-nums">
                    <span>{plan.dailyLimit} daily cap</span>
                    <span aria-hidden="true">·</span>
                    <span>{plan.monthlyLimit.toLocaleString()} monthly credits</span>
                  </div>

                  <ul className="mt-6 flex-1 space-y-3 text-sm">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#22C5E8]" aria-hidden="true" />
                        <span className="text-[#94A3B8]">{feat}</span>
                      </li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    disabled={loadingTarget === plan.slug}
                    onClick={() => handleCheckout({ type: 'subscription', planSlug: plan.slug })}
                    className={`mt-8 flex h-11 w-full items-center justify-center rounded-xl text-sm font-semibold transition-opacity disabled:opacity-60 ${
                      isPro
                        ? 'brand-gradient text-[#F8FAFC] hover:opacity-95'
                        : 'border border-[#263449] bg-[#101725] text-[#F8FAFC] hover:border-[#3B82F6]'
                    }`}
                  >
                    {loadingTarget === plan.slug
                      ? 'Opening Checkout...'
                      : plan.slug === 'free'
                        ? 'Start Free'
                        : `Subscribe to ${plan.name}`}
                  </button>
                </div>
              );
            })}
      </div>

      {/* Pay-per-use Credit Packs */}
      <section className="mt-16 border-t border-[#263449] pt-14">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">
              Pay-Per-Use Credit Packs
            </h2>
            <p className="mt-1.5 text-sm text-[#94A3B8]">
              Top up your account credits anytime without changing your monthly subscription.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
            <ShieldCheck className="h-4 w-4 text-[#22C5E8]" aria-hidden="true" />
            <span>Secured by Razorpay server-side verification</span>
          </div>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {(data?.creditPacks ?? []).map((pack) => (
            <div
              key={pack.id}
              className="flex flex-col justify-between rounded-2xl border border-[#263449] bg-[#151D2B] p-6"
            >
              <div>
                <h3 className="font-display text-lg font-bold text-[#F8FAFC]">{pack.name}</h3>
                <p className="mt-1 text-xs text-[#94A3B8]">{pack.description}</p>
                <p className="mt-5 font-display text-3xl font-bold text-[#F8FAFC] tabular-nums">
                  {formatMoney(pack.priceCents, pack.currency)}
                </p>
              </div>
              <button
                type="button"
                disabled={loadingTarget === pack.id}
                onClick={() => handleCheckout({ type: 'credits', creditPackId: pack.id })}
                className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#263449] bg-[#101725] text-sm font-semibold text-[#F8FAFC] transition-colors hover:border-[#3B82F6] disabled:opacity-60"
              >
                <CreditCard className="h-4 w-4 text-[#22C5E8]" aria-hidden="true" />
                {loadingTarget === pack.id ? 'Processing...' : `Buy ${pack.credits} Credits`}
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
