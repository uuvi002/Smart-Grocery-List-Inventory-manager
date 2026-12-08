'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/useAuth';
import { useHousehold } from '@/lib/useHousehold';

export default function HouseholdPage() {
  useAuth();
  const { householdId, loading } = useHousehold();
  const [detail, setDetail] = useState<any>(null);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const d = await api(`/households/${householdId}`);
      setDetail(d.household);
    } catch (e: any) {
      setError(e.message);
    }
  };

  useEffect(() => { if (householdId) load(); }, [householdId]);

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(''); setError('');
    try {
      await api(`/households/${householdId}/invite`, { method: 'POST', body: { email } });
      setEmail('');
      setMessage('Invited ✓');
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading) return <div className="p-8 text-center text-slate-500">Loading…</div>;

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-5">
      <h1 className="text-2xl font-bold">Household</h1>
      {message && <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700 text-sm">{message}</div>}
      {error && <div className="p-3 rounded-xl bg-red-50 text-red-700 text-sm">{error}</div>}

      <div className="bg-white border border-slate-200 rounded-2xl p-4">
        <h2 className="font-semibold">{detail?.name ?? 'Family household'}</h2>
        <p className="text-sm text-slate-500 mt-1">{detail?.members?.length ?? 0} members</p>
        <ul className="mt-3 space-y-2 text-sm">
          {detail?.members?.map((m: any) => (
            <li key={m.id} className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div>
                <div className="font-medium">{m.user.name || m.user.email}</div>
                <div className="text-slate-500 text-xs">{m.user.email}</div>
              </div>
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                {m.role}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <form onSubmit={invite} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <h2 className="font-semibold text-sm">Invite a family member</h2>
        <p className="text-xs text-slate-500">They must already have an account. The list syncs across everyone.</p>
        <div className="flex gap-2">
          <input type="email" required placeholder="member@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className="flex-1 p-2.5 border border-slate-300 rounded-lg text-sm" />
          <button className="px-4 bg-brand-600 text-white rounded-lg text-sm font-medium hover:bg-brand-700">Invite</button>
        </div>
      </form>
    </div>
  );
}
