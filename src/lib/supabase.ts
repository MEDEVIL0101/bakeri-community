import { createClient } from '@supabase/supabase-js';
import { DEMO } from '../demo/flag';
import { demoFetch, demoSession } from '../demo/server';

// Public project URL + anon key (same values the storefront ships). All writes are scoped by RLS.
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL || 'https://aqhebjxaynvtvurwedrl.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFxaGVianhheW52dHZ1cndlZHJsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU4MTgwOTMsImV4cCI6MjA5MTM5NDA5M30.XgkgwDM5nyrmoJtNNNRDiBQePcBFGew13TbK76y_aOI';

// Demo mode swaps the network for in-browser sample data (src/demo). Real sessions are untouched.
const DEMO_KEY = 'bakeri-community-demo-auth';
if (DEMO) { try { localStorage.setItem(DEMO_KEY, JSON.stringify(demoSession())); } catch { /* private mode */ } }

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, DEMO ? {
  auth: { persistSession: true, autoRefreshToken: false, detectSessionInUrl: false, storageKey: DEMO_KEY },
  global: { fetch: demoFetch },
} : {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'bakeri-community-auth' },
});

export const MAIN_SITE = 'https://bakeriapp.com';
export const shopURL = (slug: string) => `${MAIN_SITE}/${encodeURIComponent(slug)}/`;
export const siteURL = (path: string) => `${window.location.origin}/${path.replace(/^\//, '')}`;
