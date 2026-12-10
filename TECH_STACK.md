# SI-ISMED — Tech Stack

> **Sistem Informasi Manajemen Penyediaan ATK**
> Badan Pusat Statistik

---

## Arsitektur Aplikasi

SI-ISMED adalah aplikasi fullstack dengan SPA React di sisi frontend dan REST API Express di sisi backend.

```
Browser → React SPA (Vite) → /api/* → Express API → MySQL
```

---

## Frontend

| Teknologi | Versi | Fungsi |
|---|---|---|
| **React** | 19 | UI library utama |
| **TypeScript** | 5 | Type-safe JavaScript |
| **Vite** | 7 | Build tool & dev server |
| **Tailwind CSS** | 4 (CSS-first) | Utility-first CSS |
| **React Router DOM** | 7 | Client-side routing |
| **shadcn/ui** | — | Komponen UI (radix-ui + cva) |
| **Lucide React** | — | Icon library |

---

## Backend

| Teknologi | Fungsi |
|---|---|
| **Node.js + Express 5** | REST API server (CommonJS) |
| **mysql2** | Koneksi MySQL dengan connection pooling |
| **jsonwebtoken** | Autentikasi JWT (token berlaku 12 jam) |
| **dotenv** | Konfigurasi via environment variables |

---

## Database

**MySQL 8.0** — schema dibuat otomatis saat server pertama jalan (`CREATE TABLE IF NOT EXISTS`). Migrasi kolom baru dilakukan via `ALTER TABLE` otomatis.

### Tabel (14 total)

| Tabel | Fungsi |
|---|---|
| `users` | Data pengguna & role |
| `atk_items` | Master barang ATK |
| `requests` | Permintaan ATK harian |
| `purchases` | Pembelian barang |
| `purchase_items` | Detail item pembelian |
| `atk_requests` | Permohonan pengadaan ATK |
| `atk_request_items` | Detail item permohonan |
| `settings` | Pengaturan organisasi |
| `initial_balances` | Saldo awal persediaan |
| `stock_opnames` | Stok opname bulanan |
| `transfer_masuk` | Transfer barang masuk |
| `transfer_masuk_items` | Detail item transfer masuk |
| `transfer_keluar` | Transfer barang keluar |
| `transfer_keluar_items` | Detail item transfer keluar |

---

## Library Pendukung

| Library | Fungsi |
|---|---|
| **xlsx** (SheetJS) | Import/export Excel |
| **jspdf + html2canvas** | Generate PDF |
| **jszip** | Export ZIP laporan |
| **pdfjs-dist** | Parse PDF SAKTI |
| **qrcode** | Generate QR code verifikasi |
| **react-signature-canvas** | Tanda tangan digital |

---

## Deployment

### Docker (jaringan lokal)
3 container: `si-ismed-db` (MySQL), `si-ismed-server` (Express), `si-ismed-frontend` (nginx). Akses via port `3102`. Lihat `README_DOCKER.md`.

### cPanel (shared hosting)
- Frontend: `npm run build` → upload `dist/` ke `public_html`
- Backend: Setup Node.js App di cPanel, startup file `server/index.js`
- Proxy `/api` diatur via `public/.htaccess`

---

## Role Pengguna

| Role | Akses |
|---|---|
| `admin` | Akses penuh, kelola user, backup database |
| `operator` | Verifikasi permintaan, kelola persediaan |
| `kasubbag` | Persetujuan akhir, monitoring stok |
| `user` | Ajukan permintaan & permohonan pengadaan |

Role disimpan sebagai JSON array di kolom `users.role` (contoh: `'["admin","operator"]'`).
