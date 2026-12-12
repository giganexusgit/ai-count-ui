const readEnv = (key: string): string | undefined => {
  const value = import.meta.env[key];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
};

export const env = {
  apiBaseUrl: readEnv('VITE_API_BASE_URL') || '/api/v1',
  supabaseUrl:
    readEnv('VITE_SUPABASE_URL') || 'https://ptrgmrowgcwrkojtjyhi.supabase.co',
  supabaseAnonKey:
    readEnv('VITE_SUPABASE_ANON_KEY') ||
    'sb_publishable_PrX0kcVZgyL-nwPv6HX_fQ_5JhTC5Gu',
};

export const hasSupabaseConfig = Boolean(env.supabaseUrl && env.supabaseAnonKey);