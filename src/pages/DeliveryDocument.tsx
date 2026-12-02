import { useEffect, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import SignatureCanvas from "react-signature-canvas";
import { db, type Request, type User, type Settings } from "../lib/db";
import { useAuth } from "../context/AuthContext";
import { useDialog } from "../hooks/useDialog";
import Dialog from "../components/Dialog";
import { compressSignatureToDataUrl } from "../lib/signatureUtils";
import {
  ArrowLeft,
  Printer,
  PenTool,
  CheckCircle,
  X,
  RefreshCw,
} from "lucide-react";

type SigTarget = "penerima" | "penyerah";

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

  // Modal state — target menentukan siapa yang TTD
  const [sigTarget, setSigTarget] = useState<SigTarget | null>(null);
  const sigRef = useRef<SignatureCanvas>(null);

  // Preview TTD baru (ditampilkan di dokumen sebelum disimpan)
  const [previewPenerima, setPreviewPenerima] = useState<string | null>(null);
  const [previewPenyerah, setPreviewPenyerah] = useState<string | null>(null);

  const canDeliver = user?.role?.some(r => ["operator", "admin"].includes(r)) ?? false;
  const isRequester = request?.requester_id === user?.id;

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
    setLoading(false);
  };

  useEffect(() => { loadData(); }, [id]);

  const openSigModal = (target: SigTarget) => {
    // Buka kanvas kosong. Preview tanda tangan baru yang sudah disimpan
    // tetap ditampilkan jika pengguna membatalkan proses tanda tangan ulang.
    setSigTarget(target);
  };

  // Bersihkan kanvas setiap kali modal dibuka (sigTarget berubah dari null ke nilai)
  useEffect(() => {
    if (sigTarget) {
      const timer = setTimeout(() => {
        sigRef.current?.clear();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [sigTarget]);

  const handleSaveSignature = async () => {
    if (!request || !user || !sigTarget) return;

    setActionLoading(true);
    try {
      let sig: string | null = null;
      if (sigRef.current && !sigRef.current.isEmpty()) {
        sig = sigRef.current.toDataURL();
        if (sig && sig.length > 50000) {
          sig = await compressSignatureToDataUrl(sig);
        }
      }

      // Tanda tangan baru wajib dibubuhkan; jangan gunakan TTD lama dari database.
      if (!sig) {
        await alert("Silakan bubuhkan tanda tangan terlebih dahulu.");
        return;
      }

      if (sigTarget === "penyerah") {
        // Jika belum diserahkan: sekaligus ubah status → diserahkan
        if (request.status === "approved") {
          const ok = await confirm(
            "Konfirmasi penyerahan barang? Stok akan terhitung keluar.",
            { confirmLabel: "Ya, Serahkan" }
          );
          if (!ok) { setActionLoading(false); return; }
          await db.requests.update(request.id!, {
            status: "diserahkan",
            delivered_by: user.id,
            delivered_at: new Date().toISOString(),
            ...(sig ? { verifier_signature: sig } : {}),
            updated_at: new Date().toISOString(),
          });
        } else {
          // Sudah diserahkan — hanya update TTD penyerah
          if (sig) {
            await db.requests.update(request.id!, {
              verifier_signature: sig,
              updated_at: new Date().toISOString(),
            });
          }
        }
        if (sig) setPreviewPenyerah(sig);
      } else {
        // penerima — update requester_signature
        if (sig) {
          await db.requests.update(request.id!, {
            requester_signature: sig,
            updated_at: new Date().toISOString(),
          });
          // Simpan juga ke profil user
          if (requester?.id) {
            db.users.update(requester.id, { signature: sig }).catch(() => {});
          }
          setPreviewPenerima(sig);
        }
      }

      setSigTarget(null);
      await loadData();
      await alert(
        sigTarget === "penyerah" && request.status === "approved"
          ? "Barang berhasil diserahkan!"
          : "Tanda tangan berhasil disimpan."
      );
    } catch (err) {
      await alert("Gagal: " + (err as Error).message);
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
  const orgName = settings?.org_name || "BADAN PUSAT STATISTIK KEPULAUAN SERIBU";
  const logoUrl = settings?.logo_url || "/bpslogo.svg";
  const address = settings?.address || "";
  const city = settings?.city || "Kepulauan Seribu";
  const year = settings?.budget_year || new Date().getFullYear();
  const deliveryDate = request.delivered_at || new Date().toISOString();

  const modalTitle = sigTarget === "penyerah"
    ? isDiserahkan ? "Tanda Tangan Ulang — Penyerah" : "Tanda Tangan Penyerahan"
    : "Tanda Tangan Ulang — Penerima";

  const modalSubtitle = sigTarget === "penyerah"
    ? isDiserahkan ? "Perbarui tanda tangan Operator penyerah" : "Bubuhkan TTD sebagai bukti penyerahan barang"
    : "Bubuhkan tanda tangan penerima barang";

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
          {!isDiserahkan && canDeliver && (
            <button
              onClick={() => openSigModal("penyerah")}
              className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 transition-all"
            >
              <PenTool size={18} />
              Tanda Tangan & Serahkan
            </button>
          )}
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
                {(isRequester || canDeliver) && (
                  <button
                    type="button"
                    onClick={() => openSigModal("penerima")}
                    className="print:hidden absolute inset-0 flex items-center justify-center bg-blue-600/80 text-white rounded-lg opacity-0 group-hover:opacity-100 transition-opacity text-xs font-bold gap-1.5"
                  >
                    <PenTool size={14} />
                    Tanda Tangan
                  </button>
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
                {canDeliver && (
                  <button
                    type="button"
                    onClick={() => openSigModal("penyerah")}
                    className="print:hidden absolute inset-0 flex items-center justify-center bg-emerald-600/80 text-white rounded-lg opacity-0 group-hover:opacity-100 transition-opacity text-xs font-bold gap-1.5"
                  >
                    <PenTool size={14} />
                    Tanda Tangan
                  </button>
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
              <strong>Belum Diserahkan.</strong> Stok baru terhitung keluar setelah Operator menandatangani dan mengonfirmasi penyerahan.
            </p>
            {canDeliver && (
              <button
                onClick={() => openSigModal("penyerah")}
                className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 text-white rounded-xl font-bold text-sm hover:bg-emerald-700 shrink-0 transition-all"
              >
                <PenTool size={16} />
                Tanda Tangan & Serahkan
              </button>
            )}
          </div>
        </div>
      )}

      {/* INFO TTD ulang saat sudah diserahkan */}
      {isDiserahkan && (isRequester || canDeliver) && (
        <div className="print:hidden max-w-[794px] mx-auto mb-8 px-4">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-center gap-3 text-sm text-slate-600">
            <RefreshCw size={16} className="text-slate-400 shrink-0" />
            <span>
              Arahkan kursor ke area tanda tangan pada dokumen untuk memperbarui tanda tangan
              <strong> Penerima</strong> maupun <strong>Penyerah</strong>.
            </span>
          </div>
        </div>
      )}

      {/* MODAL TANDA TANGAN */}
      {sigTarget && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 print:hidden">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className={`p-5 border-b flex items-center justify-between ${
              sigTarget === "penyerah" ? "bg-emerald-50 border-emerald-200" : "bg-blue-50 border-blue-200"
            }`}>
              <div>
                <h3 className="font-bold text-slate-800">{modalTitle}</h3>
                <p className="text-xs text-slate-500">{modalSubtitle}</p>
              </div>
              <button
                onClick={() => setSigTarget(null)}
                className="p-2 hover:bg-white rounded-full text-slate-400 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <div className={`border-2 border-dashed rounded-2xl p-2 bg-slate-50 ${
                sigTarget === "penyerah" ? "border-emerald-300" : "border-blue-300"
              }`}>
                <SignatureCanvas
                  ref={sigRef}
                  penColor="#0f172a"
                  canvasProps={{
                    className: "w-full h-40 bg-white rounded-xl cursor-crosshair shadow-inner",
                  }}
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => sigRef.current?.clear()}
                  className="text-xs text-red-500 font-bold hover:underline"
                >
                  Hapus Coretan
                </button>
              </div>
              <p className="text-xs text-slate-400">
                Bubuhkan tanda tangan baru pada area di atas. Tanda tangan lama tidak digunakan otomatis.
              </p>
            </div>

            <div className="p-5 border-t border-slate-100 flex gap-3">
              <button
                onClick={() => setSigTarget(null)}
                className="flex-1 py-3 bg-slate-100 text-slate-700 rounded-xl font-bold text-sm hover:bg-slate-200 transition-all"
              >
                Batal
              </button>
              <button
                onClick={handleSaveSignature}
                disabled={actionLoading}
                className={`flex-1 py-3 text-white rounded-xl font-bold text-sm disabled:opacity-50 flex items-center justify-center gap-2 transition-all ${
                  sigTarget === "penyerah"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-blue-600 hover:bg-blue-700"
                }`}
              >
                {actionLoading ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
                ) : (
                  <CheckCircle size={16} />
                )}
                {sigTarget === "penyerah" && !isDiserahkan
                  ? "Konfirmasi Penyerahan"
                  : "Simpan Tanda Tangan"}
              </button>
            </div>
          </div>
        </div>
      )}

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
