'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/useAuth';
import { useHousehold } from '@/lib/useHousehold';

export default function RecipesPage() {
  useAuth();
  const { householdId, loading } = useHousehold();
  const [recipes, setRecipes] = useState<any[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [ingredients, setIngredients] = useState('');
  const [steps, setSteps] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const d = await api(`/recipes?householdId=${householdId}`);
      setRecipes(d.recipes || []);
    } catch (e: any) {
      setError(e.message);
    }
  };

  useEffect(() => { if (householdId) load(); }, [householdId]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    const ing = ingredients
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        const m = s.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s+([A-Za-z]+)$/);
        return m ? { name: m[1], qty: Number(m[2]), unit: m[3] } : { name: s, qty: 1, unit: 'PIECE' };
      });
    try {
      await api('/recipes', {
        method: 'POST',
        body: { householdId, title, stepsMd: steps, ingredients: ing },
      });
      setTitle(''); setIngredients(''); setSteps('');
      setMessage('Recipe added ✓');
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const addToList = async (id: string) => {
    setMessage('');
    try {
      const d = await api(`/recipes/${id}/to-list`, { method: 'POST' });
      setMessage(`Added ${d.added} ingredient(s) to your list ✓`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading) return <div className="p-8 text-center text-slate-500">Loading…</div>;

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      <h1 className="text-2xl font-bold">Recipes</h1>
      {message && <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700 text-sm">{message}</div>}
      {error && <div className="p-3 rounded-xl bg-red-50 text-red-700 text-sm">{error}</div>}

      <form onSubmit={create} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <h2 className="font-semibold text-sm">Add a recipe</h2>
        <input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="Title (e.g. Tomato Rice)" className="w-full p-2.5 border border-slate-300 rounded-lg text-sm" />
        <textarea value={ingredients} onChange={(e) => setIngredients(e.target.value)} placeholder={'Ingredients — one per line: "Name qty UNIT"\ne.g. Basmati Rice 0.5 KG'} className="w-full p-2.5 border border-slate-300 rounded-lg text-sm min-h-24" />
        <textarea value={steps} onChange={(e) => setSteps(e.target.value)} placeholder="Steps (markdown)" className="w-full p-2.5 border border-slate-300 rounded-lg text-sm min-h-16" />
        <button className="px-4 py-2 bg-brand-600 text-white rounded-lg text-sm font-medium hover:bg-brand-700">Save recipe</button>
      </form>

      <div className="space-y-3">
        {recipes.length === 0 && <p className="text-sm text-slate-500">No recipes yet.</p>}
        {recipes.map((r) => (
          <div key={r.id} className="bg-white border border-slate-200 rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <button onClick={() => setExpanded(expanded === r.id ? null : r.id)} className="font-semibold text-left flex-1">
                {r.title} <span className="text-slate-400 text-xs">({r.ingredients.length} ingredients)</span>
              </button>
              <button onClick={() => addToList(r.id)} className="text-sm px-3 py-1.5 bg-brand-600 text-white rounded-lg hover:bg-brand-700">
                Add to list
              </button>
            </div>
            {expanded === r.id && (
              <div className="mt-3 text-sm">
                <ul className="space-y-1.5 text-slate-600">
                  {r.ingredients.map((i: any, idx: number) => (
                    <li key={idx}>• {i.name} — {i.qty} {i.unit}</li>
                  ))}
                </ul>
                <pre className="mt-3 whitespace-pre-wrap font-sans text-slate-500 border-t border-slate-100 pt-2">{r.stepsMd}</pre>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
