/**
 * Daftar fungsi/bagian tempat pegawai bertugas, digunakan di seluruh aplikasi.
 * Tambahkan bagian baru di sini agar konsisten di semua halaman.
 */
export const BAGIAN_OPTIONS = [
  "Subbagian Umum",
  "Fungsi Sosial",
  "Fungsi Distribusi",
  "Fungsi Produksi",
  "Fungsi Nerwilis",
  "Fungsi IPDS",
] as const;

// Alias lama untuk backward-compat (akan dihapus)
export const WORK_UNIT_OPTIONS = BAGIAN_OPTIONS;
