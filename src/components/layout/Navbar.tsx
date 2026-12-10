import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';

export function Navbar() {
  const { user, authReady } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (path: string) => location.pathname === path;

  const linkClass = (path: string) =>
    `whitespace-nowrap shrink-0 text-sm font-medium transition-colors ${
      isActive(path)
        ? 'text-[#22C5E8]'
        : 'text-[#94A3B8] hover:text-[#F8FAFC]'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-[#263449] bg-[#0B0F18]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Brand Mark (official uploaded logo, single line) */}
        <Link
          to="/"
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C5E8] rounded-lg"
        >
          <img
            src="/assets/aistudio/image_db3f8297.png"
            alt="SnapCut AI"
            className="h-9 w-9 rounded-lg object-contain bg-[#0B0F18]"
          />
          <span className="font-display text-lg font-bold tracking-tight text-[#F8FAFC]">
            SnapCut AI
          </span>
        </Link>

        {/* Zone 2: Concise single-line navigation links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
          <Link to="/" className={linkClass('/')}>
            Home
          </Link>
          <a href="/#how-it-works" className="whitespace-nowrap shrink-0 text-sm font-medium text-[#94A3B8] transition-colors hover:text-[#F8FAFC]">
            How It Works
          </a>
          <Link to="/pricing" className={linkClass('/pricing')}>
            Pricing
          </Link>
          {authReady && user ? (
            <>
              <Link to="/dashboard" className={linkClass('/dashboard')}>
                Dashboard
              </Link>
              <Link to="/settings" className={linkClass('/settings')}>
                Settings
              </Link>
            </>
          ) : (
            <>
              <Link to="/login" className={linkClass('/login')}>
                Login
              </Link>
              <Link to="/signup" className={linkClass('/signup')}>
                Sign Up
              </Link>
            </>
          )}
        </nav>

        {/* Zone 3: Single primary CTA + mobile drawer toggle */}
        <div className="flex items-center gap-3 shrink-0">
          <Link
            to="/editor"
            className="brand-gradient hidden sm:inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-semibold text-[#F8FAFC] transition-opacity hover:opacity-95 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C5E8]"
          >
            Remove Background
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#263449] bg-[#101725] text-[#F8FAFC] md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#263449] bg-[#101725] px-4 py-4 md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-2">
            <Link
              to="/"
              onClick={() => setMobileOpen(false)}
              className="flex h-11 items-center rounded-lg px-3 text-sm font-medium text-[#F8FAFC] hover:bg-[#151D2B]"
            >
              Home
            </Link>
            <a
              href="/#how-it-works"
              onClick={() => setMobileOpen(false)}
              className="flex h-11 items-center rounded-lg px-3 text-sm font-medium text-[#94A3B8] hover:bg-[#151D2B] hover:text-[#F8FAFC]"
            >
              How It Works
            </a>
            <Link
              to="/pricing"
              onClick={() => setMobileOpen(false)}
              className="flex h-11 items-center rounded-lg px-3 text-sm font-medium text-[#F8FAFC] hover:bg-[#151D2B]"
            >
              Pricing
            </Link>
            {authReady && user ? (
              <>
                <Link
                  to="/dashboard"
                  onClick={() => setMobileOpen(false)}
                  className="flex h-11 items-center rounded-lg px-3 text-sm font-medium text-[#F8FAFC] hover:bg-[#151D2B]"
                >
                  Dashboard
                </Link>
                <Link
                  to="/settings"
                  onClick={() => setMobileOpen(false)}
                  className="flex h-11 items-center rounded-lg px-3 text-sm font-medium text-[#F8FAFC] hover:bg-[#151D2B]"
                >
                  Settings
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex h-11 items-center rounded-lg px-3 text-sm font-medium text-[#F8FAFC] hover:bg-[#151D2B]"
                >
                  Login
                </Link>
                <Link
                  to="/signup"
                  onClick={() => setMobileOpen(false)}
                  className="flex h-11 items-center rounded-lg px-3 text-sm font-medium text-[#F8FAFC] hover:bg-[#151D2B]"
                >
                  Sign Up
                </Link>
              </>
            )}
            <Link
              to="/editor"
              onClick={() => setMobileOpen(false)}
              className="brand-gradient mt-2 flex h-11 items-center justify-center rounded-lg px-4 text-sm font-semibold text-[#F8FAFC]"
            >
              Remove Background
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
