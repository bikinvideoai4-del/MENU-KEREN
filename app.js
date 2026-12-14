import { getResolvedConfig, saveLocalSupabaseConfig } from './config.js';
import {
  fetchActiveCategories,
  fetchMenusPaginated,
  fetchPublicSettings,
  resetSupabaseClient
} from './supabaseClient.js';
import { BistroSceneManager } from './scene3d.js';
import { AdminController } from './admin.js';

const TABLE_PAGE_LIMIT = 8;

const state = {
  stage: 'lobby', // 'lobby' | 'table' | 'detail'
  settings: {
    placename: '3D Room Menu',
    welcometext: 'Sentuh objek di atas meja untuk memilih kategori menu'
  },
  selectedCategory: null,
  selectedMenu: null,
  tableSearch: '',
  tableOffset: 0,
  tableTotal: 0,
  cache: {
    settingsLoaded: false,
    categories: null,
    menusByKey: new Map()
  }
};

// --- UI Helpers ---
const toastContainer = document.getElementById('toastContainer');
function showToast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = 'toast' + (type === 'success' ? ' is-success' : type === 'error' ? ' is-error' : '');
  el.textContent = message;
  toastContainer.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3600);
}

const confirmModal = document.getElementById('confirmModal');
const confirmTitle = document.getElementById('confirmTitle');
const confirmMessage = document.getElementById('confirmMessage');
const btnConfirmOk = document.getElementById('btnConfirmOk');
const btnConfirmCancel = document.getElementById('btnConfirmCancel');
let pendingConfirmAction = null;

function showConfirm(title, message, onConfirm) {
  confirmTitle.textContent = title;
  confirmMessage.textContent = message;
  pendingConfirmAction = onConfirm;
  confirmModal.classList.remove('is-hidden');
}

btnConfirmCancel.addEventListener('click', () => {
  pendingConfirmAction = null;
  confirmModal.classList.add('is-hidden');
});

btnConfirmOk.addEventListener('click', async () => {
  const fn = pendingConfirmAction;
  pendingConfirmAction = null;
  confirmModal.classList.add('is-hidden');
  if (typeof fn === 'function') {
    await fn();
  }
});

// --- DOM Elements ---
const roomCanvas = document.getElementById('roomCanvas');
const labelsLayer = document.getElementById('labelsLayer');
const btnBack = document.getElementById('btnBack');
const hudTitle = document.getElementById('hudTitle');
const hudSubtitle = document.getElementById('hudSubtitle');
const btnToggleSearch = document.getElementById('btnToggleSearch');
const btnResetCamera = document.getElementById('btnResetCamera');
const btnRefreshData = document.getElementById('btnRefreshData');
const tableSearchBar = document.getElementById('tableSearchBar');
const tableSearchForm = document.getElementById('tableSearchForm');
const tableSearchInput = document.getElementById('tableSearchInput');
const btnTableSearchClear = document.getElementById('btnTableSearchClear');
const sceneLoader = document.getElementById('sceneLoader');
const emptyStateBanner = document.getElementById('emptyStateBanner');
const emptyStateText = document.getElementById('emptyStateText');
const tablePager = document.getElementById('tablePager');
const btnTablePrev = document.getElementById('btnTablePrev');
const btnTableNext = document.getElementById('btnTableNext');
const tablePageInfo = document.getElementById('tablePageInfo');
const hudHint = document.getElementById('hudHint');
const btnAdminCorner = document.getElementById('btnAdminCorner');

// Detail Panel
const detailPanel = document.getElementById('detailPanel');
const detailCode = document.getElementById('detailCode');
const detailStatus = document.getElementById('detailStatus');
const detailName = document.getElementById('detailName');
const detailCategory = document.getElementById('detailCategory');
const detailPrice = document.getElementById('detailPrice');
const detailDescription = document.getElementById('detailDescription');

// Setup Modal
const setupModal = document.getElementById('setupModal');
const setupForm = document.getElementById('setupForm');
const setupUrlInput = document.getElementById('setupUrlInput');
const setupKeyInput = document.getElementById('setupKeyInput');
const btnSetupSave = document.getElementById('btnSetupSave');

function formatRupiah(num) {
  return 'Rp ' + Number(num || 0).toLocaleString('id-ID');
}

function setLoading(isLoading) {
  sceneLoader.classList.toggle('is-hidden', !isLoading);
}

function invalidateDataCache() {
  state.cache.settingsLoaded = false;
  state.cache.categories = null;
  state.cache.menusByKey.clear();
}

// --- Inisialisasi 3D Scene ---
const sceneManager = new BistroSceneManager(roomCanvas, labelsLayer, {
  onSelectCategory: async (category) => {
    await enterTableStage(category);
  },
  onSelectMenu: (menu) => {
    enterDetailStage(menu);
  }
});

// --- Inisialisasi Admin Controller ---
const adminController = new AdminController({
  showToast,
  showConfirm,
  onDataMutated: async () => {
    invalidateDataCache();
    await reloadCurrentStage();
  },
  onRequestSupabaseReset: () => {
    resetSupabaseClient();
    invalidateDataCache();
    openSetupModal();
  }
});

function updateHudForStage() {
  const isLobby = state.stage === 'lobby';
  const isTable = state.stage === 'table';
  const isDetail = state.stage === 'detail';

  btnBack.classList.toggle('is-hidden', isLobby);
  btnToggleSearch.classList.toggle('is-hidden', !isTable);
  detailPanel.classList.toggle('is-hidden', !isDetail);
  hudHint.classList.toggle('is-hidden', isDetail);

  if (!isTable) {
    tableSearchBar.classList.add('is-hidden');
    tablePager.classList.add('is-hidden');
  }

  if (isLobby) {
    hudTitle.textContent = state.settings.placename || '3D Room Menu';
    hudSubtitle.textContent = state.settings.welcometext || 'Pilih kategori menu di atas meja';
    hudHint.textContent = 'Geser untuk melihat ruangan • Ketuk kategori di atas meja';
  } else if (isTable && state.selectedCategory) {
    hudTitle.textContent = state.selectedCategory.name;
    hudSubtitle.textContent = state.selectedCategory.subtitle || state.settings.placename;
    hudHint.textContent = 'Geser untuk keliling meja • Ketuk menu untuk lihat detail';
  } else if (isDetail && state.selectedMenu) {
    hudTitle.textContent = state.selectedCategory ? state.selectedCategory.name : state.settings.placename;
    hudSubtitle.textContent = 'Detail Menu 3D';
  }
}

async function enterLobbyStage(forceRefresh = false) {
  state.stage = 'lobby';
  state.selectedCategory = null;
  state.selectedMenu = null;
  state.tableSearch = '';
  state.tableOffset = 0;
  tableSearchInput.value = '';
  emptyStateBanner.classList.add('is-hidden');
  updateHudForStage();

  try {
    if (!state.cache.settingsLoaded || forceRefresh) {
      setLoading(true);
      state.settings = await fetchPublicSettings();
      state.cache.settingsLoaded = true;
      document.title = state.settings.placename || '3D Room Menu';
      updateHudForStage();
    }

    if (!state.cache.categories || forceRefresh) {
      setLoading(true);
      state.cache.categories = await fetchActiveCategories();
    }

    if (state.cache.categories.length === 0) {
      emptyStateText.textContent = 'Belum ada kategori menu aktif. Masuk sebagai Admin untuk menambahkan.';
      emptyStateBanner.classList.remove('is-hidden');
    } else {
      emptyStateBanner.classList.add('is-hidden');
    }

    sceneManager.showLobby(state.cache.categories);
  } catch (err) {
    showToast(err.message || 'Gagal memuat ruangan menu.', 'error');
  } finally {
    setLoading(false);
  }
}

async function enterTableStage(category, forceRefresh = false) {
  state.stage = 'table';
  state.selectedCategory = category;
  state.selectedMenu = null;
  emptyStateBanner.classList.add('is-hidden');
  updateHudForStage();

  const cacheKey = category.id + '|' + state.tableSearch + '|' + state.tableOffset;

  try {
    let result = !forceRefresh ? state.cache.menusByKey.get(cacheKey) : null;
    if (!result) {
      setLoading(true);
      result = await fetchMenusPaginated({
        categoryId: category.id,
        search: state.tableSearch,
        onlyAvailable: false,
        limit: TABLE_PAGE_LIMIT,
        offset: state.tableOffset
      });
      state.cache.menusByKey.set(cacheKey, result);
    }

    state.tableTotal = result.total;
    const items = result.items || [];

    if (items.length === 0) {
      emptyStateText.textContent = state.tableSearch
        ? 'Tidak ada menu yang cocok dengan "' + state.tableSearch + '".'
        : 'Belum ada menu di kategori ini.';
      emptyStateBanner.classList.remove('is-hidden');
    } else {
      emptyStateBanner.classList.add('is-hidden');
    }

    const totalPages = Math.max(1, Math.ceil(state.tableTotal / TABLE_PAGE_LIMIT));
    const currentPage = Math.floor(state.tableOffset / TABLE_PAGE_LIMIT) + 1;
    tablePageInfo.textContent = 'Meja ' + currentPage + ' / ' + totalPages;
    btnTablePrev.disabled = state.tableOffset <= 0;
    btnTableNext.disabled = state.tableOffset + TABLE_PAGE_LIMIT >= state.tableTotal;
    tablePager.classList.toggle('is-hidden', totalPages <= 1);

    sceneManager.showTable(items);
  } catch (err) {
    showToast(err.message || 'Gagal memuat menu kategori.', 'error');
  } finally {
    setLoading(false);
  }
}

function enterDetailStage(menu) {
  state.stage = 'detail';
  state.selectedMenu = menu;
  emptyStateBanner.classList.add('is-hidden');

  detailCode.textContent = menu.code || '';
  detailName.textContent = menu.name || '';
  detailCategory.textContent = menu.categoryname || (state.selectedCategory && state.selectedCategory.name) || '';
  detailPrice.textContent = formatRupiah(menu.price);
  detailDescription.textContent = menu.description || 'Tidak ada keterangan tambahan.';

  const available = menu.isavailable !== false;
  detailStatus.textContent = available ? 'Tersedia' : 'Habis';
  detailStatus.className = 'status-badge ' + (available ? 'is-available' : 'is-unavailable');

  updateHudForStage();
  sceneManager.showDetail(menu);
}

async function reloadCurrentStage() {
  if (state.stage === 'lobby') {
    await enterLobbyStage(true);
  } else if (state.stage === 'table' && state.selectedCategory) {
    await enterTableStage(state.selectedCategory, true);
  } else if (state.stage === 'detail' && state.selectedCategory) {
    // Tetap refresh latar cache jika menu diedit dari admin
    await enterTableStage(state.selectedCategory, true);
  }
}

// --- Event Listeners HUD Pelanggan ---
btnBack.addEventListener('click', async () => {
  if (state.stage === 'detail' && state.selectedCategory) {
    await enterTableStage(state.selectedCategory, false);
  } else if (state.stage === 'table') {
    await enterLobbyStage(false);
  }
});

btnResetCamera.addEventListener('click', () => {
  sceneManager.resetCamera();
});

btnRefreshData.addEventListener('click', async () => {
  invalidateDataCache();
  await reloadCurrentStage();
  showToast('Data menu diperbarui.', 'success');
});

btnToggleSearch.addEventListener('click', () => {
  const hidden = tableSearchBar.classList.toggle('is-hidden');
  if (!hidden) {
    setTimeout(() => tableSearchInput.focus(), 50);
  }
});

tableSearchForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.selectedCategory) return;
  state.tableSearch = (tableSearchInput.value || '').trim();
  state.tableOffset = 0;
  await enterTableStage(state.selectedCategory, false);
});

btnTableSearchClear.addEventListener('click', async () => {
  if (!state.selectedCategory) return;
  tableSearchInput.value = '';
  state.tableSearch = '';
  state.tableOffset = 0;
  tableSearchBar.classList.add('is-hidden');
  await enterTableStage(state.selectedCategory, false);
});

btnTablePrev.addEventListener('click', async () => {
  if (!state.selectedCategory || state.tableOffset <= 0) return;
  state.tableOffset = Math.max(0, state.tableOffset - TABLE_PAGE_LIMIT);
  await enterTableStage(state.selectedCategory, false);
});

btnTableNext.addEventListener('click', async () => {
  if (!state.selectedCategory || state.tableOffset + TABLE_PAGE_LIMIT >= state.tableTotal) return;
  state.tableOffset += TABLE_PAGE_LIMIT;
  await enterTableStage(state.selectedCategory, false);
});

// Tombol Admin Tersembunyi
btnAdminCorner.addEventListener('click', async () => {
  const cfg = getResolvedConfig();
  if (!cfg.isConfigured) {
    openSetupModal();
    return;
  }
  await adminController.openEntry();
});

// --- Setup Supabase Modal ---
function openSetupModal() {
  const cfg = getResolvedConfig();
  setupUrlInput.value = cfg.url || '';
  setupKeyInput.value = cfg.anonKey || '';
  setupModal.classList.remove('is-hidden');
}

setupForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const url = (setupUrlInput.value || '').trim();
  const key = (setupKeyInput.value || '').trim();

  if (!url.startsWith('http') || !key) {
    showToast('Masukkan Project URL dan Anon Public Key yang valid.', 'error');
    return;
  }

  btnSetupSave.disabled = true;
  btnSetupSave.textContent = 'Menghubungkan...';
  try {
    saveLocalSupabaseConfig(url, key);
    resetSupabaseClient();
    invalidateDataCache();
    await fetchActiveCategories();
    setupModal.classList.add('is-hidden');
    showToast('Terhubung ke Supabase!', 'success');
    await enterLobbyStage(true);
  } catch (err) {
    showToast(err.message || 'Gagal terhubung ke Supabase. Periksa URL, Key, dan SQL schema.', 'error');
  } finally {
    btnSetupSave.disabled = false;
    btnSetupSave.textContent = 'Simpan & Muat Ruangan 3D';
  }
});

// --- Bootstrap Awal ---
async function initApp() {
  const cfg = getResolvedConfig();
  if (!cfg.isConfigured) {
    hudTitle.textContent = '3D Room Menu';
    hudSubtitle.textContent = 'Menunggu koneksi Supabase';
    openSetupModal();
    return;
  }
  await enterLobbyStage(true);
}

initApp();
