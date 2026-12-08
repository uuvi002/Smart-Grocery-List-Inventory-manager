'use client';

import { useEffect, useState } from 'react';
import { api, getToken } from './api';

// Returns the active household id (first membership) or null if not authed.
export function useHousehold() {
  const [householdId, setHouseholdId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!getToken()) {
        setLoading(false);
        return;
      }
      try {
        const d = await api('/households');
        if (mounted) setHouseholdId(d.households?.[0]?.id || null);
      } catch {
        /* ignore */
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  return { householdId, loading };
}
