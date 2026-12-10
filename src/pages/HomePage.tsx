import { useQuery } from '@tanstack/react-query';
import {
  Check,
  Download,
  FileImage,
  Layers,
  Lock,
  Sparkles,
  Upload,
  Zap,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { DemoBeforeAfter } from '../components/preview/DemoBeforeAfter';
import { ImageDropzone } from '../components/upload/ImageDropzone';
import { useEditorStore, type SelectedEditorImage } from '../store/editorStore';
import type { PlanDto } from '../types/api';

const FEATURES = [
  {
    icon: Zap,
    title: 'One-Click Background Removal',
    description:
      'Upload your photo and isolate the primary subject automatically without manual lasso tools or masks.',
  },
  {
    icon: Sparkles,
    title: 'AI-Powered Accuracy',
    description:
      'Preserves sharp product edges, hair strands, glass reflections, and complex studio silhouettes.',
  },
  {
    icon: Layers,
    title: 'High-Quality Transparent PNG',
    description:
      'Every result exports as an authentic PNG with an 8-bit alpha channel ready for any design layer.',
  },
  {
    icon: FileImage,
    title: 'Multiple Image Formats',
    description:
      'Accepts JPG, JPEG, PNG, and WEBP uploads up to 10 MB with instant resolution inspection.',
  },
  {
    icon: Download,
    title: 'Fast Processing',
    description:
      'Asynchronous job handling with automatic refresh recovery delivers clean cutouts in seconds.',
  },
  {
    icon: Lock,
    title: 'Secure Image Handling',
    description:
      'Images are transmitted over encrypted channels and automatically purged after 30 minutes.',
  },
];

const AUDIENCE = [
  {
    role: 'E-Commerce Sellers',
    outcome: 'Standardize Amazon, Shopify, and catalog product shots on crisp transparent canvases.',
  },
  {
    role: 'Graphic Designers',
    outcome: 'Skip tedious pen-tool masking and jump directly into compositing and layout work.',
  },
  {
    role: 'Social Media Creators',
    outcome: 'Create clean YouTube thumbnails, profile cutouts, and layered visual hooks in seconds.',
  },
  {
    role: 'Students & Educators',
    outcome: 'Prepare clean diagrams, presentation assets, and portfolio visuals without paid suites.',
  },
  {
    role: 'Digital Marketers',
    outcome: 'Produce ad variations and campaign banners faster across landing pages and newsletters.',
  },
  {
    role: 'Small Business Owners',
    outcome: 'Turn smartphone product photos into studio-ready assets without hiring an agency.',
  },
];

function formatPrice(cents: number, currency: string) {
  if (cents === 0) return 'Free';
  const amount = cents / 100;
  return currency === 'INR' ? `₹${amount.toLocaleString('en-IN')}` : `$${amount.toFixed(0)}`;
}

export function HomePage() {
  const navigate = useNavigate();
  const setSelectedImage = useEditorStore((s) => s.setSelectedImage);
  const setActiveJobId = useEditorStore((s) => s.setActiveJobId);

  const { data: plansData } = useQuery<{ plans: PlanDto[] }>({
    queryKey: ['plans'],
    queryFn: async () => {
      const res = await fetch('/api/plans');
      if (!res.ok) throw new Error('Failed to load plans');
      return res.json();
    },
  });

  const handleImageSelected = (img: SelectedEditorImage) => {
    setActiveJobId(null);
    setSelectedImage(img);
    navigate('/editor');
  };

  const handleTryDemoInEditor = (beforeDataUrl: string) => {
    setActiveJobId(null);
    setSelectedImage({
      filename: 'studio-camera-demo.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: Math.round(beforeDataUrl.length * 0.75),
      width: 720,
      height: 540,
      previewDataUrl: beforeDataUrl,
    });
    navigate('/editor');
  };

  return (
    <div>
      {/* Hero Section */}
      <section className="border-b border-[#263449] bg-[#0B0F18]">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
          <div className="lg:col-span-6">
            <p className="text-xs font-semibold tracking-wider text-[#22C5E8] uppercase">
              Fast. Simple. AI-Powered.
            </p>
            <h1 className="mt-3 font-display text-4xl font-bold leading-tight tracking-tight text-[#F8FAFC] sm:text-5xl [text-wrap:balance]">
              Remove Image Backgrounds in Seconds.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#94A3B8] sm:text-lg">
              Turn any image into a clean, professional, transparent image with the power of AI. No
              editing skills required.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/editor"
                className="brand-gradient inline-flex h-12 items-center justify-center rounded-xl px-6 text-sm font-semibold text-[#F8FAFC] transition-opacity hover:opacity-95 whitespace-nowrap shrink-0"
              >
                Remove Background
              </Link>
              <a
                href="#how-it-works"
                className="inline-flex h-12 items-center justify-center rounded-xl border border-[#263449] bg-[#101725] px-6 text-sm font-semibold text-[#F8FAFC] transition-colors hover:border-[#3B82F6] hover:bg-[#151D2B] whitespace-nowrap shrink-0"
              >
                See How It Works
              </a>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#94A3B8]">
              <span>JPG, JPEG, PNG, WEBP</span>
              <span aria-hidden="true">·</span>
              <span>Up to 10 MB</span>
              <span aria-hidden="true">·</span>
              <span>Genuine alpha-channel PNG output</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-[#263449] bg-[#101725] p-4 sm:p-6">
              <ImageDropzone onImageSelected={handleImageSelected} compact />
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Before & After Comparison Section */}
      <section className="border-b border-[#263449] bg-[#101725]">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-20">
          <div className="lg:col-span-5">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#F8FAFC] sm:text-3xl [text-wrap:balance]">
              Pixel-accurate cutouts with real transparency
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#94A3B8] sm:text-base">
              Slide between the original studio photograph and the isolated transparent PNG over a
              neutral checkerboard. SnapCut AI separates complex edges cleanly so your assets drop
              straight into storefronts, decks, and layouts.
            </p>
            <div className="mt-6 space-y-3 text-sm text-[#F8FAFC]">
              <div className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-[#22C5E8]" aria-hidden="true" />
                <span>Preserves crisp subject edges without halos</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-[#22C5E8]" aria-hidden="true" />
                <span>Never flattens alpha channels onto solid fills</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-[#22C5E8]" aria-hidden="true" />
                <span>Ready for immediate PNG download</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <DemoBeforeAfter onTryInEditor={handleTryDemoInEditor} />
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-b border-[#263449] bg-[#0B0F18]">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#F8FAFC] sm:text-3xl">
              How It Works
            </h2>
            <p className="mt-3 text-sm text-[#94A3B8] sm:text-base">
              Three focused steps from raw photo to production-ready transparent PNG.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              {
                step: '01. Upload Your Image',
                icon: Upload,
                text: 'Drop or select any JPG, JPEG, PNG, or WEBP image up to 10 MB directly in the browser.',
              },
              {
                step: '02. AI Removes the Background',
                icon: Sparkles,
                text: 'Our AI segmentation engine detects the main subject and strips the background cleanly.',
              },
              {
                step: '03. Download Your Image',
                icon: Download,
                text: 'Inspect the result on a transparency checkerboard and download snapcut-ai-result.png.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-2xl border border-[#263449] bg-[#151D2B] p-6"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#263449] bg-[#101725] text-[#22C5E8]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-5 font-display text-lg font-semibold text-[#F8FAFC]">
                    {item.step}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">{item.text}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="border-b border-[#263449] bg-[#101725]">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#F8FAFC] sm:text-3xl">
              Built solely for fast, dependable cutouts
            </h2>
            <p className="mt-3 text-sm text-[#94A3B8] sm:text-base">
              No bloated photo-suite menus. Every detail is engineered around one-click background
              removal.
            </p>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="rounded-2xl border border-[#263449] bg-[#151D2B] p-6"
                >
                  <Icon className="h-5 w-5 text-[#3B82F6]" aria-hidden="true" />
                  <h3 className="mt-4 font-display text-base font-semibold text-[#F8FAFC]">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">
                    {feature.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Target Audience */}
      <section className="border-b border-[#263449] bg-[#0B0F18]">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#F8FAFC] sm:text-3xl">
              Who uses SnapCut AI
            </h2>
            <p className="mt-3 text-sm text-[#94A3B8] sm:text-base">
              Designed for professionals and creators who need clean transparent assets without
              manual editing overhead.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {AUDIENCE.map((item) => (
              <div
                key={item.role}
                className="rounded-2xl border border-[#263449] bg-[#101725] p-6"
              >
                <h3 className="font-display text-base font-semibold text-[#F8FAFC]">{item.role}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">{item.outcome}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Preview */}
      <section className="border-b border-[#263449] bg-[#101725]">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#F8FAFC] sm:text-3xl">
                Transparent pricing for every stage
              </h2>
              <p className="mt-2 text-sm text-[#94A3B8] sm:text-base">
                Start free or upgrade as your volume grows.
              </p>
            </div>
            <Link
              to="/pricing"
              className="text-sm font-semibold text-[#22C5E8] hover:text-[#F8FAFC] whitespace-nowrap shrink-0"
            >
              Compare all plans →
            </Link>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            {(plansData?.plans ?? []).map((plan) => {
              const highlighted = plan.slug === 'pro';
              return (
                <div
                  key={plan.slug}
                  className={`flex flex-col rounded-2xl border p-6 ${
                    highlighted
                      ? 'border-[#3B82F6] bg-[#151D2B]'
                      : 'border-[#263449] bg-[#151D2B]'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-display text-lg font-bold text-[#F8FAFC]">{plan.name}</h3>
                    {highlighted && (
                      <span className="text-xs font-semibold text-[#22C5E8]">Most Popular</span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#94A3B8]">{plan.tagline}</p>

                  <div className="mt-5 flex items-baseline gap-1.5">
                    <span className="font-display text-3xl font-bold text-[#F8FAFC] tabular-nums">
                      {formatPrice(plan.monthlyPriceCents, plan.currency)}
                    </span>
                    {plan.monthlyPriceCents > 0 && (
                      <span className="text-xs text-[#94A3B8]">/ month</span>
                    )}
                  </div>

                  <div className="mt-4 flex items-center gap-3 text-xs text-[#94A3B8] tabular-nums">
                    <span>{plan.dailyLimit} / day</span>
                    <span aria-hidden="true">·</span>
                    <span>{plan.monthlyLimit.toLocaleString()} / month</span>
                  </div>

                  <ul className="mt-6 flex-1 space-y-2.5 text-sm text-[#F8FAFC]">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#22C5E8]" aria-hidden="true" />
                        <span className="text-[#94A3B8]">{feat}</span>
                      </li>
                    ))}
                  </ul>

                  <Link
                    to={plan.slug === 'free' ? '/editor' : `/pricing?plan=${plan.slug}`}
                    className={`mt-8 flex h-11 items-center justify-center rounded-xl text-sm font-semibold transition-opacity ${
                      highlighted
                        ? 'brand-gradient text-[#F8FAFC] hover:opacity-95'
                        : 'border border-[#263449] bg-[#101725] text-[#F8FAFC] hover:border-[#3B82F6]'
                    }`}
                  >
                    {plan.slug === 'free' ? 'Start Free' : `Choose ${plan.name}`}
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="bg-[#0B0F18]">
        <div className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 lg:py-24">
          <h2 className="font-display text-3xl font-bold tracking-tight text-[#F8FAFC] sm:text-4xl [text-wrap:balance]">
            Your Perfect Cutout Is Just One Click Away.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-sm text-[#94A3B8] sm:text-base">
            Upload your image now and export a transparent PNG in seconds.
          </p>
          <div className="mt-8">
            <Link
              to="/editor"
              className="brand-gradient inline-flex h-12 items-center justify-center rounded-xl px-8 text-sm font-semibold text-[#F8FAFC] transition-opacity hover:opacity-95"
            >
              Try SnapCut AI
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
