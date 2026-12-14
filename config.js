// Konfigurasi Koneksi Supabase (Aman untuk GitHub Pages - hanya Anon Public Key)
// Anda bisa mengisi URL dan Anon Key di bawah ini sebelum push ke GitHub,
// atau mengisinya langsung melalui layar "Hubungkan Supabase" saat aplikasi dibuka.

export const SUPABASE_CONFIG = {
  url: 'https://nhwqrvehgsbtpuadrocs.supabase.co',
  anonKey: 'sb_publishable_wthXys0YMSpdbhO86AA6JQ_tmgWrdjt'
};

const STORAGE_URL_KEY = 'roommenu_supabase_url';
const STORAGE_KEY_KEY = 'roommenu_supabase_anon_key';

export function getResolvedConfig() {
  const fileUrl = (SUPABASE_CONFIG.url || '').trim();
  const fileKey = (SUPABASE_CONFIG.anonKey || '').trim();
  const savedUrl = (localStorage.getItem(STORAGE_URL_KEY) || '').trim();
  const savedKey = (localStorage.getItem(STORAGE_KEY_KEY) || '').trim();

  const url = fileUrl && !fileUrl.includes('PROJECT_ID') ? fileUrl : savedUrl;
  const anonKey = fileKey && !fileKey.includes('YOUR_SUPABASE') ? fileKey : savedKey;

  return {
    url,
    anonKey,
    isConfigured: Boolean(url && anonKey && url.startsWith('http'))
  };
}

export function saveLocalSupabaseConfig(url, anonKey) {
  localStorage.setItem(STORAGE_URL_KEY, (url || '').trim());
  localStorage.setItem(STORAGE_KEY_KEY, (anonKey || '').trim());
}

export function clearLocalSupabaseConfig() {
  localStorage.removeItem(STORAGE_URL_KEY);
  localStorage.removeItem(STORAGE_KEY_KEY);
}
