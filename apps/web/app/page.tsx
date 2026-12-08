'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/useAuth';
import { useHousehold } from '@/lib/useHousehold';

export default function HomePage() {
  useAuth();
  const { householdId, loading: hhLoading } = useHousehold();
  const [stats, setStats] = useState<any>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!householdId) return;
    (async () => {
      try {
        const hh = await api(`/households/${householdId}`);
        const ov = await api(`/inventory/overview?householdId=${householdId}`);
        const lots = ov.lots || [];
        const low = lots.filter((l: any) => l.heat === 'soon' || l.heat === 'expired').length;
        setStats({
          items: hh.stats.items,
          lowStock: low,
          expiring: lots.filter((l: any) => l.heat === 'soon').length,
          notifications: hh.stats.pendingNotifications,
          household: hh.household.name,
        });
        setNotifications(hh.notifications || []);
      } catch (e: any) {
        setError(e.message);
      }
    })();
  }, [householdId]);

  if (hhLoading) return <div className="p-8 text-center text-slate-500">Loading…</div>;
  if (!householdId) return <div className="p-8 text-center text-slate-500">Join or create a household to get started.</div>;

  const cards = [
    { label: 'Inventory items', value: stats?.items ?? '–', href: '/pantry' },
    { label: 'Low / expiring lots', value: stats?.lowStock ?? '–', href: '/pantry' },
    { label: 'Expiring ≤ 3 days', value: stats?.expiring ?? '–', href: '/pantry' },
    { label: 'Pending notifications', value: stats?.notifications ?? '–', href: '/pantry' },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      {error && <div className="p-3 rounded-xl bg-red-50 text-red-700 text-sm">{error}</div>}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Welcome back 👋</h1>
          <p className="text-slate-500 text-sm">Household: {stats?.household ?? '—'}</p>
        </div>
        <Link href="/list" className="px-4 py-2 bg-brand-600 text-white rounded-xl text-sm font-medium hover:bg-brand-700">
          Open grocery list
        </Link>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className="block p-4 rounded-2xl bg-white border border-slate-200 hover:shadow-md transition-shadow">
            <div className="text-2xl font-extrabold text-brand-600">{c.value}</div>
            <div className="text-xs text-slate-500 mt-1">{c.label}</div>
          </Link>
        ))}
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-4">
        <h2 className="font-semibold mb-3">Smart alerts</h2>
        {notifications.length === 0 ? (
          <p className="text-sm text-slate-500">No pending alerts. Everything looks great 🎉</p>
        ) : (
          <ul className="space-y-2">
            {notifications.map((n) => (
              <li key={n.id} className="flex items-start gap-2 text-sm p-2 rounded-lg bg-slate-50">
                <span>{n.kind === 'expiry' ? '⏰' : '📦'}</span>
                <div>
                  <div className="font-medium">{n.title}</div>
                  <div className="text-slate-500 text-xs">{n.message}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
