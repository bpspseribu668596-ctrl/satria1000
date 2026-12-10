# Panduan Menjalankan SI-ISMED dengan Docker

Aplikasi berjalan sebagai 3 container: **frontend (nginx)**, **backend API (Express)**, dan **MySQL**. Akses aplikasi dari jaringan lokal/server lewat:

```
http://<IP-komputer>:3102
```

Port **3101** tetap bebas untuk aplikasi lain — compose ini hanya mempublish port 3102; port internal container (80, 5000, 3306) berada di dalam jaringan Docker dan tidak bentrok dengan aplikasi apa pun di host.

---

## 1. Prasyarat

- Docker Desktop / Docker Engine + plugin Compose (v2, perintah `docker compose`).
- Hanya itu. Node.js, MySQL, dan npm **tidak perlu** terpasang di komputer yang menjalankan container.

## 2. Konfigurasi (sekali di awal, di tiap komputer)

1. Buka `server/.env.docker` (sudah ada, siap pakai):
   - Ganti semua password: `MYSQL_ROOT_PASSWORD`, `MYSQL_PASSWORD`, `DB_PASSWORD`
   - Ganti `JWT_SECRET` dengan secret acak yang panjang
2. Jangan ubah `DB_HOST` — harus tetap `db` (nama service MySQL di jaringan container, bukan localhost).

## 3. Menjalankan

```bash
docker compose up -d --build
```

- Build pertama memakan waktu beberapa menit (install dependensi + build frontend).
- Cek status: `docker compose ps` (ketiganya harus `running`/`healthy`).
- Buka `http://localhost:3102` (di komputer itu) atau `http://<IP-server>:3102` (dari komputer lain di jaringan).
- MySQL pertama kali start ± 20–30 detik (healthcheck); `si-ismed-server` otomatis menunggu, lalu membuat tabel + seed user default.

Login default (seed saat database masih kosong): `alfhonso/admin123` (admin), `taufan/kasubbag123` (kasubbag), `irvan/operator123` (operator), user lain `user123`.

## 4. Data Persisten

Semua data aplikasi tersimpan di named volume `si_ismed_mysql_data`. `docker compose down` **TIDAK** menghapus data. Data hanya hilang jika volume dihapus (`docker volume rm si_ismed_mysql_data`) — jangan lakukan kecuali memang mau reset data.

## 5. Menjalankan di Komputer Lain

Yang perlu disalin: seluruh isi repo **kecuali** `node_modules/`, `server/node_modules/`, `dist/`, dan `.git` (atau cukup `git clone`).

```bash
# di komputer baru
# 1. pastikan server/.env.docker ada (ikut ter-copy dari repo / salin manual)
# 2. isi password sendiri di dalamnya
docker compose up -d --build
```

Tidak ada langkah migrasi manual: tabel, migrasi kolom, dan seed user dijalankan otomatis oleh `server/index.js` saat container server start.

## 6. Perintah Penting

| Perintah | Fungsi |
|---|---|
| `docker compose up -d --build` | Build & jalankan (rebuild setelah ubah kode) |
| `docker compose ps` | Status container |
| `docker compose logs -f server` | Lihat log backend (init DB, error) |
| `docker compose logs -f db` | Lihat log MySQL |
| `docker compose down` | Stop semua container (data aman) |
| `docker compose restart server` | Restart backend saja |

## 7. Backup / Restore Database

```bash
# Backup (via tombol di UI: login sebagai admin → Kelola Pengguna → Backup Database)

# Backup manual via terminal
docker compose exec db sh -c 'exec mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" si_ismed_atk' > backup_si-ismed.sql

# Restore
docker compose exec -T db sh -c 'exec mysql -uroot -p"$MYSQL_ROOT_PASSWORD" si_ismed_atk' < backup_si-ismed.sql
```

## 8. Akses Database dari Host (opsional)

Buka komentar `ports: - "3322:3306"` pada service `db` di `docker-compose.yml`, lalu `docker compose up -d`. Hubungkan HeidiSQL/DBeaver ke `localhost:3322`.

## 9. Catatan Teknis

- Frontend di-serve nginx; request `/api/*` di-proxy ke `si-ismed-server:5000`. Kode frontend tidak berubah (produksi memang memakai path relatif `/api`).
- `client_max_body_size 60m` di `docker/nginx.conf` — wajib, karena upload tanda tangan/berita acara base64 bisa besar (server limit 50mb).
- Jika port 3102 ternyata sudah terpakai di host, ubah di `docker-compose.yml`: `ports: - "3103:80"` dst. — tidak ada konflik dengan 3101.
- Gambar `mysql:8.0`, `node:20-alpine`, `nginx:1.27-alpine` di-pull dari Docker Hub.
