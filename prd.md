# Product Requirements Document (PRD): 3D Room Menu

---

# ZONA ATAS: SPESIFIKASI KEBUTUHAN PRODUK (BLUEPRINT AWAL)

## 1. Nama Projek & Problem Statement
- **Nama Projek:** **3D Room Menu** (Nama tempat usaha/kafe dapat diubah secara dinamis oleh Admin melalui Pengaturan).
- **Latar Belakang Masalah:** Daftar menu digital konvensional (PDF atau galeri foto 2D datar) terasa kaku dan kurang memikat bagi pengunjung. Pengelola kafe/restoran menginginkan pengalaman melihat menu di layar HP maupun desktop yang terasa nyata seperti berada langsung di dalam ruangan kafe, di mana pelanggan bisa melihat kategori dan produk dalam bentuk objek 3D realistis di atas meja.
- **Solusi:** Web App **3D Room Menu** berbasis **Three.js (WebGL PBR)** yang terhubung secara real-time dengan **Supabase** (PostgreSQL + Storage + RPC) dan siap di-publish melalui **GitHub Pages**.

---

## 2. Peran Pengguna (User Roles)
1. **Pelanggan (Guest / Customer)**
   - Mengakses menu langsung tanpa perlu login.
   - Memilih kategori 3D di ruangan awal, menjelajahi meja ruangan 3D berisi daftar menu, dan membuka detail 3D 360° per item.
   - Selalu memiliki tombol **Kembali** di setiap tahap serta tombol reset sudut pandang kamera.
2. **Admin (Pemilik / Pengelola Menu)**
   - Mengakses panel pengelolaan melalui tombol kecil & samar di pojok layar (tidak mencolok bagi pelanggan).
   - Masuk menggunakan **Kode PIN Rahasia (minimal 6 digit)** yang diverifikasi di sisi server Supabase (bukan di kode browser).
   - Mengelola Kategori, Menu (nama, harga, deskripsi, preset objek 3D, warna cairan/aksen, file model `.glb` opsional, status tersedia/habis), Nama Tempat Usaha, dan mengganti PIN Admin.

---

## 3. Arsitektur & Lingkungan Kerja
- **Hosting & Repositori:** **GitHub & GitHub Pages** (Static Web App berbasis ES Modules modern tanpa proses build rumit; cukup push ke GitHub dan aktifkan GitHub Pages).
- **Frontend:** HTML5, CSS3 (Clean Anti-AI Design, Mobile-First & Responsif HP/PC), JavaScript ES Modules, **Three.js** (PBR Materials, pencahayaan ruangan kafe kayu hangat, `OrbitControls`, dan `GLTFLoader`).
- **Backend & Database:** **Supabase Cloud**:
  - **PostgreSQL:** Menyimpan data kategori, menu, pengaturan aplikasi, dan sesi autentikasi admin.
  - **PostgreSQL RPC (`SECURITY DEFINER`):** Validasi PIN terenkripsi (`pgcrypto`), pembuatan kode unik otomatis (`MAX + 1` dengan advisory lock), pencarian/filter/pagination backend, dan operasi mutasi data terproteksi token sesi.
  - **Supabase Storage:** Bucket publik `menumodels` untuk menyimpan file model 3D opsional (`.glb`/`.gltf`) yang diunggah Admin.
- **Saran Arsitektur (Modular Ringkas):** Kode dipisah rapi ke beberapa file (`index.html`, `css/style.css`, `js/config.js`, `js/supabaseClient.js`, `js/models3d.js`, `js/scene3d.js`, `js/admin.js`, `js/app.js`, serta `supabase/schema.sql`) agar tetap mudah dirawat tanpa memerlukan bundler Node.js.
- **Keamanan Kredensial:** Frontend hanya menggunakan `SUPABASE_URL` dan `SUPABASE_ANON_KEY` (kunci publik klien yang dilindungi Row Level Security / RLS). `service_role` key dilarang keras dimasukkan ke kode sumber.

---

## 4. Alur Kerja Aplikasi (User Flow)

### A. Alur Pelanggan (3 Tahap Ruangan 3D)
1. **Tahap 1 — Ruangan Lobi Kategori 3D:**
   - Pelanggan membuka web dan langsung masuk ke dalam ruangan 3D bernuansa **Kafe Kayu Hangat & Elegan** (meja/rak kayu solid, dinding hangat, pencahayaan lampu gantung lembut).
   - Di atas meja utama tampil objek-objek 3D kategori (misal: nampan Makanan, gelas Minuman, piring Camilan/Dessert) sesuai data aktif dari Supabase.
   - Label nama kategori tampil kecil dan bersih di atas masing-masing objek 3D.
   - Pelanggan menggeser kamera untuk melihat suasana ruangan, lalu mengetuk (tap/klik) salah satu objek kategori.
2. **Tahap 2 — Ruangan Meja Menu 3D (Berdasarkan Kategori):**
   - Kamera berpindah halus ke meja ruangan khusus kategori terpilih.
   - Di atas meja kayu solid berjajar objek-objek 3D menu yang nyata (gelas kaca berisi jus berwarna + es batu + sedotan, cangkir kopi, piring makanan, atau model `.glb` custom).
   - Di atas setiap menu tampil **label nama berukuran kecil** (ringkas, terbaca utuh tanpa menutupi bentuk 3D).
   - Jika menu dalam satu kategori berjumlah banyak, tersedia navigasi halaman meja (backend pagination) serta fitur cari/filter ringan.
   - Tersedia tombol **Kembali** yang selalu aktif di kiri atas untuk pulang ke Tahap 1 (instan dari cache memori).
3. **Tahap 3 — Halaman Detail Menu (3D 360° + Info):**
   - Saat pelanggan mengetuk salah satu menu di atas meja, layar berpindah ke tampilan Detail Menu.
   - Objek 3D menu tampil terpusat dan dapat **diputar 360°** secara interaktif dengan sentuhan jari/mouse.
   - Panel informasi menampilkan: Nama Menu, Kode Menu, Kategori, Harga (format Rupiah), Status (Tersedia / Habis), dan Deskripsi lengkap.
   - Tersedia tombol **Kembali** di kiri atas untuk kembali ke Tahap 2 (Meja Menu Kategori).

### B. Alur Admin (Tersembunyi & Mobile-Friendly)
1. Admin mengetuk tombol ikon kunci/titik kecil samar di pojok kanan bawah/atas layar.
2. Modal Login PIN muncul; Admin memasukkan PIN (minimal 6 digit).
3. Sistem memanggil RPC `verifyadminpin` di Supabase. Jika valid, token sesi admin disimpan sementara di `sessionStorage`.
4. Dashboard Admin terbuka (tampilan responsif mobile-first dengan 3 tab: **Menu**, **Kategori**, **Pengaturan**):
   - Admin dapat mencari/memfilter menu (query langsung ke backend), menambah, mengubah, menonaktifkan sementara (Habis), atau menghapus data.
   - Setiap perubahan otomatis meng-invalidasi cache memori frontend dan memperbarui tampilan 3D seketika.

---

## 5. Desain Basis Data (Supabase PostgreSQL)
*(Aturan Penamaan: Tanpa karakter `_` pada nama tabel dan nama kolom agar konsisten dan bebas kendala case-folding SQL).*

### Tabel 1: `categories`
| Nama Kolom | Tipe Data | Keterangan | Contoh Isi |
|---|---|---|---|
| `id` | `uuid` (PK) | ID unik otomatis | `550e8400-e29b-...` |
| `code` | `text` (Unique) | Kode sekuensial otomatis | `CAT-202612-001` |
| `name` | `text` | Nama kategori | `Minuman Segar` |
| `subtitle` | `text` | Keterangan singkat | `Jus buah & es kopi` |
| `presetmodel` | `text` | Bentuk objek 3D lobi | `drink_tray` |
| `accentcolor` | `text` | Warna aksen objek (Hex) | `#F59E0B` |
| `sortorder` | `integer` | Urutan tampil | `1` |
| `isactive` | `boolean` | Status aktif | `true` |
| `createdat` | `timestamptz` | Waktu dibuat | `2026-12-14T06:00:00Z` |

### Tabel 2: `menus`
| Nama Kolom | Tipe Data | Keterangan | Contoh Isi |
|---|---|---|---|
| `id` | `uuid` (PK) | ID unik otomatis | `a12b34c5-...` |
| `code` | `text` (Unique) | Kode sekuensial otomatis | `MNU-202612-001` |
| `categoryid` | `uuid` (FK) | Relasi ke `categories.id` | `550e8400-...` |
| `name` | `text` | Nama menu | `Jus Mangga Harum` |
| `price` | `integer` | Harga dalam Rupiah | `22000` |
| `description` | `text` | Deskripsi lengkap menu | `Jus mangga matang segar dengan es batu kristal.` |
| `presetmodel` | `text` | Preset bentuk 3D bawaan | `juice_glass` |
| `liquidcolor` | `text` | Warna isi/makanan (Hex) | `#F59E0B` |
| `accentcolor` | `text` | Warna topping/sedotan (Hex) | `#10B981` |
| `customglburl` | `text` (Nullable) | URL file `.glb` opsional | `https://.../mango.glb` |
| `isavailable` | `boolean` | Status ketersediaan | `true` |
| `sortorder` | `integer` | Urutan di atas meja | `1` |
| `createdat` | `timestamptz` | Waktu dibuat | `2026-12-14T06:00:00Z` |
| `updatedat` | `timestamptz` | Waktu diubah | `2026-12-14T06:00:00Z` |

### Tabel 3: `appsettings`
| Nama Kolom | Tipe Data | Keterangan | Contoh Isi |
|---|---|---|---|
| `id` | `integer` (PK) | Selalu `1` (Singleton) | `1` |
| `placename` | `text` | Nama Kafe / Restoran | `Kopi & Rasa Bistro` |
| `welcometext` | `text` | Teks sapaan lobi 3D | `Sentuh objek di meja untuk memilih kategori menu` |
| `adminpinhash` | `text` | Hash bcrypt PIN Admin | `$2a$06$...` |
| `updatedat` | `timestamptz` | Terakhir diperbarui | `2026-12-14T06:00:00Z` |

### Tabel 4: `adminsessions`
| Nama Kolom | Tipe Data | Keterangan | Contoh Isi |
|---|---|---|---|
| `token` | `text` (PK) | Token sesi acak (UUID/Hex) | `9f8e7d6c...` |
| `expiresat` | `timestamptz` | Masa berlaku sesi (12 jam) | `2026-12-14T18:00:00Z` |
| `createdat` | `timestamptz` | Waktu login | `2026-12-14T06:00:00Z` |

---

## 6. Aturan Validasi & Logika Khusus
1. **Keamanan PIN Admin (Anti-Bypass):**
   - PIN Admin wajib minimal **6 digit angka**.
   - Validasi dilakukan 100% di sisi database Supabase via RPC `verifyadminpin` menggunakan `pgcrypto` (`crypt`), tidak pernah disimpan atau dicek sebagai teks polos di frontend.
   - Seluruh RPC tulis (`adminupsertcategory`, `admindeletecategory`, `adminupsertmenu`, `admindeletemenu`, `adminupdatesettings`) wajib memverifikasi token di `adminsessions` yang belum kedaluwarsa.
   - Kebijakan RLS mengizinkan `SELECT` publik hanya pada `categories`, `menus`, dan kolom non-rahasia `appsettings` (tidak pernah mengekspos `adminpinhash` atau `adminsessions` ke publik!).
2. **Penomoran Kode Unik Otomatis (`PREFIX-YYYYMM-XXX`):**
   - Kategori baru otomatis mendapat kode `CAT-YYYYMM-001`, `CAT-YYYYMM-002`, dst.
   - Menu baru otomatis mendapat kode `MNU-YYYYMM-001`, `MNU-YYYYMM-002`, dst.
   - Perhitungan menggunakan `MAX + 1` pada bulan berjalan di PostgreSQL dengan `pg_advisory_xact_lock` agar kebal dari penghapusan baris dan bentrokan multi-akses.
3. **Search, Filter & Pagination Murni di Backend:**
   - Pengambilan daftar menu di Ruang Meja 3D (maksimal 8 objek per meja agar visual ruangan tetap lega dan performa HP ringan) maupun di Tabel Admin menggunakan parameter `p_search`, `p_categoryid`, `p_limit`, dan `p_offset` di sisi Supabase.
4. **Client-Side In-Memory Cache & Optimistic UI:**
   - Data kategori dan menu per halaman meja disimpan di cache memori JavaScript agar tombol **Kembali** terasa instan (0 detik) tanpa loading berulang. Tersedia tombol kecil **Refresh Data** untuk sinkronisasi paksa.
5. **Safe Migration (`schema.sql` Idempoten):**
   - Seluruh `CREATE TABLE IF NOT EXISTS`, `CREATE EXTENSION IF NOT EXISTS`, dan seed data awal hanya mengisi contoh menu jika tabel masih benar-benar kosong (`WHERE NOT EXISTS (...)`).
6. **Preset Model 3D Realistis Bawaan + Opsional `.glb`:**
   - Preset Kategori: `drink_tray` (Nampan gelas minuman), `food_platter` (Piring saji utama), `dessert_stand` (Dudukan kue tingkat), `snack_basket` (Keranjang camilan), `coffee_set` (Set cangkir kopi).
   - Preset Menu: `juice_glass` (Gelas kaca tinggi berisi jus + es batu + sedotan + irisan jeruk), `iced_coffee` (Gelas es kopi susu berlapis + es batu), `hot_coffee` (Cangkir keramik + tatakan + busa latte), `boba_cup` (Gelas dome + mutiara boba + sedotan tebal), `plate_meal` (Piring keramik + hidangan utama + garnish), `bowl_dish` (Mangkuk keramik + kuah + sumpit/sendok), `cake_slice` (Potongan kue berlapis di atas piring kecil), `custom_glb` (Memuat file `.glb` dari `customglburl`).

---

## 7. Rencana Antarmuka (UI & Komponen)
- **Estetika Visual:** *Warm Bistro Clean (Anti-AI)* — Palet kayu hangat (`#FBF8F4`, `#3E2723`, `#92400E`), Slate bersih (`#1E293B`), dan aksen Emerald/Amber halus; seluruh ikon menggunakan SVG inline tajam (tanpa emoji berlebihan).
- **Layar 1 (Lobi Kategori 3D):**
  - Header melayang tipis: Nama Tempat Usaha + subjudul sapaan + tombol Refresh kecil.
  - Kanvas 3D penuh layar: Ruangan kafe kayu hangat dengan meja utama berisi objek kategori 3D + label kecil di atas setiap objek.
  - Pojok kanan bawah: Tombol Admin sangat kecil & samar (ikon kunci minimalis).
- **Layar 2 (Meja Menu 3D):**
  - Header melayang: Tombol **Kembali** (ikon panah kiri + teks "Kembali"), Nama Kategori aktif, tombol Cari/Filter kecil (toggle), dan navigasi halaman meja jika menu > 8 item.
  - Kanvas 3D penuh layar: Meja ruangan kayu hangat dengan objek-objek menu 3D tersusun rapi, pencahayaan lampu meja hangat, dan label nama kecil di atas setiap menu.
  - Tombol Admin kecil tetap tersedia secara samar di pojok.
- **Layar 3 (Detail Menu 3D):**
  - Header atas: Tombol **Kembali** yang selalu jelas.
  - Area 3D interaktif (atas/kiri): Objek menu 3D ukuran besar dapat diputar 360° dengan sentuhan jari.
  - Kartu Informasi (bawah/kanan): Kode Menu, Nama Menu, Badge Status (Tersedia / Habis), Harga (Rp), dan Deskripsi lengkap.
- **Panel Admin (Modal/Drawer Responsif):**
  - Layar Login PIN (6+ digit keypad/input aman).
  - Navbar tab ringkas: **Kelola Menu**, **Kategori**, **Pengaturan**, plus tombol Keluar & Tutup.
  - Tabel/kartu responsif tanpa teks terpotong, form modal dengan proteksi anti-tombol macet, serta Toast Notification kustom (tanpa `alert`/`confirm`).

---

## 8. Kriteria Pengujian (Checklist Verifikasi)
- [ ] Pelanggan membuka aplikasi langsung disambut ruangan kafe 3D dengan kategori berbentuk objek 3D nyata.
- [ ] Memilih kategori memindahkan tampilan ke ruangan meja 3D penuh menu dengan label nama kecil di atas tiap objek.
- [ ] Mengetuk salah satu menu membuka halaman detail dengan objek 3D yang bisa diputar 360°, harga, dan deskripsi lengkap.
- [ ] Tombol **Kembali** selalu muncul di Tahap 2 dan Tahap 3, dan berpindah balik secara instan.
- [ ] Tombol Admin berukuran kecil/samar di pojok tidak mengganggu pelanggan; klik membuka input PIN.
- [ ] PIN salah ditolak oleh server Supabase; PIN benar membuka Panel Admin.
- [ ] Admin dapat menambah/mengedit/menghapus menu & kategori, mengubah warna/preset 3D atau upload `.glb`, dan perubahan langsung terlihat di scene 3D.
- [ ] Tampilan rapi dan nyaman digeser dengan satu jari di HP maupun di layar laptop.

---

# ZONA BAWAH: MASTER CONTEXT & LOGIKA SISTEM TERKINI (LIVING CONTEXT)

## Status Arsitektur & Lingkungan Aktif
- **Fase:** Implementasi v1.0 Selesai (Siap dihubungkan ke Supabase & di-push ke GitHub Pages).
- **Stack Terpilih:** Static Web ES Modules (`index.html`, `css/style.css`, `js/*.js`) + Three.js v0.170.0 (WebGL PBR) + Supabase Cloud (`supabase/schema.sql`).
- **Target Perangkat:** Responsif Keduanya (Mobile-First HP & Desktop).
- **Gaya Desain:** Kafe Kayu Hangat & Elegan (Warm Bistro Clean Anti-AI).

## Skema Kolom Database Terkini yang Sedang Berjalan
- `categories`: `id`, `code`, `name`, `subtitle`, `presetmodel`, `accentcolor`, `sortorder`, `isactive`, `createdat`
- `menus`: `id`, `code`, `categoryid`, `name`, `price`, `description`, `presetmodel`, `liquidcolor`, `accentcolor`, `customglburl`, `isavailable`, `sortorder`, `createdat`, `updatedat`
- `appsettings`: `id`, `placename`, `welcometext`, `adminpinhash`, `updatedat`
- `adminsessions`: `token`, `expiresat`, `createdat`

## Logika Bisnis & Formula Hitung yang Berlaku Saat Ini
- Penomoran Kode Unik Otomatis: `CAT-YYYYMM-XXX` dan `MNU-YYYYMM-XXX` via `generatenextcode` (`MAX + 1` dengan `pg_advisory_xact_lock`).
- Autentikasi Admin: Verifikasi PIN minimal 6 digit via RPC `verifyadminpin` (`extensions.crypt`) yang menerbitkan token sesi 12 jam di `adminsessions` (PIN awal default: `123456`).
- Pagination Meja 3D & Admin: Murni di backend melalui RPC `getmenuspaginated` (`LIMIT` 8 per meja & `OFFSET`).
- Caching Frontend: In-memory cache pada `state.cache` (`categories`, `menusByKey`, `settingsLoaded`) dengan invalidasi otomatis saat mutasi Admin atau tombol Refresh.

## Log Pembaruan Resmi
- **v1.0 (Initial Build):** Pembuatan `supabase/schema.sql`, modul Three.js `js/models3d.js` & `js/scene3d.js`, integrasi Supabase `js/supabaseClient.js`, antarmuka 3-tahap & panel Admin tersembunyi di `index.html`, `css/style.css`, `js/admin.js`, dan `js/app.js`.
