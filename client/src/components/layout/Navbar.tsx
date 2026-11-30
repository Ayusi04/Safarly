import { useState } from 'react';
import { ChevronDown, Compass, Menu, User as UserIcon, X } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { useProfile } from '@/context/ProfileContext';

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { profile } = useProfile();

  const displayName = profile?.displayName || 'Traveller';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-semibold transition-all duration-200 pb-0.5 whitespace-nowrap ${
      isActive
        ? 'text-orange-brand border-b-2 border-orange-brand'
        : 'text-ink hover:text-pine'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-sand-border shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        {/* Logo */}
        <Link
          to="/"
          className="flex items-center gap-2.5 shrink-0 group"
          onClick={() => setMobileOpen(false)}
        >
          <div className="w-9 h-9 rounded-xl bg-pine flex items-center justify-center shadow-pine/30 shadow-md group-hover:scale-105 transition-transform duration-200">
            <Compass className="w-5 h-5 text-gold-brand" />
          </div>
          <div>
            <span className="font-display text-xl font-bold text-pine tracking-tight">Safarly</span>
          </div>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-8" aria-label="Primary navigation">
          <NavLink to="/explore" className={navLinkClass}>Explore India</NavLink>
          <NavLink to="/plan" className={navLinkClass}>AI Planner</NavLink>
          <NavLink to="/dashboard" className={navLinkClass}>My Journeys</NavLink>
        </nav>

        {/* Desktop profile */}
        <div className="hidden md:flex items-center gap-3">
          <Link
            to="/profile"
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-sand-border bg-sand-soft hover:border-pine/30 hover:bg-white transition-all duration-200"
          >
            {profile?.photoURL ? (
              <img
                src={profile.photoURL}
                alt={displayName}
                className="w-6 h-6 rounded-full object-cover"
              />
            ) : (
              <span className="w-6 h-6 rounded-full bg-pine text-gold-brand text-xs font-bold flex items-center justify-center">
                {initials || <UserIcon className="w-3.5 h-3.5" />}
              </span>
            )}
            <span className="text-sm font-semibold text-ink max-w-[120px] truncate">
              {displayName}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-mist" />
          </Link>
        </div>

        {/* Mobile toggle */}
        <button
          type="button"
          className="md:hidden p-2 rounded-xl text-pine hover:bg-sand-soft transition-colors"
          onClick={() => setMobileOpen((p) => !p)}
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-sand-border bg-white px-4 py-4 space-y-1 animate-fade-in">
          {[
            { to: '/explore', label: 'Explore India' },
            { to: '/plan', label: 'AI Planner' },
            { to: '/dashboard', label: 'Dashboard' },
            { to: '/profile', label: 'Profile & Preferences' },
          ].map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center px-4 py-3 rounded-xl text-sm font-semibold transition-colors ${
                  isActive ? 'bg-pine text-white' : 'text-ink hover:bg-sand-soft'
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </div>
      )}
    </header>
  );
}
