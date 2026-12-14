import {
  checkAdminSession,
  deleteCategoryAdmin,
  deleteMenuAdmin,
  fetchAdminDashboardData,
  fetchMenusPaginated,
  loginAdminWithPin,
  logoutAdminSession,
  saveCategoryAdmin,
  saveMenuAdmin,
  saveSettingsAdmin,
  uploadGlbModelFile
} from './supabaseClient.js';
import { clearLocalSupabaseConfig } from './config.js';
import { CATEGORY_PRESETS, MENU_PRESETS } from './models3d.js';

function formatRupiah(num) {
  return 'Rp ' + Number(num || 0).toLocaleString('id-ID');
}

function setBtnBusy(btn, busy, busyText) {
  if (!btn) return;
  if (busy) {
    if (!btn.dataset.origLabel) btn.dataset.origLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = busyText || 'Memproses...';
  } else {
    btn.disabled = false;
    if (btn.dataset.origLabel) {
      btn.textContent = btn.dataset.origLabel;
    }
  }
}

export class AdminController {
  constructor({ showToast, showConfirm, onDataMutated, onRequestSupabaseReset }) {
    this.showToast = showToast;
    this.showConfirm = showConfirm;
    this.onDataMutated = onDataMutated;
    this.onRequestSupabaseReset = onRequestSupabaseReset;

    this.categories = [];
    this.menus = [];
    this.menuTotal = 0;
    this.menuOffset = 0;
    this.menuLimit = 8;
    this.nextCatCode = 'CAT-AUTO';
    this.nextMnuCode = 'MNU-AUTO';
    this.settings = { placename: '', welcometext: '' };

    this._cacheDom();
    this._populatePresetSelects();
    this._bindEvents();
  }

  _cacheDom() {
    this.pinModal = document.getElementById('pinModal');
    this.pinForm = document.getElementById('pinForm');
    this.pinInput = document.getElementById('pinInput');
    this.btnPinSubmit = document.getElementById('btnPinSubmit');
    this.btnPinCancel = document.getElementById('btnPinCancel');
    this.btnClosePinModal = document.getElementById('btnClosePinModal');

    this.adminOverlay = document.getElementById('adminOverlay');
    this.adminPlaceLabel = document.getElementById('adminPlaceLabel');
    this.btnAdminClose = document.getElementById('btnAdminClose');
    this.btnAdminLogout = document.getElementById('btnAdminLogout');

    this.metricTotalMenu = document.getElementById('metricTotalMenu');
    this.metricTotalCat = document.getElementById('metricTotalCat');

    this.tabButtons = Array.from(document.querySelectorAll('.admin-tab'));
    this.tabMenus = document.getElementById('tabMenus');
    this.tabCategories = document.getElementById('tabCategories');
    this.tabSettings = document.getElementById('tabSettings');

    this.adminSearchForm = document.getElementById('adminSearchForm');
    this.adminMenuSearch = document.getElementById('adminMenuSearch');
    this.adminMenuCatFilter = document.getElementById('adminMenuCatFilter');
    this.adminMenuTableBody = document.getElementById('adminMenuTableBody');
    this.adminMenuPageInfo = document.getElementById('adminMenuPageInfo');
    this.btnAdminMenuPrev = document.getElementById('btnAdminMenuPrev');
    this.btnAdminMenuNext = document.getElementById('btnAdminMenuNext');
    this.btnAddMenu = document.getElementById('btnAddMenu');

    this.adminCatTableBody = document.getElementById('adminCatTableBody');
    this.btnAddCategory = document.getElementById('btnAddCategory');

    this.settingsForm = document.getElementById('settingsForm');
    this.setPlaceName = document.getElementById('setPlaceName');
    this.setWelcomeText = document.getElementById('setWelcomeText');
    this.setNewPin = document.getElementById('setNewPin');
    this.btnSaveSettings = document.getElementById('btnSaveSettings');
    this.btnResetSupabaseConfig = document.getElementById('btnResetSupabaseConfig');

    // Menu Form Modal
    this.menuFormModal = document.getElementById('menuFormModal');
    this.menuModalTitle = document.getElementById('menuModalTitle');
    this.menuForm = document.getElementById('menuForm');
    this.menuIdInput = document.getElementById('menuIdInput');
    this.menuCodeInput = document.getElementById('menuCodeInput');
    this.menuCategoryInput = document.getElementById('menuCategoryInput');
    this.menuNameInput = document.getElementById('menuNameInput');
    this.menuPriceInput = document.getElementById('menuPriceInput');
    this.menuPresetInput = document.getElementById('menuPresetInput');
    this.menuSortInput = document.getElementById('menuSortInput');
    this.menuLiquidColorInput = document.getElementById('menuLiquidColorInput');
    this.menuLiquidHex = document.getElementById('menuLiquidHex');
    this.menuAccentColorInput = document.getElementById('menuAccentColorInput');
    this.menuAccentHex = document.getElementById('menuAccentHex');
    this.menuGlbUrlInput = document.getElementById('menuGlbUrlInput');
    this.menuGlbFileInput = document.getElementById('menuGlbFileInput');
    this.btnUploadGlb = document.getElementById('btnUploadGlb');
    this.menuDescInput = document.getElementById('menuDescInput');
    this.menuAvailableInput = document.getElementById('menuAvailableInput');
    this.btnSaveMenuForm = document.getElementById('btnSaveMenuForm');
    this.btnCancelMenuForm = document.getElementById('btnCancelMenuForm');
    this.btnCloseMenuModal = document.getElementById('btnCloseMenuModal');

    // Category Form Modal
    this.catFormModal = document.getElementById('catFormModal');
    this.catModalTitle = document.getElementById('catModalTitle');
    this.catForm = document.getElementById('catForm');
    this.catIdInput = document.getElementById('catIdInput');
    this.catCodeInput = document.getElementById('catCodeInput');
    this.catSortInput = document.getElementById('catSortInput');
    this.catNameInput = document.getElementById('catNameInput');
    this.catSubtitleInput = document.getElementById('catSubtitleInput');
    this.catPresetInput = document.getElementById('catPresetInput');
    this.catColorInput = document.getElementById('catColorInput');
    this.catColorHex = document.getElementById('catColorHex');
    this.catActiveInput = document.getElementById('catActiveInput');
    this.btnSaveCatForm = document.getElementById('btnSaveCatForm');
    this.btnCancelCatForm = document.getElementById('btnCancelCatForm');
    this.btnCloseCatModal = document.getElementById('btnCloseCatModal');
  }

  _populatePresetSelects() {
    this.menuPresetInput.innerHTML = '';
    MENU_PRESETS.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.value;
      opt.textContent = p.label;
      this.menuPresetInput.appendChild(opt);
    });

    this.catPresetInput.innerHTML = '';
    CATEGORY_PRESETS.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.value;
      opt.textContent = p.label;
      this.catPresetInput.appendChild(opt);
    });
  }

  _bindEvents() {
    // PIN Login Modal
    this.btnClosePinModal.addEventListener('click', () => this.closePinModal());
    this.btnPinCancel.addEventListener('click', () => this.closePinModal());
    this.pinForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const pin = (this.pinInput.value || '').trim();
      if (pin.length < 6) {
        this.showToast('PIN minimal 6 digit.', 'error');
        return;
      }
      setBtnBusy(this.btnPinSubmit, true, 'Memeriksa...');
      try {
        await loginAdminWithPin(pin);
        this.pinInput.value = '';
        this.closePinModal();
        await this.openDashboard();
      } catch (err) {
        this.showToast(err.message || 'PIN salah.', 'error');
      } finally {
        setBtnBusy(this.btnPinSubmit, false);
      }
    });

    // Dashboard Close / Logout
    this.btnAdminClose.addEventListener('click', () => {
      this.adminOverlay.classList.add('is-hidden');
    });
    this.btnAdminLogout.addEventListener('click', async () => {
      await logoutAdminSession();
      this.adminOverlay.classList.add('is-hidden');
      this.showToast('Berhasil keluar dari sesi Admin.', 'success');
    });

    // Tabs
    this.tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.tab;
        this.tabButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
        this.tabMenus.classList.toggle('is-hidden', target !== 'menus');
        this.tabCategories.classList.toggle('is-hidden', target !== 'categories');
        this.tabSettings.classList.toggle('is-hidden', target !== 'settings');
      });
    });

    // Filter & Pagination Menu
    this.adminSearchForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      this.menuOffset = 0;
      await this.loadAdminMenus();
    });
    this.adminMenuCatFilter.addEventListener('change', async () => {
      this.menuOffset = 0;
      await this.loadAdminMenus();
    });
    this.btnAdminMenuPrev.addEventListener('click', async () => {
      if (this.menuOffset <= 0) return;
      this.menuOffset = Math.max(0, this.menuOffset - this.menuLimit);
      await this.loadAdminMenus();
    });
    this.btnAdminMenuNext.addEventListener('click', async () => {
      if (this.menuOffset + this.menuLimit >= this.menuTotal) return;
      this.menuOffset += this.menuLimit;
      await this.loadAdminMenus();
    });

    // Menu Form
    this.btnAddMenu.addEventListener('click', () => this.openMenuModal(null));
    this.btnCloseMenuModal.addEventListener('click', () => this.menuFormModal.classList.add('is-hidden'));
    this.btnCancelMenuForm.addEventListener('click', () => this.menuFormModal.classList.add('is-hidden'));

    this.menuLiquidColorInput.addEventListener('input', () => {
      this.menuLiquidHex.textContent = this.menuLiquidColorInput.value.toUpperCase();
    });
    this.menuAccentColorInput.addEventListener('input', () => {
      this.menuAccentHex.textContent = this.menuAccentColorInput.value.toUpperCase();
    });

    this.btnUploadGlb.addEventListener('click', async () => {
      const file = this.menuGlbFileInput.files && this.menuGlbFileInput.files[0];
      setBtnBusy(this.btnUploadGlb, true, 'Mengunggah...');
      try {
        const publicUrl = await uploadGlbModelFile(file);
        this.menuGlbUrlInput.value = publicUrl;
        this.menuPresetInput.value = 'custom_glb';
        this.showToast('File 3D berhasil diunggah ke Supabase.', 'success');
      } catch (err) {
        this.showToast(err.message || 'Gagal mengunggah file .glb.', 'error');
      } finally {
        setBtnBusy(this.btnUploadGlb, false);
      }
    });

    this.menuForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        id: this.menuIdInput.value || null,
        categoryid: this.menuCategoryInput.value,
        name: this.menuNameInput.value.trim(),
        price: Number(this.menuPriceInput.value) || 0,
        description: this.menuDescInput.value.trim(),
        presetmodel: this.menuPresetInput.value,
        liquidcolor: this.menuLiquidColorInput.value,
        accentcolor: this.menuAccentColorInput.value,
        customglburl: this.menuGlbUrlInput.value.trim() || null,
        isavailable: Boolean(this.menuAvailableInput.checked),
        sortorder: Number(this.menuSortInput.value) || 1
      };

      setBtnBusy(this.btnSaveMenuForm, true, 'Menyimpan...');
      try {
        await saveMenuAdmin(payload);
        this.menuFormModal.classList.add('is-hidden');
        this.showToast('Menu berhasil disimpan.', 'success');
        await this.refreshAdminAndScene();
      } catch (err) {
        this.showToast(err.message || 'Gagal menyimpan menu.', 'error');
      } finally {
        setBtnBusy(this.btnSaveMenuForm, false);
      }
    });

    // Category Form
    this.btnAddCategory.addEventListener('click', () => this.openCategoryModal(null));
    this.btnCloseCatModal.addEventListener('click', () => this.catFormModal.classList.add('is-hidden'));
    this.btnCancelCatForm.addEventListener('click', () => this.catFormModal.classList.add('is-hidden'));
    this.catColorInput.addEventListener('input', () => {
      this.catColorHex.textContent = this.catColorInput.value.toUpperCase();
    });

    this.catForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        id: this.catIdInput.value || null,
        name: this.catNameInput.value.trim(),
        subtitle: this.catSubtitleInput.value.trim(),
        presetmodel: this.catPresetInput.value,
        accentcolor: this.catColorInput.value,
        sortorder: Number(this.catSortInput.value) || 1,
        isactive: Boolean(this.catActiveInput.checked)
      };

      setBtnBusy(this.btnSaveCatForm, true, 'Menyimpan...');
      try {
        await saveCategoryAdmin(payload);
        this.catFormModal.classList.add('is-hidden');
        this.showToast('Kategori berhasil disimpan.', 'success');
        await this.refreshAdminAndScene();
      } catch (err) {
        this.showToast(err.message || 'Gagal menyimpan kategori.', 'error');
      } finally {
        setBtnBusy(this.btnSaveCatForm, false);
      }
    });

    // Settings Form
    this.settingsForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const newPin = (this.setNewPin.value || '').trim();
      if (newPin && newPin.length < 6) {
        this.showToast('PIN Admin baru minimal 6 digit.', 'error');
        return;
      }
      setBtnBusy(this.btnSaveSettings, true, 'Menyimpan...');
      try {
        await saveSettingsAdmin({
          placename: this.setPlaceName.value.trim(),
          welcometext: this.setWelcomeText.value.trim(),
          newpin: newPin || null
        });
        this.setNewPin.value = '';
        this.showToast('Pengaturan berhasil diperbarui.', 'success');
        await this.refreshAdminAndScene();
      } catch (err) {
        this.showToast(err.message || 'Gagal memperbarui pengaturan.', 'error');
      } finally {
        setBtnBusy(this.btnSaveSettings, false);
      }
    });

    this.btnResetSupabaseConfig.addEventListener('click', () => {
      this.showConfirm(
        'Ubah Koneksi Supabase?',
        'URL dan Anon Key yang tersimpan di browser ini akan dihapus agar Anda bisa memasukkan koneksi baru.',
        () => {
          clearLocalSupabaseConfig();
          this.adminOverlay.classList.add('is-hidden');
          this.onRequestSupabaseReset();
        }
      );
    });
  }

  async openEntry() {
    const valid = await checkAdminSession();
    if (valid) {
      await this.openDashboard();
    } else {
      this.pinInput.value = '';
      this.pinModal.classList.remove('is-hidden');
      setTimeout(() => this.pinInput.focus(), 60);
    }
  }

  closePinModal() {
    this.pinModal.classList.add('is-hidden');
  }

  async openDashboard() {
    this.adminOverlay.classList.remove('is-hidden');
    await this.loadDashboardAll();
  }

  async refreshAdminAndScene() {
    await this.loadDashboardAll();
    await this.onDataMutated();
  }

  async loadDashboardAll() {
    try {
      const dash = await fetchAdminDashboardData();
      this.categories = Array.isArray(dash.categories) ? dash.categories : [];
      this.settings = dash.settings || {};
      this.nextCatCode = dash.nextcatcode || 'CAT-AUTO';
      this.nextMnuCode = dash.nextmnucode || 'MNU-AUTO';

      this.adminPlaceLabel.textContent = this.settings.placename || '3D Room Menu';
      this.setPlaceName.value = this.settings.placename || '';
      this.setWelcomeText.value = this.settings.welcometext || '';
      this.metricTotalCat.textContent = String(this.categories.length);

      this._renderCategoryFilterOptions();
      this._renderCategoryTable();
      await this.loadAdminMenus();
    } catch (err) {
      this.showToast(err.message || 'Sesi Admin berakhir, silakan masuk kembali.', 'error');
      this.adminOverlay.classList.add('is-hidden');
    }
  }

  async loadAdminMenus() {
    try {
      const res = await fetchMenusPaginated({
        categoryId: this.adminMenuCatFilter.value || null,
        search: this.adminMenuSearch.value || '',
        onlyAvailable: false,
        limit: this.menuLimit,
        offset: this.menuOffset
      });
      this.menus = res.items;
      this.menuTotal = res.total;
      this.metricTotalMenu.textContent = String(this.menuTotal);
      this._renderMenuTable();
    } catch (err) {
      this.showToast(err.message || 'Gagal memuat daftar menu.', 'error');
    }
  }

  _renderCategoryFilterOptions() {
    const prevFilter = this.adminMenuCatFilter.value;
    this.adminMenuCatFilter.innerHTML = '';
    const allOpt = document.createElement('option');
    allOpt.value = '';
    allOpt.textContent = 'Semua Kategori';
    this.adminMenuCatFilter.appendChild(allOpt);

    this.menuCategoryInput.innerHTML = '';

    this.categories.forEach((cat) => {
      const fOpt = document.createElement('option');
      fOpt.value = cat.id;
      fOpt.textContent = cat.name;
      this.adminMenuCatFilter.appendChild(fOpt);

      const mOpt = document.createElement('option');
      mOpt.value = cat.id;
      mOpt.textContent = cat.name;
      this.menuCategoryInput.appendChild(mOpt);
    });

    if (prevFilter) {
      this.adminMenuCatFilter.value = prevFilter;
    }
  }

  _renderMenuTable() {
    this.adminMenuTableBody.innerHTML = '';

    if (this.menus.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 4;
      td.textContent = 'Belum ada data menu yang cocok.';
      tr.appendChild(td);
      this.adminMenuTableBody.appendChild(tr);
    } else {
      this.menus.forEach((menu) => {
        const tr = document.createElement('tr');

        // Kolom 1: Menu & Kode
        const td1 = document.createElement('td');
        const t1 = document.createElement('div');
        t1.className = 'cell-title';
        t1.textContent = menu.name;
        const s1 = document.createElement('div');
        s1.className = 'cell-sub';
        s1.textContent = menu.code;
        td1.append(t1, s1);

        // Kolom 2: Kategori & Bentuk 3D
        const td2 = document.createElement('td');
        const t2 = document.createElement('div');
        t2.textContent = menu.categoryname || '-';
        const s2 = document.createElement('div');
        s2.className = 'cell-sub';
        const presetMeta = MENU_PRESETS.find((p) => p.value === menu.presetmodel);
        s2.textContent = presetMeta ? presetMeta.label : menu.presetmodel;
        td2.append(t2, s2);

        // Kolom 3: Harga & Status
        const td3 = document.createElement('td');
        const t3 = document.createElement('div');
        t3.className = 'cell-title';
        t3.textContent = formatRupiah(menu.price);
        const s3 = document.createElement('span');
        s3.className = 'status-badge ' + (menu.isavailable ? 'is-available' : 'is-unavailable');
        s3.textContent = menu.isavailable ? 'Tersedia' : 'Habis';
        td3.append(t3, s3);

        // Kolom 4: Aksi
        const td4 = document.createElement('td');
        const actions = document.createElement('div');
        actions.className = 'row-actions';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn-secondary-sm';
        editBtn.textContent = 'Edit';
        editBtn.dataset.id = menu.id;
        editBtn.addEventListener('click', () => this.openMenuModal(menu));

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-danger-sm';
        delBtn.textContent = 'Hapus';
        delBtn.dataset.id = menu.id;
        delBtn.addEventListener('click', () => {
          this.showConfirm(
            'Hapus Menu?',
            'Menu "' + menu.name + '" akan dihapus permanen dari database.',
            async () => {
              try {
                await deleteMenuAdmin(menu.id);
                this.showToast('Menu berhasil dihapus.', 'success');
                await this.refreshAdminAndScene();
              } catch (err) {
                this.showToast(err.message || 'Gagal menghapus menu.', 'error');
              }
            }
          );
        });

        actions.append(editBtn, delBtn);
        td4.appendChild(actions);

        tr.append(td1, td2, td3, td4);
        this.adminMenuTableBody.appendChild(tr);
      });
    }

    const start = this.menuTotal === 0 ? 0 : this.menuOffset + 1;
    const end = Math.min(this.menuOffset + this.menuLimit, this.menuTotal);
    this.adminMenuPageInfo.textContent = 'Menampilkan ' + start + ' - ' + end + ' dari ' + this.menuTotal;
    this.btnAdminMenuPrev.disabled = this.menuOffset <= 0;
    this.btnAdminMenuNext.disabled = this.menuOffset + this.menuLimit >= this.menuTotal;
  }

  _renderCategoryTable() {
    this.adminCatTableBody.innerHTML = '';

    if (this.categories.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 4;
      td.textContent = 'Belum ada kategori. Tambahkan kategori pertama Anda.';
      tr.appendChild(td);
      this.adminCatTableBody.appendChild(tr);
      return;
    }

    this.categories.forEach((cat) => {
      const tr = document.createElement('tr');

      const td1 = document.createElement('td');
      const t1 = document.createElement('div');
      t1.className = 'cell-title';
      t1.textContent = cat.name;
      const s1 = document.createElement('div');
      s1.className = 'cell-sub';
      s1.textContent = cat.code + ' • ' + (cat.menucount || 0) + ' menu';
      td1.append(t1, s1);

      const td2 = document.createElement('td');
      const presetMeta = CATEGORY_PRESETS.find((p) => p.value === cat.presetmodel);
      td2.textContent = presetMeta ? presetMeta.label : cat.presetmodel;

      const td3 = document.createElement('td');
      const badge = document.createElement('span');
      badge.className = 'status-badge ' + (cat.isactive ? 'is-available' : 'is-unavailable');
      badge.textContent = cat.isactive ? 'Aktif' : 'Tersembunyi';
      td3.appendChild(badge);

      const td4 = document.createElement('td');
      const actions = document.createElement('div');
      actions.className = 'row-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-secondary-sm';
      editBtn.textContent = 'Edit';
      editBtn.dataset.id = cat.id;
      editBtn.addEventListener('click', () => this.openCategoryModal(cat));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-danger-sm';
      delBtn.textContent = 'Hapus';
      delBtn.dataset.id = cat.id;
      delBtn.addEventListener('click', () => {
        this.showConfirm(
          'Hapus Kategori?',
          'Menghapus kategori "' + cat.name + '" juga akan menghapus seluruh menu di dalamnya.',
          async () => {
            try {
              await deleteCategoryAdmin(cat.id);
              this.showToast('Kategori berhasil dihapus.', 'success');
              await this.refreshAdminAndScene();
            } catch (err) {
              this.showToast(err.message || 'Gagal menghapus kategori.', 'error');
            }
          }
        );
      });

      actions.append(editBtn, delBtn);
      td4.appendChild(actions);

      tr.append(td1, td2, td3, td4);
      this.adminCatTableBody.appendChild(tr);
    });
  }

  openMenuModal(menu) {
    if (this.categories.length === 0) {
      this.showToast('Buat minimal 1 kategori terlebih dahulu sebelum menambah menu.', 'error');
      return;
    }

    if (menu) {
      this.menuModalTitle.textContent = 'Edit Menu';
      this.menuIdInput.value = menu.id;
      this.menuCodeInput.value = menu.code;
      this.menuCategoryInput.value = menu.categoryid;
      this.menuNameInput.value = menu.name;
      this.menuPriceInput.value = menu.price;
      this.menuPresetInput.value = menu.presetmodel || 'juice_glass';
      this.menuSortInput.value = menu.sortorder || 1;
      this.menuLiquidColorInput.value = menu.liquidcolor || '#F59E0B';
      this.menuAccentColorInput.value = menu.accentcolor || '#10B981';
      this.menuGlbUrlInput.value = menu.customglburl || '';
      this.menuDescInput.value = menu.description || '';
      this.menuAvailableInput.checked = menu.isavailable !== false;
    } else {
      this.menuModalTitle.textContent = 'Tambah Menu Baru';
      this.menuIdInput.value = '';
      this.menuCodeInput.value = this.nextMnuCode;
      this.menuCategoryInput.value = this.categories[0].id;
      this.menuNameInput.value = '';
      this.menuPriceInput.value = 20000;
      this.menuPresetInput.value = 'juice_glass';
      this.menuSortInput.value = 1;
      this.menuLiquidColorInput.value = '#F59E0B';
      this.menuAccentColorInput.value = '#10B981';
      this.menuGlbUrlInput.value = '';
      this.menuDescInput.value = '';
      this.menuAvailableInput.checked = true;
    }

    this.menuGlbFileInput.value = '';
    this.menuLiquidHex.textContent = this.menuLiquidColorInput.value.toUpperCase();
    this.menuAccentHex.textContent = this.menuAccentColorInput.value.toUpperCase();
    this.menuFormModal.classList.remove('is-hidden');
  }

  openCategoryModal(cat) {
    if (cat) {
      this.catModalTitle.textContent = 'Edit Kategori';
      this.catIdInput.value = cat.id;
      this.catCodeInput.value = cat.code;
      this.catSortInput.value = cat.sortorder || 1;
      this.catNameInput.value = cat.name;
      this.catSubtitleInput.value = cat.subtitle || '';
      this.catPresetInput.value = cat.presetmodel || 'drink_tray';
      this.catColorInput.value = cat.accentcolor || '#D97706';
      this.catActiveInput.checked = cat.isactive !== false;
    } else {
      this.catModalTitle.textContent = 'Tambah Kategori Baru';
      this.catIdInput.value = '';
      this.catCodeInput.value = this.nextCatCode;
      this.catSortInput.value = this.categories.length + 1;
      this.catNameInput.value = '';
      this.catSubtitleInput.value = '';
      this.catPresetInput.value = 'drink_tray';
      this.catColorInput.value = '#D97706';
      this.catActiveInput.checked = true;
    }
    this.catColorHex.textContent = this.catColorInput.value.toUpperCase();
    this.catFormModal.classList.remove('is-hidden');
  }
}
