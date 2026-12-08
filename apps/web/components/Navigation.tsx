'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { clearToken, getStoredUser, getToken } from '@/lib/api';
import { useState } from 'react';

const links = [
  { href: '/', label: 'Home' },
  { href: '/list', label: 'List' },
  { href: '/pantry', label: 'Pantry' },
  { href: '/recipes', label: 'Recipes' },
  { href: '/prices', label: 'Prices' },
  { href: '/household', label: 'Household' },
];

export default function Navigation() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const authed = !!getToken();
  const user = getStoredUser();

  const logout = () => {
    clearToken();
    router.push('/login');
  };

  if (!authed) {
    return (
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 font-bold text-brand-600">
            <span className="text-xl">🛒</span> Smart Grocery
          </Link>
          <div className="flex gap-3 text-sm">
            <Link href="/login" className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50">
              Login
            </Link>
            <Link href="/register" className="px-3 py-1.5 rounded-lg bg-brand-600 text-white hover:bg-brand-700">
              Register
            </Link>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
      <div className="max-w-5xl mx-auto px-4 py-3">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 font-bold text-brand-600">
            <span className="text-xl">🛒</span> Smart Grocery
          </Link>
          <div className="flex items-center gap-3">
            {user?.email && <span className="text-xs text-slate-500 hidden sm:inline">{user.email}</span>}
            <button onClick={logout} className="text-sm text-slate-500 hover:text-red-600">
              Logout
            </button>
          </div>
        </div>
        <nav className="mt-2 flex gap-1 overflow-x-auto text-sm">
          {links.map((l) => {
            const active = pathname === l.href;
            return (
              <Link
                key={l.href}
                href={l.href}
                className={
                  'px-3 py-1.5 rounded-lg whitespace-nowrap ' +
                  (active ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100')
                }
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
