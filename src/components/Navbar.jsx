/**
 * CyberShield Phase 4 — Navbar (Auth-Aware)
 *
 * When authenticated: shows user initial, name, and a Sign Out button.
 * When not authenticated: shows Login and Register links.
 * During initial session check (loading=true): renders a placeholder
 * to prevent layout shift.
 */

import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Menu,
  X,
  ExternalLink,
  LogIn,
  UserPlus,
  LogOut,
  LayoutDashboard,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_LINKS = [
  { label: 'Home', to: '/', hash: '' },
  { label: 'Scanner', to: '/scanner', hash: '' },
  { label: 'About', to: '/about', hash: '' },
  { label: 'Safety Guide', to: '/safety-guide' },
  { label: 'Privacy', to: '/privacy-policy' },
];

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, loading, logout } = useAuth();

  const isHome = location.pathname === '/';

  function closeMenu() {
    setMenuOpen(false);
  }

  function handleHashLink(hash) {
    closeMenu();
    if (isHome && hash) {
      const el = document.querySelector(hash);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  }

  async function handleLogout() {
    closeMenu();
    await logout();
    navigate('/', { replace: true });
  }

  // User initial for the avatar
  const initial = user?.name?.charAt(0)?.toUpperCase() ?? '?';
  const dashboardPath = user?.role === 'admin' ? '/admin' : '/dashboard';

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#080d18]/90 backdrop-blur-md">
      <nav
        aria-label="Main navigation"
        className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4"
      >
        {/* Brand Logo */}
        <Link
          to="/"
          onClick={closeMenu}
          className="flex items-center gap-3 group focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-lg"
        >
          <div className="rounded-xl bg-cyan-400/10 p-2.5 text-cyan-400 transition-colors group-hover:bg-cyan-400/20">
            <ShieldCheck size={28} />
          </div>
          <div>
            <span className="text-xl font-bold tracking-wide text-white">
              Cyber<span className="text-cyan-400">Shield</span>
            </span>
            <p className="text-xs text-slate-400 font-normal leading-none mt-0.5">
              Digital Safety Platform
            </p>
          </div>
        </Link>

        {/* Desktop Navigation Links */}
        <div className="hidden items-center gap-6 text-sm font-medium text-slate-300 lg:flex">
          {NAV_LINKS.map((link) => {
            if (link.hash) {
              return (
                <a
                  key={link.label}
                  href={isHome ? link.hash : `/${link.hash}`}
                  onClick={() => handleHashLink(link.hash)}
                  className="transition hover:text-cyan-400 focus:outline-none focus-visible:text-cyan-400"
                >
                  {link.label}
                </a>
              );
            }
            if (link.external) {
              return (
                <a
                  key={link.label}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 transition hover:text-cyan-400 focus:outline-none focus-visible:text-cyan-400"
                >
                  {link.label}
                  <ExternalLink size={12} className="opacity-60" />
                </a>
              );
            }
            return (
              <Link
                key={link.label}
                to={link.to}
                onClick={closeMenu}
                className={`transition hover:text-cyan-400 focus:outline-none focus-visible:text-cyan-400 ${
                  location.pathname === link.to && !link.hash ? 'text-cyan-400' : ''
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </div>

        {/* Desktop Auth Area */}
        <div className="hidden items-center gap-3 lg:flex">
          {loading ? (
            // Skeleton placeholder — prevents layout shift during session check
            <div className="h-9 w-32 rounded-xl bg-slate-800/60 animate-pulse" />
          ) : user ? (
            // Authenticated: show user chip + dashboard link + logout
            <div className="flex items-center gap-3">
              <Link
                to={dashboardPath}
                className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-slate-800/60 px-3 py-2 transition hover:border-cyan-400/30 hover:bg-cyan-400/5"
                title={`Go to ${user.role === 'admin' ? 'admin panel' : 'dashboard'}`}
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-cyan-400/20 text-cyan-400 font-bold text-xs shrink-0">
                  {initial}
                </div>
                <div className="hidden sm:block">
                  <p className="text-xs font-semibold text-white leading-tight max-w-[120px] truncate">
                    {user.name}
                  </p>
                  <p className="text-[10px] text-slate-400 leading-tight">
                    {user.role === 'admin' ? 'Administrator' : 'My Account'}
                  </p>
                </div>
                {user.role === 'admin' ? (
                  <ShieldAlert size={13} className="text-rose-400 shrink-0" />
                ) : (
                  <LayoutDashboard size={13} className="text-slate-400 shrink-0" />
                )}
              </Link>

              <button
                id="navbar-logout"
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-3 py-2 text-sm font-medium text-slate-300 transition hover:border-rose-400/40 hover:text-rose-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
              >
                <LogOut size={14} />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          ) : (
            // Not authenticated: Login + Register
            <>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:border-cyan-400/50 hover:text-cyan-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <LogIn size={15} /> Login
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <UserPlus size={15} /> Register
              </Link>
            </>
          )}
        </div>

        {/* Mobile Hamburger */}
        <button
          type="button"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          onClick={() => setMenuOpen((prev) => !prev)}
          className="rounded-lg border border-white/10 p-2 text-slate-300 hover:text-white hover:bg-white/5 lg:hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </nav>

      {/* Mobile Navigation Dropdown */}
      {menuOpen && (
        <div
          id="mobile-menu"
          className="border-t border-white/10 bg-[#0b1220] px-6 py-4 space-y-1 lg:hidden"
        >
          {NAV_LINKS.map((link) => {
            if (link.hash) {
              return (
                <a
                  key={link.label}
                  href={isHome ? link.hash : `/${link.hash}`}
                  onClick={() => handleHashLink(link.hash)}
                  className="block rounded-lg px-3 py-2.5 text-slate-300 hover:text-white hover:bg-white/5"
                >
                  {link.label}
                </a>
              );
            }
            if (link.external) {
              return (
                <a
                  key={link.label}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={closeMenu}
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-slate-300 hover:text-white hover:bg-white/5"
                >
                  {link.label}
                  <ExternalLink size={12} className="opacity-60" />
                </a>
              );
            }
            return (
              <Link
                key={link.label}
                to={link.to}
                onClick={closeMenu}
                className="block rounded-lg px-3 py-2.5 text-slate-300 hover:text-white hover:bg-white/5"
              >
                {link.label}
              </Link>
            );
          })}

          {/* Mobile Auth Buttons */}
          <div className="pt-3 flex flex-col gap-2 border-t border-white/10 mt-2">
            {user ? (
              <>
                <Link
                  to={dashboardPath}
                  onClick={closeMenu}
                  className="flex w-full items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm font-medium text-slate-200 hover:border-cyan-400/30 hover:bg-cyan-400/5"
                >
                  <div className="flex h-6 w-6 items-center justify-center rounded-md bg-cyan-400/20 text-cyan-400 font-bold text-xs">
                    {initial}
                  </div>
                  <span>{user.name}</span>
                  {user.role === 'admin' && (
                    <span className="ml-auto text-[10px] font-semibold text-rose-400 bg-rose-400/10 border border-rose-400/20 rounded-full px-2 py-0.5">
                      Admin
                    </span>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 hover:border-rose-400/40 hover:text-rose-400"
                >
                  <LogOut size={15} /> Sign Out
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={closeMenu}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 hover:border-cyan-400/50 hover:text-cyan-400"
                >
                  <LogIn size={15} /> Login
                </Link>
                <Link
                  to="/register"
                  onClick={closeMenu}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-300"
                >
                  <UserPlus size={15} /> Register
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
