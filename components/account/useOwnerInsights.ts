'use client';
// Loads the owner's insights for "המודעות שלי": badge numbers, money and interest per
// item, and what people near them searched for this week.
import { useEffect, useState } from 'react';
import { demandByConcept, type Demand } from '@/lib/demand';
import { loadDemand, loadItemStats, loadOwnerSummary, type ItemStats, type OwnerSummary } from '@/lib/insights';

export function useOwnerInsights(signedIn: boolean) {
  const [summary, setSummary] = useState<OwnerSummary | null>(null);
  const [stats, setStats] = useState<Map<number, ItemStats>>(new Map());
  const [demand, setDemand] = useState<Demand[] | null>(null);   // null = still loading
  const [area, setArea] = useState<string | null>(null);
  useEffect(() => {
    if (!signedIn) return;
    let off = false;
    Promise.all([loadOwnerSummary(), loadItemStats(), loadDemand()])
      .then(([sum, st, rows]) => {
        if (off) return;
        setSummary(sum); setStats(st); setDemand(demandByConcept(rows)); setArea(rows[0]?.area ?? null);
      })
      .catch(() => { if (!off) setDemand([]); });
    return () => { off = true; };
  }, [signedIn]);
  return { summary, stats, demand, area };
}
