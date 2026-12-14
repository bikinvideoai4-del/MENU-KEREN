import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { getResolvedConfig } from './config.js';

let clientInstance = null;
let clientSignature = '';

const ADMIN_TOKEN_KEY = 'roommenu_admin_token';

export function getSupabaseClient() {
  const cfg = getResolvedConfig();
  if (!cfg.isConfigured) {
    throw new Error('Koneksi Supabase belum diatur. Masukkan Project URL dan Anon Key.');
  }
  const sig = cfg.url + '::' + cfg.anonKey;
  if (!clientInstance || clientSignature !== sig) {
    clientInstance = createClient(cfg.url, cfg.anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    });
    clientSignature = sig;
  }
  return clientInstance;
}

export function resetSupabaseClient() {
  clientInstance = null;
  clientSignature = '';
}

export function getStoredAdminToken() {
  return (sessionStorage.getItem(ADMIN_TOKEN_KEY) || '').trim();
}

export function setStoredAdminToken(token) {
  if (token) {
    sessionStorage.setItem(ADMIN_TOKEN_KEY, String(token));
  } else {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  }
}

async function callRpc(fnName, params = {}) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc(fnName, params);
  if (error) {
    throw new Error(error.message || 'Gagal berkomunikasi dengan server Supabase.');
  }
  return data;
}

// --- API PUBLIK (PELANGGAN) ---

export async function fetchPublicSettings() {
  const rows = await callRpc('getpublicsettings');
  if (Array.isArray(rows) && rows.length > 0) {
    return rows[0];
  }
  return {
    placename: '3D Room Menu',
    welcometext: 'Sentuh objek di atas meja untuk memilih kategori menu'
  };
}

export async function fetchActiveCategories() {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('categories')
    .select('id, code, name, subtitle, presetmodel, accentcolor, sortorder, isactive')
    .eq('isactive', true)
    .order('sortorder', { ascending: true })
    .order('createdat', { ascending: true });

  if (error) {
    throw new Error(error.message || 'Gagal memuat kategori.');
  }
  return data || [];
}

export async function fetchMenusPaginated({
  categoryId = null,
  search = '',
  onlyAvailable = false,
  limit = 8,
  offset = 0
} = {}) {
  const res = await callRpc('getmenuspaginated', {
    p_categoryid: categoryId || null,
    p_search: String(search || '').trim(),
    p_onlyavailable: Boolean(onlyAvailable),
    p_limit: Number(limit) || 8,
    p_offset: Number(offset) || 0
  });
  return {
    items: Array.isArray(res && res.items) ? res.items : [],
    total: Number((res && res.total) || 0),
    limit: Number((res && res.limit) || limit),
    offset: Number((res && res.offset) || offset)
  };
}

// --- API ADMIN (TERPROTEKSI PIN & TOKEN SESI) ---

export async function loginAdminWithPin(pin) {
  const res = await callRpc('verifyadminpin', { p_pin: String(pin || '').trim() });
  if (!res || !res.success) {
    throw new Error((res && res.message) || 'Kode PIN tidak valid.');
  }
  setStoredAdminToken(res.token);
  return res;
}

export async function checkAdminSession() {
  const token = getStoredAdminToken();
  if (!token) return false;
  try {
    const res = await callRpc('validateadmintoken', { p_token: token });
    const isValid = Boolean(res && res.valid);
    if (!isValid) setStoredAdminToken('');
    return isValid;
  } catch {
    return false;
  }
}

export async function logoutAdminSession() {
  const token = getStoredAdminToken();
  setStoredAdminToken('');
  if (!token) return;
  try {
    await callRpc('adminlogout', { p_token: token });
  } catch {
    // Abaikan error jaringan saat logout
  }
}

export async function fetchAdminDashboardData() {
  const token = getStoredAdminToken();
  return callRpc('admingetalldata', { p_token: token });
}

export async function saveCategoryAdmin(payload) {
  const token = getStoredAdminToken();
  return callRpc('adminupsertcategory', {
    p_token: token,
    p_id: payload.id || null,
    p_name: String(payload.name || '').trim(),
    p_subtitle: String(payload.subtitle || '').trim(),
    p_presetmodel: String(payload.presetmodel || 'drink_tray'),
    p_accentcolor: String(payload.accentcolor || '#D97706'),
    p_sortorder: Number(payload.sortorder) || 1,
    p_isactive: Boolean(payload.isactive)
  });
}

export async function deleteCategoryAdmin(id) {
  const token = getStoredAdminToken();
  return callRpc('admindeletecategory', {
    p_token: token,
    p_id: id
  });
}

export async function saveMenuAdmin(payload) {
  const token = getStoredAdminToken();
  return callRpc('adminupsertmenu', {
    p_token: token,
    p_id: payload.id || null,
    p_categoryid: payload.categoryid,
    p_name: String(payload.name || '').trim(),
    p_price: Number(payload.price) || 0,
    p_description: String(payload.description || '').trim(),
    p_presetmodel: String(payload.presetmodel || 'juice_glass'),
    p_liquidcolor: String(payload.liquidcolor || '#F59E0B'),
    p_accentcolor: String(payload.accentcolor || '#10B981'),
    p_customglburl: payload.customglburl ? String(payload.customglburl).trim() : null,
    p_isavailable: Boolean(payload.isavailable),
    p_sortorder: Number(payload.sortorder) || 1
  });
}

export async function deleteMenuAdmin(id) {
  const token = getStoredAdminToken();
  return callRpc('admindeletemenu', {
    p_token: token,
    p_id: id
  });
}

export async function saveSettingsAdmin(payload) {
  const token = getStoredAdminToken();
  return callRpc('adminupdatesettings', {
    p_token: token,
    p_placename: String(payload.placename || '').trim(),
    p_welcometext: String(payload.welcometext || '').trim(),
    p_newpin: payload.newpin ? String(payload.newpin).trim() : null
  });
}

export async function uploadGlbModelFile(file) {
  if (!file) throw new Error('Pilih file .glb atau .gltf terlebih dahulu.');
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (ext !== 'glb' && ext !== 'gltf') {
    throw new Error('Format file harus .glb atau .gltf.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Ukuran file maksimal 15 MB agar ringan dibuka di HP pelanggan.');
  }

  const supabase = getSupabaseClient();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = 'models/' + Date.now() + '_' + safeName;

  const { error } = await supabase.storage
    .from('menumodels')
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: ext === 'glb' ? 'model/gltf-binary' : 'model/gltf+json'
    });

  if (error) {
    throw new Error(error.message || 'Gagal mengunggah file 3D ke Supabase Storage.');
  }

  const { data } = supabase.storage.from('menumodels').getPublicUrl(filePath);
  return data.publicUrl;
}
