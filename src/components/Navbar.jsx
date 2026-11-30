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
    <header className="sticky top-0 z-40 border-b border-[#E2E4E9] bg-white">
      <nav
        aria-label="Main navigation"
        className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3.5"
      >
        {/* Brand Logo */}
        <Link
          to="/"
          onClick={closeMenu}
          className="flex items-center gap-3 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5E4B] rounded-lg"
        >
          <div className="rounded-lg border border-[#C5DDD5] bg-[#ECF4F1] p-2 text-[#1F5E4B] transition-colors group-hover:bg-[#DFEBE6]">
            <ShieldCheck size={24} />
          </div>
          <div>
            <span className="text-lg font-bold tracking-tight text-[#1A202C]">
              Cyber<span className="text-[#1F5E4B]">Shield</span>
            </span>
            <p className="text-[11px] text-[#6B7280] font-normal leading-none mt-0.5">
              Digital Safety Platform
            </p>
          </div>
        </Link>

        {/* Desktop Navigation Links */}
        <div className="hidden items-center gap-6 text-sm font-medium text-[#4A5568] lg:flex">
          {NAV_LINKS.map((link) => {
            if (link.hash) {
              return (
                <a
                  key={link.label}
                  href={isHome ? link.hash : `/${link.hash}`}
                  onClick={() => handleHashLink(link.hash)}
                  className="transition-colors hover:text-[#1A202C] focus:outline-none focus-visible:text-[#1F5E4B]"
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
                  className="inline-flex items-center gap-1 transition-colors hover:text-[#1A202C] focus:outline-none focus-visible:text-[#1F5E4B]"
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
                className={`transition-colors hover:text-[#1A202C] focus:outline-none focus-visible:text-[#1F5E4B] ${
                  location.pathname === link.to && !link.hash ? 'text-[#1F5E4B] font-semibold' : ''
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </div>

        {/* Desktop Auth Area */}
        <div className="hidden items-center gap-2.5 lg:flex">
          {loading ? (
            <div className="h-9 w-32 rounded-lg bg-[#F3F2EE]" />
          ) : user ? (
            <div className="flex items-center gap-2.5">
              <Link
                to={dashboardPath}
                className="flex items-center gap-2.5 rounded-lg border border-[#E2E4E9] bg-[#FAF9F6] px-3 py-1.5 transition-colors hover:border-[#CBD0D8] hover:bg-[#F3F2EE]"
                title={`Go to ${user.role === 'admin' ? 'admin panel' : 'dashboard'}`}
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#ECF4F1] border border-[#C5DDD5] text-[#1F5E4B] font-bold text-xs shrink-0">
                  {initial}
                </div>
                <div className="hidden sm:block">
                  <p className="text-xs font-semibold text-[#1A202C] leading-tight max-w-[120px] truncate">
                    {user.name}
                  </p>
                  <p className="text-[10px] text-[#6B7280] leading-tight">
                    {user.role === 'admin' ? 'Administrator' : 'My Account'}
                  </p>
                </div>
                {user.role === 'admin' ? (
                  <ShieldAlert size={13} className="text-[#A62626] shrink-0" />
                ) : (
                  <LayoutDashboard size={13} className="text-[#6B7280] shrink-0" />
                )}
              </Link>

              <button
                id="navbar-logout"
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD0D8] bg-white px-3 py-2 text-xs font-medium text-[#4A5568] transition-colors hover:border-[#EFC5C5] hover:bg-[#FDF2F2] hover:text-[#A62626] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5E4B]"
              >
                <LogOut size={14} />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD0D8] bg-white px-4 py-2 text-sm font-medium text-[#1A202C] transition-colors hover:bg-[#F3F2EE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5E4B]"
              >
                <LogIn size={15} /> Login
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1F5E4B] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#17493A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5E4B]"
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
          className="rounded-lg border border-[#E2E4E9] p-2 text-[#4A5568] hover:text-[#1A202C] hover:bg-[#F3F2EE] lg:hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5E4B]"
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </nav>

      {/* Mobile Navigation Dropdown */}
      {menuOpen && (
        <div
          id="mobile-menu"
          className="border-t border-[#E2E4E9] bg-white px-6 py-4 space-y-1 lg:hidden"
        >
          {NAV_LINKS.map((link) => {
            if (link.hash) {
              return (
                <a
                  key={link.label}
                  href={isHome ? link.hash : `/${link.hash}`}
                  onClick={() => handleHashLink(link.hash)}
                  className="block rounded-lg px-3 py-2.5 text-sm text-[#4A5568] hover:text-[#1A202C] hover:bg-[#F3F2EE]"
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
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-[#4A5568] hover:text-[#1A202C] hover:bg-[#F3F2EE]"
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
                className="block rounded-lg px-3 py-2.5 text-sm text-[#4A5568] hover:text-[#1A202C] hover:bg-[#F3F2EE]"
              >
                {link.label}
              </Link>
            );
          })}

          {/* Mobile Auth Buttons */}
          <div className="pt-3 flex flex-col gap-2 border-t border-[#E2E4E9] mt-2">
            {user ? (
              <>
                <Link
                  to={dashboardPath}
                  onClick={closeMenu}
                  className="flex w-full items-center gap-2 rounded-lg border border-[#E2E4E9] bg-[#FAF9F6] px-4 py-2.5 text-sm font-medium text-[#1A202C] hover:bg-[#F3F2EE]"
                >
                  <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#ECF4F1] border border-[#C5DDD5] text-[#1F5E4B] font-bold text-xs">
                    {initial}
                  </div>
                  <span>{user.name}</span>
                  {user.role === 'admin' && (
                    <span className="ml-auto text-[10px] font-semibold text-[#A62626] bg-[#FCEFEF] border border-[#EFC5C5] rounded px-2 py-0.5">
                      Admin
                    </span>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#CBD0D8] px-4 py-2.5 text-sm font-medium text-[#4A5568] hover:border-[#EFC5C5] hover:bg-[#FDF2F2] hover:text-[#A62626]"
                >
                  <LogOut size={15} /> Sign Out
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={closeMenu}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#CBD0D8] px-4 py-2.5 text-sm font-medium text-[#1A202C] hover:bg-[#F3F2EE]"
                >
                  <LogIn size={15} /> Login
                </Link>
                <Link
                  to="/register"
                  onClick={closeMenu}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1F5E4B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#17493A]"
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
