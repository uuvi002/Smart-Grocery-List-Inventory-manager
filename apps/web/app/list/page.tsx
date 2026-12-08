'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/useAuth';
import { useHousehold } from '@/lib/useHousehold';

export default function ListPage() {
  useAuth();
  const { householdId, loading } = useHousehold();
  const [listId, setListId] = useState('');
  const [entries, setEntries] = useState<any[]>([]);
  const [groupByAisle, setGroupByAisle] = useState(false);
  const [item, setItem] = useState('');
  const [qty, setQty] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const d = await api(`/list/current?householdId=${householdId}`);
      setListId(d.list.id);
      setEntries(d.entries || []);
    } catch (e: any) {
      setError(e.message);
    }
  };

  useEffect(() => { if (householdId) load(); }, [householdId]);

  const toggle = async (id: string, checked: boolean) => {
    await api(`/list/entry/${id}/check`, { method: 'PATCH', body: { checked } });
    load();
  };

  const deleteEntry = async (id: string) => {
    await api(`/list/entry/${id}`, { method: 'DELETE' });
    load();
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item.trim()) return;
    await api(`/list/${listId}/add`, {
      method: 'POST',
      body: { customText: item.trim(), qty: qty ? Number(qty) : undefined, unit: qty ? 'PIECE' : undefined, source: 'MANUAL' },
    });
    setItem('');
    setQty('');
    load();
  };

  if (loading) return <div className="p-8 text-center text-slate-500">Loading…</div>;

  const groups: Record<string, any[]> = {};
  if (groupByAisle) {
    for (const e of entries) {
      const a = e.aisle || 'Other';
      (groups[a] ||= []).push(e);
    }
  }

  const renderEntry = (e: any) => (
    <li key={e.id} className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-white">
      <input
        type="checkbox" checked={e.checked}
        onChange={(ev) => toggle(e.id, ev.target.checked)}
        className="w-5 h-5 accent-brand-600"
      />
      <div className="flex-1">
        <div className={'font-medium ' + (e.checked ? 'line-through text-slate-400' : '')}>{e.name}</div>
        <div className="text-xs text-slate-500">
          {e.qty ? `${e.qty} ${e.unit || ''}` : ''}
          {e.source ? ` • ${e.source}` : ''}
          {e.aisle ? ` • ${e.aisle}` : ''}
        </div>
      </div>
      <button onClick={() => deleteEntry(e.id)} className="text-slate-400 hover:text-red-600 text-sm px-2">✕</button>
    </li>
  );

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-4">
      {error && <div className="p-3 rounded-xl bg-red-50 text-red-700 text-sm">{error}</div>}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Grocery List</h1>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={groupByAisle} onChange={(e) => setGroupByAisle(e.target.checked)} className="accent-brand-600" />
          Group by aisle
        </label>
      </div>

      <form onSubmit={add} className="flex gap-2">
        <input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Add item (e.g. Dishwash liquid)" className="flex-1 p-2.5 border border-slate-300 rounded-lg text-sm" />
        <input value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Qty" className="w-20 p-2.5 border border-slate-300 rounded-lg text-sm" />
        <button className="px-4 bg-brand-600 text-white rounded-lg text-sm font-medium hover:bg-brand-700">Add</button>
      </form>

      {groupByAisle ? (
        Object.entries(groups).map(([aisle, list]) => (
          <div key={aisle}>
            <h2 className="font-semibold text-sm text-slate-500 uppercase tracking-wide mb-2">{aisle}</h2>
            <ul className="space-y-2">{list.map(renderEntry)}</ul>
          </div>
        ))
      ) : (
        <ul className="space-y-2">
          {entries.length === 0 ? <p className="text-sm text-slate-500">Your list is empty.</p> : entries.map(renderEntry)}
        </ul>
      )}
    </div>
  );
}
