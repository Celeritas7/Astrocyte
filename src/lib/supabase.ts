import type { SupabaseClient } from '@supabase/supabase-js';

// Same project and public key as Akatsuki (Celeritas7/akatsuki js/config.js). Safe to ship: RLS guards every row.
const url = () => import.meta.env.VITE_SUPABASE_URL || 'https://wylxvmkcrexwfpjpbhyy.supabase.co';
const publicKey = () => import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_e3pDOuxIdstaC7s0a680kQ_R10TrAyv';

// All the apps share one origin (celeritas7.github.io), so localStorage is shared too.
// An own slot means signing out here never signs Akatsuki out.
export const AUTH_KEY = 'astrocyte.auth';

let client: Promise<SupabaseClient> | null = null;
/** Loaded on demand: signed out, the app makes no request to Supabase. */
export function getClient() {
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(url(), publicKey(), { auth: { storageKey: AUTH_KEY }, global: { headers: { 'x-akatsuki-app': 'astrocyte' } } }));
  client.catch(() => { client = null; }); // offline before the chunk was cached: allow a retry
  return client;
}

/** Where Google and the magic link return to: the app's own base path, exact case. */
export const redirectTo = () => window.location.origin + import.meta.env.BASE_URL;

/** A stored session, even if its token has expired. Supabase deletes it once it is refused. */
export function hasSession() {
  try { return !!localStorage.getItem(AUTH_KEY); } catch { return false; }
}
/** Is there a session to restore, or a sign-in coming back in the URL? */
export function hasAuthTrace() {
  return hasSession() || /[#&](access_token|error_description)=/.test(window.location.hash);
}
