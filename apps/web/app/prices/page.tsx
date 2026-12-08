'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/useAuth';
import { useHousehold } from '@/lib/useHousehold';

export default function PricesPage() {
  useAuth();
  const { householdId, loading } = useHousehold();
  const [items, setItems] = useState<any[]>([]);
  const [itemId, setItemId] = useState('');
  const [history, setHistory] = useState<any[]>([]);
  const [price, setPrice] = useState('');
  const [store, setStore] = useState('');
  const [error, setError] = useState('');

  const loadItems = async () => {
    try {
      const d = await api(`/inventory/items?householdId=${householdId}`);
      setItems(d.items || []);
      if (d.items?.length && !itemId) setItemId(d.items[0].id);
    } catch (e: any) {
      setError(e.message);
    }
  };

  useEffect(() => { if (householdId) loadItems(); }, [householdId]);

  useEffect(() => {
    if (!itemId) return;
    (async () => {
      try {
        const d = await api(`/prices/item/${itemId}/history`);
        setHistory(d.history || []);
      } catch (e: any) {
        setError(e.message);
      }
    })();
  }, [itemId]);

  const addPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/prices', { method: 'POST', body: { itemId, price: Number(price), store: store || undefined } });
      setPrice(''); setStore('');
      const d = await api(`/prices/item/${itemId}/history`);
      setHistory(d.history || []);
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading) return <div className="p-8 text-center text-slate-500">Loading…</div>;

  const trend = (h: any[]) => {
    if (h.length < 2) return null;
    const first = h[h.length - 1].price;
    const last = h[0].price;
    if (last < first) return { dir: 'down', text: `▼ ${(first - last).toFixed(2)} cheaper` };
    if (last > first) return { dir: 'up', text: `▲ ${(last - first).toFixed(2)} pricier` };
    return { dir: 'flat', text: '= stable' };
  };
  const t = trend(history);

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-5">
      <h1 className="text-2xl font-bold">Price Tracker</h1>
      {error && <div className="p-3 rounded-xl bg-red-50 text-red-700 text-sm">{error}</div>}

      <div>
        <label className="text-sm text-slate-600 block mb-1.5">Item</label>
        <select value={itemId} onChange={(e) => setItemId(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm bg-white">
          {items.length === 0 && <option value="">No items</option>}
          {items.map((it) => (
            <option key={it.id} value={it.id}>{it.name}</option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-sm">Recent prices</h2>
          {t && <span className={`text-xs font-medium ${t.dir === 'down' ? 'text-emerald-600' : t.dir === 'up' ? 'text-red-600' : 'text-slate-500'}`}>{t.text}</span>}
        </div>
        {history.length === 0 ? (
          <p className="text-sm text-slate-500 mt-2">No prices recorded yet.</p>
        ) : (
          <ul className="mt-2 space-y-1.5 text-sm">
            {history.map((h) => (
              <li key={h.id} className="flex justify-between text-slate-600">
                <span>{h.store || 'Unknown store'}</span>
                <span className="font-medium">{h.currency} {h.price}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form onSubmit={addPrice} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <h2 className="font-semibold text-sm">Record a price</h2>
        <div className="flex gap-2">
          <input type="number" step="0.01" min="0" required placeholder="Price (₹)" value={price} onChange={(e) => setPrice(e.target.value)} className="flex-1 p-2.5 border border-slate-300 rounded-lg text-sm" />
          <input placeholder="Store (optional)" value={store} onChange={(e) => setStore(e.target.value)} className="flex-1 p-2.5 border border-slate-300 rounded-lg text-sm" />
        </div>
        <button className="px-4 py-2 bg-brand-600 text-white rounded-lg text-sm font-medium hover:bg-brand-700">Save price</button>
      </form>
    </div>
  );
}
