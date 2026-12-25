// src/hooks/useSWRCache.js
// Lightweight stale-while-revalidate with ETag support
// Uses browser HTTP cache + localStorage ETags for cross-device freshness

import { useState, useEffect, useCallback, useRef } from 'react';

// Simple in-memory dedupe (like SWR's dedupingInterval)
const inflight = new Map();

export function useSWR(key, fetcher, options = {}) {
  const { 
    revalidateOnFocus = false, 
    dedupingInterval = 30000,
    fallbackData = null 
  } = options;

  const [data, setData] = useState(() => fallbackData);
  const [error, setError] = useState(null);
  const [isValidating, setIsValidating] = useState(false);
  const etagRef = useRef(localStorage.getItem(`etag:${key}`) || null);
  const lastFetchRef = useRef(0);

  const revalidate = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && now - lastFetchRef.current < dedupingInterval) return;
    if (inflight.has(key)) return inflight.get(key);

    setIsValidating(true);
    const headers = {};
    const etag = etagRef.current;
    if (etag && !force) headers['If-None-Match'] = etag;

    const promise = (async () => {
      try {
        const res = await fetch(`${process.env.REACT_APP_API_URL || ''}${key}`, {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('et_access')}`,
            ...headers,
          },
        });
        lastFetchRef.current = Date.now();

        if (res.status === 304) {
          setIsValidating(false);
          return data;
        }

        const newEtag = res.headers.get('ETag');
        if (newEtag) {
          etagRef.current = newEtag;
          localStorage.setItem(`etag:${key}`, newEtag);
        }

        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        setData(json);
        setError(null);
        return json;
      } catch (err) {
        setError(err.message);
        throw err;
      } finally {
        inflight.delete(key);
        setIsValidating(false);
      }
    })();

    inflight.set(key, promise);
    return promise;
  }, [key, dedupingInterval]);

  // Initial fetch
  useEffect(() => {
    let mounted = true;
    
    const doFetch = async () => {
      if (inflight.has(key)) return inflight.get(key);
      
      const etag = etagRef.current;
      const headers = etag ? { 'If-None-Match': etag } : {};
      
      const promise = (async () => {
        try {
          const res = await fetch(`${process.env.REACT_APP_API_URL || ''}${key}`, {
            headers: {
              'Authorization': `Bearer ${localStorage.getItem('et_access')}`,
            },
          });

          if (res.status === 304) return data;

          const newEtag = res.headers.get('ETag');
          if (newEtag) {
            etagRef.current = newEtag;
            localStorage.setItem(`etag:${key}`, newEtag);
          }

          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const json = await res.json();
          if (mounted) { setData(json); setError(null); }
          return json;
        } catch (err) {
          if (mounted) setError(err.message);
        } finally {
          inflight.delete(key);
        }
      })();

      inflight.set(key, promise);
      return promise;
    };
    
    doFetch();

    return () => { mounted = false; };
  }, [key]);

  // Focus revalidation
  useEffect(() => {
    if (!revalidateOnFocus) return;
    const onFocus = () => revalidate();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [revalidateOnFocus, key]);

  return { data, error, isValidating, mutate: revalidate };
}

// Multi-key hook for dashboard
export function useDashboardSWR() {
  const stats = useSWR('/api/trades/stats', null, { fallbackData: null, dedupingInterval: 30000 });
  const inr = useSWR('/api/wallet/balance', null, { fallbackData: null, dedupingInterval: 30000 });
  const trades = useSWR('/api/transactions/my?limit=4', null, { fallbackData: { transactions: [] }, dedupingInterval: 30000 });
  const emissions = useSWR('/api/emissions/my', null, { fallbackData: null, dedupingInterval: 60000 });
  const news = useSWR('/api/news/carbon', null, { fallbackData: { items: [] }, dedupingInterval: 300000 });
  
  // Load everything in parallel on mount
  useEffect(() => {
    Promise.allSettled([
      stats.mutate(),
      inr.mutate(),
      trades.mutate(),
      emissions.mutate(),
      news.mutate(),
    ]);
  }, [stats.mutate, inr.mutate, trades.mutate, emissions.mutate, news.mutate]);

  return {
    // Match old interface
    platformStats: stats.data,
    statsError: stats.error,
    statsLoading: stats.isValidating && !stats.data,
    statsTs: stats.data ? Date.now() : null,
    
    inrBalance: inr.data?.balance ?? null,
    inrBalError: inr.error,
    inrLoading: inr.isValidating && !inr.data,
    
    myTrades: trades.data?.transactions?.slice(0, 4) || [],
    tradesError: trades.error,
    tradesLoading: trades.isValidating && !trades.data,
    
    emissionsData: emissions.data,
    emissionsError: emissions.error,
    emissionsLoading: emissions.isValidating && !emissions.data,
    
    newsItems: news.data?.items || [],
    newsError: news.error,
    newsLoading: news.isValidating && !news.data,
    
    networkStatus: { backend: 'ONLINE', backendMs: null },
    
    actions: {
      fetchStats: () => stats.mutate(true),
      fetchTrades: () => trades.mutate(true),
      fetchEmissions: () => emissions.mutate(true),
      fetchNews: () => news.mutate(true),
      fetchInrBalance: () => inr.mutate(true),
      fetchAlerts: async () => {},
      checkNetwork: async () => {},
      fetchEsg: async () => {},
      refresh: async () => {
        await Promise.allSettled([
          stats.mutate(true),
          inr.mutate(true),
          trades.mutate(true),
          emissions.mutate(true),
          news.mutate(true),
        ]);
      },
    },
  };
}

export default useSWR;