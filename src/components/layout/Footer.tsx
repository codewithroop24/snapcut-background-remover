import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="border-t border-[#263449] bg-[#101725]">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <Link to="/" className="inline-flex items-center gap-3">
              <img
                src="/assets/aistudio/image_db3f8297.png"
                alt="SnapCut AI official logo"
                className="h-12 w-12 rounded-xl border border-[#263449] object-contain bg-[#0B0F18]"
              />
              <span className="font-display text-lg font-bold text-[#F8FAFC]">SnapCut AI</span>
            </Link>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[#94A3B8]">
              AI-powered image background removal built for e-commerce sellers, designers, creators,
              and teams. Clean transparent PNG cutouts in seconds with automatic 30-minute temporary
              asset expiration.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#F8FAFC]">Product</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#94A3B8]">
              <li>
                <Link to="/editor" className="transition-colors hover:text-[#F8FAFC]">
                  Background Remover
                </Link>
              </li>
              <li>
                <Link to="/pricing" className="transition-colors hover:text-[#F8FAFC]">
                  Pricing
                </Link>
              </li>
              <li>
                <Link to="/dashboard" className="transition-colors hover:text-[#F8FAFC]">
                  Dashboard
                </Link>
              </li>
              <li>
                <Link to="/contact" className="transition-colors hover:text-[#F8FAFC]">
                  Contact
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#F8FAFC]">Legal</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#94A3B8]">
              <li>
                <Link to="/privacy" className="transition-colors hover:text-[#F8FAFC]">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="transition-colors hover:text-[#F8FAFC]">
                  Terms of Service
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-[#263449] pt-8 text-xs text-[#94A3B8] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} SnapCut AI. All rights reserved.</p>
          <p>Images are processed via AI and automatically removed after 30 minutes.</p>
        </div>
      </div>
    </footer>
  );
}
