import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { db, type Request, type User, type Settings } from "../lib/db";
import { useAuth } from "../context/AuthContext";
import { useDialog } from "../hooks/useDialog";
import Dialog from "../components/Dialog";
import {
  ArrowLeft,
  Printer,
  RefreshCw,
} from "lucide-react";

export default function DeliveryDocument() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { dialogState, closeDialog, alert, confirm } = useDialog();

  const [request, setRequest] = useState<Request | null>(null);
  const [requester, setRequester] = useState<User | null>(null);
  const [operator, setOperator] = useState<User | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  // Preview TTD baru (ditampilkan di dokumen sebelum disimpan)
  const [previewPenerima, setPreviewPenerima] = useState<string | null>(null);
  const [previewPenyerah, setPreviewPenyerah] = useState<string | null>(null);

  const canDeliver = user?.role?.some(r => ["operator", "admin"].includes(r)) ?? false;

  const loadData = async () => {
    if (!id) return;
    const [req, sett] = await Promise.all([
      db.requests.get(Number(id)),
      db.settings.get(1),
    ]);
    if (!req) {
      await alert("Dokumen tidak ditemukan");
      navigate(-1);
      return;
    }
    setRequest(req);
    setSettings(sett || null);
    const [req_user, op_user] = await Promise.all([
      db.users.get(req.requester_id),
      req.verifier_id ? db.users.get(req.verifier_id) : Promise.resolve(undefined),
    ]);
    setRequester(req_user || null);
    setOperator(op_user || null);

    // Tampilkan tanda tangan yang sudah pernah tersimpan.
    // Prioritas: tanda tangan pada transaksi ini, lalu tanda tangan profil pengguna.
    setPreviewPenerima(req.requester_signature || req_user?.signature || null);
    setPreviewPenyerah(req.verifier_signature || op_user?.signature || null);

    setLoading(false);
  };

  useEffect(() => { loadData(); }, [id]);

  // Penyerahan hanya mengubah status transaksi. Tanda tangan tetap memakai
  // data yang sudah tersimpan pada transaksi/profil dan tidak dapat diedit di halaman ini.
  const handleConfirmDelivery = async () => {
    if (!request || !user || !canDeliver) return;

    const ok = await confirm(
      "Konfirmasi penyerahan barang? Stok akan terhitung keluar.",
      { confirmLabel: "Ya, Serahkan" }
    );
    if (!ok) return;

    setActionLoading(true);
    try {
      await db.requests.update(request.id!, {
        status: "diserahkan",
        delivered_by: user.id,
        delivered_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      await loadData();
      await alert("Barang berhasil dikonfirmasi telah diserahkan.");
    } catch (err) {
      await alert("Gagal mengonfirmasi penyerahan: " + (err as Error).message);
    } finally {
      setActionLoading(false);
    }
  };

  const formatDate = (d?: string | null) => {
    if (!d) return "-";
    try {
      return new Date(d).toLocaleDateString("id-ID", {
        day: "numeric", month: "long", year: "numeric",
      });
    } catch { return d; }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-10 w-10 border-4 border-emerald-500 border-t-transparent" />
      </div>
    );
  }

  if (!request) return null;

  const isDiserahkan = request.status === "diserahkan";
  const logoUrl = settings?.logo_url || "/si-ismed-logo.svg";
  const city = settings?.city || "Kepulauan Seribu";
  const deliveryDate = request.delivered_at || new Date().toISOString();

  return (
    <div className="min-h-screen bg-slate-100">
      <Dialog state={dialogState} onClose={closeDialog} />

      {/* Toolbar */}
      <div className="print:hidden bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between sticky top-0 z-10 shadow-sm">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-slate-600 hover:text-slate-800 font-semibold"
        >
          <ArrowLeft size={20} />
          Kembali
        </button>
        <div className="flex items-center gap-3">
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 px-5 py-2.5 bg-slate-700 text-white rounded-xl font-bold hover:bg-slate-800 transition-all"
          >
            <Printer size={18} />
            Cetak / Export PDF
          </button>
        </div>
      </div>

      {/* Kertas dokumen A4 — tata letak mengikuti formulir referensi */}
      <div className="max-w-[794px] mx-auto my-6 print:my-0">
        <div
          id="delivery-doc"
          className="bg-white shadow-xl print:shadow-none font-serif text-black"
          style={{ minHeight: "1123px", padding: "40px 48px" }}
        >
          {/* KOP SURAT */}
          <div className="flex items-center justify-center gap-3 mb-5">
            <img
              src={logoUrl}
              alt="Logo BPS"
              className="w-24 h-20 object-contain shrink-0"
            />
            <div className="text-left leading-tight">
              <p className="text-base font-black uppercase tracking-wide">
                BADAN PUSAT STATISTIK
              </p>
              <h1 className="text-base font-black uppercase tracking-wide">
                KABUPATEN KEPULAUAN SERIBU
              </h1>
            </div>
          </div>

          {/* NOMOR DOKUMEN */}
          <div className="text-right text-sm mb-3 pr-2">
            {request.document_number || "-"}
          </div>

          {/* TABEL BARANG */}
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="h-12">
                <th className="border border-black w-[9%] px-2 py-2 text-center font-bold">
                  No
                </th>
                <th className="border border-black w-[63%] px-3 py-2 text-center font-bold">
                  Nama Barang
                </th>
                <th className="border border-black w-[28%] px-3 py-2 text-center font-bold">
                  Jumlah Barang
                </th>
              </tr>
              <tr className="h-5 text-[10px]">
                <th className="border-x border-b border-black font-normal">(1)</th>
                <th className="border-x border-b border-black font-normal">(2)</th>
                <th className="border-x border-b border-black font-normal">(3)</th>
              </tr>
            </thead>
            <tbody>
              {(request.items || []).map((item, idx) => (
                <tr
                  key={idx}
                  className={(request.items || []).length === 1 ? "h-48" : "h-14"}
                >
                  <td className="border-x border-b border-black px-2 py-3 text-center align-top">
                    {idx + 1}.
                  </td>
                  <td className="border-x border-b border-black px-3 py-3 align-top">
                    {item.name}
                  </td>
                  <td className="border-x border-b border-black px-3 py-3 text-center align-top">
                    {item.quantity} {item.unit || ""}
                  </td>
                </tr>
              ))}
              {(request.items || []).length === 0 && (
                <tr className="h-48">
                  <td className="border-x border-b border-black px-2 py-3 text-center">-</td>
                  <td className="border-x border-b border-black px-3 py-3">Tidak ada rincian barang</td>
                  <td className="border-x border-b border-black px-3 py-3 text-center">-</td>
                </tr>
              )}
              <tr className="h-8 font-bold">
                <td
                  colSpan={2}
                  className="border-x border-b border-black px-3 py-1 text-center"
                >
                  Jumlah
                </td>
                <td className="border-x border-b border-black px-3 py-1 text-center">
                  {(() => {
                    const items = request.items || [];
                    const totals = new Map<string, number>();
                    items.forEach((item) => {
                      const unit = item.unit || "";
                      totals.set(unit, (totals.get(unit) || 0) + Number(item.quantity || 0));
                    });
                    return Array.from(totals.entries())
                      .map(([unit, qty]) => `${qty} ${unit}`.trim())
                      .join(", ") || "-";
                  })()}
                </td>
              </tr>
            </tbody>
          </table>

          {/* TANGGAL PENYERAHAN */}
          <p className="text-sm text-right mt-5 mb-8">
            {city}, {formatDate(isDiserahkan ? deliveryDate : new Date().toISOString())}
          </p>

          {/* TANDA TANGAN */}
          <div className="grid grid-cols-2 gap-10 mt-2">
            {/* PENERIMA */}
            <div className="text-center">
              <p className="text-sm font-bold">Yang Menerima</p>
              <div className="relative h-28 flex items-center justify-center my-1 group">
                {previewPenerima ? (
                  <img
                    src={previewPenerima}
                    alt="Tanda tangan penerima"
                    className="max-h-24 max-w-full object-contain"
                  />
                ) : (
                  <div className="w-full h-24" />
                )}
              </div>
              <p className="text-sm font-semibold underline underline-offset-2">
                {requester?.name || "-"}
              </p>
              <p className="text-xs mt-1">
                {requester?.nip ? `NIP. ${requester.nip}` : ""}
              </p>
            </div>

            {/* PENYERAH */}
            <div className="text-center">
              <p className="text-sm font-bold">BPS Kab. Adm. Kepulauan Seribu</p>
              <p className="text-sm font-bold">Pengelola Barang</p>
              <div className="relative h-28 flex items-center justify-center my-1 group">
                {previewPenyerah ? (
                  <img
                    src={previewPenyerah}
                    alt="Tanda tangan penyerah"
                    className="max-h-24 max-w-full object-contain"
                  />
                ) : (
                  <div className="w-full h-24" />
                )}
              </div>
              <p className="text-sm font-semibold underline underline-offset-2">
                {operator?.name || user?.name || "M. Irvan"}
              </p>
              <p className="text-xs mt-1">
                {operator?.nip || user?.nip ? `NIP. ${operator?.nip || user?.nip}` : ""}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* STATUS BELUM DISERAHKAN */}
      {!isDiserahkan && (
        <div className="print:hidden max-w-[794px] mx-auto mb-8 px-4">
          <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 flex items-center justify-between gap-4">
            <p className="text-sm text-amber-800">
              <strong>Belum Diserahkan.</strong> Tanda tangan ditampilkan dari data yang sudah tersimpan. Stok akan terhitung keluar setelah Operator mengonfirmasi penyerahan.
            </p>
            {canDeliver && (
              <button
                onClick={handleConfirmDelivery}
                disabled={actionLoading}
                className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 text-white rounded-xl font-bold text-sm hover:bg-emerald-700 disabled:opacity-50 shrink-0 transition-all"
              >
                {actionLoading ? "Memproses..." : "Konfirmasi Penyerahan"}
              </button>
            )}
          </div>
        </div>
      )}

      {/* INFO TANDA TANGAN */}
      <div className="print:hidden max-w-[794px] mx-auto mb-8 px-4">
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-center gap-3 text-sm text-slate-600">
          <RefreshCw size={16} className="text-slate-400 shrink-0" />
          <span>
            Tanda tangan Penerima dan Penyerah diambil dari data transaksi atau profil pengguna yang sudah tersimpan dan hanya ditampilkan pada dokumen ini.
          </span>
        </div>
      </div>

      {/* Print CSS */}
      <style>{`
        @page {
          size: A4 portrait;
          margin: 0;
        }

        @media print {
          html,
          body,
          #root {
            width: 210mm !important;
            height: 297mm !important;
            min-height: 297mm !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: hidden !important;
            background: #ffffff !important;
          }

          /* Sembunyikan seluruh halaman aplikasi, lalu tampilkan hanya dokumen */
          body * {
            visibility: hidden !important;
          }

          #delivery-doc,
          #delivery-doc * {
            visibility: visible !important;
          }

          #delivery-doc {
            position: fixed !important;
            top: 0 !important;
            left: 0 !important;
            display: block !important;
            width: 210mm !important;
            height: 297mm !important;
            min-height: 297mm !important;
            max-height: 297mm !important;
            max-width: none !important;
            box-sizing: border-box !important;
            margin: 0 !important;
            padding: 12mm 15mm !important;
            overflow: hidden !important;
            background: #ffffff !important;
            color: #000000 !important;
            border: 0 !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            page-break-before: avoid !important;
            page-break-after: avoid !important;
            page-break-inside: avoid !important;
            break-before: avoid-page !important;
            break-after: avoid-page !important;
            break-inside: avoid-page !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          #delivery-doc * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>
    </div>
  );
}
