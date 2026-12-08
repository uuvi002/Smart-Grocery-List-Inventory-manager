'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/useAuth';
import { useHousehold } from '@/lib/useHousehold';

export default function PantryPage() {
  useAuth();
  const { householdId, loading } = useHousehold();
  const [lots, setLots] = useState<any[]>([]);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const d = await api(`/inventory/overview?householdId=${householdId}`);
      setLots(d.lots || []);
    } catch (e: any) {
      setError(e.message);
    }
  };

  useEffect(() => { if (householdId) load(); }, [householdId]);

  const badge = (l: any) => {
    if (l.heat === 'expired') return 'bg-red-500 text-white';
    if (l.heat === 'soon') return 'bg-amber-400 text-amber-950';
    return 'bg-emerald-100 text-emerald-800';
  };
  const label = (l: any) => {
    if (l.heat === 'expired') return 'Expired';
    if (l.heat === 'soon') return `${l.daysLeft}d left`;
    return l.daysLeft === null ? 'No expiry' : `${l.daysLeft}d left`;
  };

  if (loading) return <div className="p-8 text-center text-slate-500">Loading…</div>;

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-4">
      <h1 className="text-2xl font-bold">Pantry</h1>
      {error && <div className="p-3 rounded-xl bg-red-50 text-red-700 text-sm">{error}</div>}
      {lots.length === 0 ? (
        <p className="text-sm text-slate-500">No inventory yet. Add items to get started.</p>
      ) : (
        <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
          {lots.map((l) => (
            <div key={l.lotId} className="p-4 rounded-2xl bg-white border border-slate-200">
              <div className="font-medium">{l.itemName}</div>
              <div className="text-sm text-slate-500">{l.qty} {l.unit}</div>
              <span className={`inline-block mt-2 px-2 py-1 text-xs rounded ${badge(l)}`}>{label(l)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
