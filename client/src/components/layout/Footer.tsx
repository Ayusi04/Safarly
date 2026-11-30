import { Compass, Instagram, Mail, Twitter } from 'lucide-react';
import { Link } from 'react-router-dom';

const NAV_LINKS = [
  { label: 'Explore India', to: '/explore' },
  { label: 'AI Trip Planner', to: '/plan' },
  { label: 'Dashboard', to: '/dashboard' },
  { label: 'Preferences', to: '/profile' },
];

const DESTINATION_LINKS = [
  { label: 'Rajasthan Heritage', to: '/explore?q=Rajasthan' },
  { label: 'Himalayan Escapes', to: '/explore?style=mountains-hills' },
  { label: 'Kerala Backwaters', to: '/explore?q=Kerala' },
  { label: 'Goa & Coastal Beaches', to: '/explore?style=beaches-islands' },
  { label: 'Northeast Adventures', to: '/explore?style=hidden-gems' },
  { label: 'Historical Ruins', to: '/explore?style=historical-places' },
];

export function Footer() {
  return (
    <footer className="bg-pine text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 pb-10 border-b border-white/10">
          {/* Brand */}
          <div className="md:col-span-1 space-y-4">
            <Link to="/" className="inline-flex items-center gap-2.5 group">
              <div className="w-9 h-9 rounded-xl bg-gold-brand flex items-center justify-center group-hover:scale-105 transition-transform duration-200">
                <Compass className="w-5 h-5 text-pine" />
              </div>
              <span className="font-display text-xl font-bold text-white">Safarly</span>
            </Link>
            <p className="text-sm text-white/75 leading-relaxed max-w-xs">
              Discover More. Travel Smarter. Go Safarly. Free AI-first travel companion for domestic journeys across India.
            </p>
            <div className="flex items-center gap-3 pt-1">
              <a href="#" aria-label="Follow on Twitter" className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors">
                <Twitter className="w-4 h-4" />
              </a>
              <a href="#" aria-label="Follow on Instagram" className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors">
                <Instagram className="w-4 h-4" />
              </a>
              <a href="mailto:hello@safarly.in" aria-label="Email us" className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors">
                <Mail className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Quick links */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-widest text-gold-brand mb-5">Navigate</h4>
            <ul className="space-y-3">
              {NAV_LINKS.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="text-sm text-white/70 hover:text-white transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Popular destinations */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-widest text-gold-brand mb-5">Popular Trips</h4>
            <ul className="space-y-3">
              {DESTINATION_LINKS.map((dest) => (
                <li key={dest.label}>
                  <Link
                    to={dest.to}
                    className="text-sm text-white/70 hover:text-white transition-colors"
                  >
                    {dest.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Budget highlights */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-widest text-gold-brand mb-5">Travel Budget</h4>
            <div className="space-y-3">
              {[
                { label: 'Budget trips', range: '₹1,000–₹2,000/day' },
                { label: 'Moderate trips', range: '₹2,500–₹5,000/day' },
                { label: 'Comfort trips', range: '₹6,000–₹12,000/day' },
              ].map((item) => (
                <div key={item.label} className="text-sm">
                  <span className="text-white/60">{item.label}</span>
                  <div className="text-white/90 font-semibold tabular-nums">{item.range}</div>
                </div>
              ))}
            </div>
            <div className="mt-6 bg-white/10 rounded-2xl px-4 py-3">
              <p className="text-xs text-white/70">All budgets in INR (₹), tailored for domestic travel</p>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-white/40">
          <p>© {new Date().getFullYear()} Safarly. Built for Indian domestic travellers.</p>
          <p>No international travel · No hidden fees · Just honest INR budgets</p>
        </div>
      </div>
    </footer>
  );
}
