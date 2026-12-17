// The browser client. supabase-js is loaded by a <script> tag with an exact version.
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';

export const client = SUPABASE_URL && window.supabase
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
  : null;
