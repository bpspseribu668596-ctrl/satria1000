import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  db,
  type ATKRequest,
  type ATKRequestItem,
} from "../lib/db";
import { useAuth } from "../context/AuthContext";
import {
  ArrowLeft,
  CheckCircle,
  XCircle,
  ExternalLink,
  Printer,
  ClipboardCheck,
  Clock,
  ShieldCheck,
  Edit,
} from "lucide-react";
import { UNIT_OPTIONS } from "../lib/units";
import Dialog from "../components/Dialog";
import { useDialog } from "../hooks/useDialog";
import { Button } from "@/components/ui/button";

interface RequestWithItems extends ATKRequest {
  items: ATKRequestItem[];
  requester_name: string;
  operator_name?: string;
  reviewer_name?: string;
}

export default function ATKRequestDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { dialogState, closeDialog, alert, confirm, prompt } = useDialog();

  const [request, setRequest] = useState<RequestWithItems | null>(null);
  const [loading, setLoading] = useState(true);
  const [editingItems, setEditingItems] = useState<ATKRequestItem[]>([]);
  const [operatorNotes, setOperatorNotes] = useState("");
  const [estimatedReadyDate, setEstimatedReadyDate] = useState("");
  const [reviewNotes, setReviewNotes] = useState("");
  const [processing, setProcessing] = useState(false);

  // State editable Kasubbag
  const [editReason, setEditReason] = useState("");
  const [editReferenceLinks, setEditReferenceLinks] = useState<string[]>([""]);
  const [editEstimatedDate, setEditEstimatedDate] = useState("");

  useEffect(() => {
    loadRequest();
  }, [id]);

  const loadRequest = async () => {
    if (!id) return;

    const requestData = await db.atk_requests.get(parseInt(id));
    if (!requestData) {
      await alert("Request tidak ditemukan");
      navigate("/app/atk-requests");
      return;
    }

    const items = await db.atk_request_items
      .where("request_id")
      .equals(parseInt(id))
      .toArray();

    const [requester, operatorUser, reviewerUser] = await Promise.all([
      db.users.get(requestData.requester_id),
      requestData.operator_id ? db.users.get(requestData.operator_id) : Promise.resolve(undefined),
      requestData.reviewed_by ? db.users.get(requestData.reviewed_by) : Promise.resolve(undefined),
    ]);

    setRequest({
      ...requestData,
      items,
      requester_name: requester?.name || "Unknown",
      operator_name: operatorUser?.name,
      reviewer_name: reviewerUser?.name,
    });

    setEditingItems(items);
    setLoading(false);

    // Init state editable Kasubbag
    setEditReason(requestData.reason || "");
    setEditReferenceLinks(
      requestData.reference_link
        ? requestData.reference_link.split("\n").filter(Boolean)
        : [""]
    );
    setEditEstimatedDate(requestData.estimated_ready_date || "");
  };

  const updateEditingItem = (index: number, field: keyof ATKRequestItem, value: string) => {
    const updated = [...editingItems];
    updated[index] = { ...updated[index], [field]: value };
    setEditingItems(updated);
  };

  // Operator: tandai sudah diperiksa → status: verified
  const handleVerify = async () => {
    if (!request || !user) return;
    const ok = await confirm("Tandai permohonan ini sudah diperiksa dan teruskan ke Kasubbag untuk persetujuan?", { confirmLabel: "Ya, Teruskan" });
    if (!ok) return;
    setProcessing(true);
    try {
      // Simpan perubahan nama barang (final_item_name) dulu
      for (const item of editingItems) {
        await db.atk_request_items.update(item.id!, {
          final_item_name: (item.final_item_name || item.item_name).trim(),
        });
      }

      await db.atk_requests.update(request.id!, {
        status: "verified",
        operator_id: user.id!,
        operator_notes: operatorNotes.trim() || null,
        operator_checked_at: new Date().toISOString(),
        estimated_ready_date: estimatedReadyDate || null,
      });

      await alert("Permohonan berhasil diperiksa dan diteruskan ke Kasubbag.");
      navigate("/app/atk-requests");
    } catch (err) {
      await alert("Gagal: " + (err as Error).message);
    } finally {
      setProcessing(false);
    }
  };

  // Operator/Kasubbag: minta revisi → status: revision, kembali ke pemohon
  const handleRequestRevision = async () => {
    if (!request || !user) return;
    const notes = await prompt("Masukkan catatan revisi untuk pemohon:", { placeholder: "Contoh: Jelaskan spesifikasi barang yang dibutuhkan..." });
    if (!notes) return;
    setProcessing(true);
    try {
      await db.atk_requests.update(request.id!, {
        status: "revision",
        revision_notes: notes,
      });
      await alert("Permohonan dikembalikan ke pemohon untuk direvisi.");
      navigate("/app/atk-requests");
    } catch (err) {
      await alert("Gagal: " + (err as Error).message);
    } finally {
      setProcessing(false);
    }
  };

  // Pemohon: kirim ulang setelah revisi → status: pending
  const handleResubmit = async () => {
    if (!request || !user) return;
    const ok = await confirm("Kirim ulang permohonan ini setelah revisi? Permohonan akan diperiksa ulang oleh Operator.", { confirmLabel: "Ya, Kirim Ulang" });
    if (!ok) return;
    setProcessing(true);
    try {
      // Simpan perubahan item dan alasan
      for (const item of editingItems) {
        await db.atk_request_items.update(item.id!, {
          final_item_name: (item.final_item_name || item.item_name).trim(),
        });
      }
      const combinedLinks = editReferenceLinks.map(l => l.trim()).filter(Boolean).join("\n");
      await db.atk_requests.update(request.id!, {
        status: "pending",
        reason: editReason.trim() || request.reason,
        reference_link: combinedLinks || null,
        revision_notes: null,
        operator_id: null,
        operator_notes: null,
        operator_checked_at: null,
        estimated_ready_date: null,
      });
      await alert("Revisi terkirim! Permohonan Anda menunggu pemeriksaan Operator kembali.");
      navigate("/app/atk-requests");
    } catch (err) {
      await alert("Gagal: " + (err as Error).message);
    } finally {
      setProcessing(false);
    }
  };

  // Simpan perubahan form Kasubbag ke DB (alasan, referensi, estimasi, item)
  const saveKasubbagEdits = async () => {
    for (const item of editingItems) {
      await db.atk_request_items.update(item.id!, {
        final_item_name: (item.final_item_name || item.item_name).trim(),
        unit: item.unit,
        quantity: item.quantity,
      });
    }
    const combinedLinks = editReferenceLinks.map(l => l.trim()).filter(Boolean).join("\n");
    await db.atk_requests.update(request!.id!, {
      reason: editReason.trim() || request!.reason,
      reference_link: combinedLinks || null,
      estimated_ready_date: editEstimatedDate || null,
    });
  };

  // Kasubbag: setujui → status: approved, item masuk Master ATK
  const handleApprove = async () => {
    if (!request || !user) return;
    const ok = await confirm("Setujui permohonan ini? Item yang disetujui akan otomatis masuk ke Master ATK.", { confirmLabel: "Ya, Setujui" });
    if (!ok) return;
    setProcessing(true);
    try {
      await saveKasubbagEdits();

      const existingMaster = await db.atk_items.toArray();
      const masterNames = new Set(existingMaster.map((m: any) => m.name.toLowerCase()));
      let addedCount = 0;

      for (const item of editingItems) {
        const finalName = (item.final_item_name || item.item_name).trim();
        await db.atk_request_items.update(item.id!, { final_item_name: finalName });

        if (finalName && !masterNames.has(finalName.toLowerCase())) {
          await db.atk_items.add({
            item_code: "",
            name: finalName,
            unit: item.unit || "pcs",
            created_at: new Date().toISOString(),
          });
          masterNames.add(finalName.toLowerCase());
          addedCount++;
        }
      }

      await db.atk_requests.update(request.id!, {
        status: "approved",
        reviewed_by: user.id!,
        reviewed_at: new Date().toISOString(),
        review_notes: reviewNotes.trim() || null,
      });

      await alert(
        addedCount > 0
          ? `Permohonan disetujui! ${addedCount} item baru ditambahkan ke Master ATK.\n\nCatatan: Stok masih 0. Tambahkan via Pembelian, Transfer Masuk, atau Saldo Awal.`
          : "Permohonan disetujui! Semua item sudah ada di Master ATK."
      );
      navigate("/app/atk-requests");
    } catch (err) {
      await alert("Gagal menyetujui: " + (err as Error).message);
    } finally {
      setProcessing(false);
    }
  };

  // Kasubbag: tolak → status: rejected
  const handleReject = async () => {
    if (!request || !user) return;
    if (!reviewNotes.trim()) {
      await alert("Harap isi alasan penolakan");
      return;
    }
    const ok = await confirm("Tolak permohonan ini?", { destructive: true, confirmLabel: "Ya, Tolak" });
    if (!ok) return;
    setProcessing(true);
    try {
      await saveKasubbagEdits();

      await db.atk_requests.update(request.id!, {
        status: "rejected",
        reviewed_by: user.id!,
        reviewed_at: new Date().toISOString(),
        review_notes: reviewNotes.trim(),
      });
      await alert("Permohonan ditolak.");
      navigate("/app/atk-requests");
    } catch (err) {
      await alert("Gagal menolak: " + (err as Error).message);
    } finally {
      setProcessing(false);
    }
  };

  const statusLabel = (status: string) => {
    const map: Record<string, string> = {
      pending:  "Menunggu Pemeriksaan Operator",
      verified: "Menunggu Keputusan Kasubbag",
      approved: "Disetujui",
      rejected: "Ditolak",
      revision: "Perlu Revisi",
    };
    return map[status] || status;
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-yellow-100 text-yellow-700 rounded-lg text-sm font-semibold"><Clock size={15} /> Menunggu Pemeriksaan Operator</span>;
      case "revision":
        return <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-orange-100 text-orange-700 rounded-lg text-sm font-semibold"><Edit size={15} /> Perlu Revisi</span>;
      case "verified":
        return <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-100 text-blue-700 rounded-lg text-sm font-semibold"><ClipboardCheck size={15} /> Menunggu Keputusan Kasubbag</span>;
      case "approved":
        return <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-green-100 text-green-700 rounded-lg text-sm font-semibold"><CheckCircle size={15} /> Disetujui</span>;
      case "rejected":
        return <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-red-100 text-red-700 rounded-lg text-sm font-semibold"><XCircle size={15} /> Ditolak</span>;
      default:
        return <span className="px-3 py-1 bg-slate-100 text-slate-600 rounded-lg text-sm font-semibold">{status}</span>;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-500 border-t-transparent" />
      </div>
    );
  }

  if (!request) {
    return <div className="text-center py-12 text-slate-500">Request tidak ditemukan</div>;
  }

  const isOperator = user?.role?.some(r => ["operator", "admin"].includes(r));
  const isKasubbag = user?.role?.some(r => ["kasubbag", "admin"].includes(r));
  const isUser = !isOperator && !isKasubbag;
  const isRequester = request.requester_id === user?.id;

  // Operator bisa periksa jika status masih pending
  const canOperatorVerify = isOperator && request.status === "pending";
  // Kasubbag bisa setujui/tolak jika sudah diperiksa operator (verified)
  const canKasubbagDecide = isKasubbag && request.status === "verified";
  // Pemohon bisa edit saat revisi
  const canEditOnRevision = isRequester && request.status === "revision";
  // Operator bisa edit nama barang saat status pending, Kasubbag saat verified, Pemohon saat revisi
  const canEditItems = (isOperator && request.status === "pending") || (isKasubbag && request.status === "verified") || canEditOnRevision;
  // Satuan/jumlah editable untuk Kasubbag saat verified atau Pemohon saat revisi
  const canEditUnitQty = canKasubbagDecide || canEditOnRevision;

  return (
    <div className="flex-1 space-y-6 p-4 md:p-5">
      <Dialog state={dialogState} onClose={closeDialog} />

      {/* Header */}
      <div className="flex items-center gap-4">
        <Button
          variant="outline"
          size="icon"
          onClick={() => navigate("/app/atk-requests")}
          aria-label="Kembali"
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold tracking-tight">Detail Permohonan ATK</h1>
          <p className="text-sm text-muted-foreground">{request.document_number}</p>
        </div>
        {statusBadge(request.status)}
      </div>

      {/* Alur Progress */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4">Alur Permohonan</p>
        <div className="flex items-center gap-2">
          {/* Step 1: Pengajuan */}
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-green-500 flex items-center justify-center shrink-0">
              <CheckCircle size={16} className="text-white" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-700">Diajukan</p>
              <p className="text-[10px] text-slate-400">{request.requester_name}</p>
            </div>
          </div>

          <div className={`flex-1 h-1 rounded-full mx-1 ${["verified","approved","rejected"].includes(request.status) ? "bg-blue-400" : "bg-slate-200"}`} />

          {/* Step 2: Operator */}
          <div className="flex items-center gap-2">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${["verified","approved","rejected"].includes(request.status) ? "bg-blue-500" : "bg-slate-200"}`}>
              <ClipboardCheck size={16} className={["verified","approved","rejected"].includes(request.status) ? "text-white" : "text-slate-400"} />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-700">Diperiksa Operator</p>
              <p className="text-[10px] text-slate-400">{request.operator_name || (request.status === "pending" ? "Menunggu..." : "-")}</p>
            </div>
          </div>

          <div className={`flex-1 h-1 rounded-full mx-1 ${["approved","rejected"].includes(request.status) ? "bg-green-400" : "bg-slate-200"}`} />

          {/* Step 3: Kasubbag */}
          <div className="flex items-center gap-2">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${request.status === "approved" ? "bg-green-500" : request.status === "rejected" ? "bg-red-500" : "bg-slate-200"}`}>
              <ShieldCheck size={16} className={["approved","rejected"].includes(request.status) ? "text-white" : "text-slate-400"} />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-700">Keputusan Kasubbag</p>
              <p className="text-[10px] text-slate-400">{request.reviewer_name || (request.status === "verified" ? "Menunggu..." : "-")}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Info Permohonan */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <p className="text-xs text-slate-400 font-semibold uppercase mb-1">Pemohon</p>
            <p className="font-semibold text-slate-800">{request.requester_name}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400 font-semibold uppercase mb-1">Tanggal Ajuan</p>
            <p className="text-sm text-slate-700">{new Date(request.created_at).toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400 font-semibold uppercase mb-1">Bagian</p>
            <p className="text-sm text-slate-700">{request.fungsi_bagian || "-"}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400 font-semibold uppercase mb-1">Status</p>
            <p className="text-sm font-bold text-slate-700">{statusLabel(request.status)}</p>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100">
          <p className="text-xs text-slate-400 font-semibold uppercase mb-1">Alasan Permohonan</p>
          {canKasubbagDecide || canEditOnRevision ? (
            <textarea
              value={editReason}
              onChange={e => setEditReason(e.target.value)}
              rows={3}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:border-blue-500 focus:outline-none text-sm resize-none"
            />
          ) : (
            <p className="text-slate-700 text-sm">{request.reason}</p>
          )}
        </div>

        {(request.reference_link || canKasubbagDecide || canEditOnRevision) && (
          <div className="pt-4 border-t border-slate-100">
            <p className="text-xs text-slate-400 font-semibold uppercase mb-2">Link Referensi</p>
            {canKasubbagDecide || canEditOnRevision ? (
              <div className="space-y-2">
                {editReferenceLinks.map((link, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="url"
                      value={link}
                      onChange={e => {
                        const updated = [...editReferenceLinks];
                        updated[idx] = e.target.value;
                        setEditReferenceLinks(updated);
                      }}
                      placeholder="https://contoh.com/referensi"
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 focus:border-blue-500 focus:outline-none text-sm"
                    />
                    {editReferenceLinks.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setEditReferenceLinks(editReferenceLinks.filter((_, i) => i !== idx))}
                        className="p-1.5 text-red-400 hover:text-red-600"
                      >✕</button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setEditReferenceLinks([...editReferenceLinks, ""])}
                  className="text-xs text-blue-600 font-semibold hover:underline"
                >+ Tambah Link</button>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                {request.reference_link?.split("\n").filter(Boolean).map((link, idx) => (
                  <a key={idx} href={link.startsWith("http") ? link : `https://${link}`} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-blue-600 hover:underline text-sm font-medium w-fit">
                    <ExternalLink size={14} /> {link}
                  </a>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="pt-4 border-t border-slate-100 flex gap-2 print:hidden">
          <button onClick={() => window.print()} className="flex items-center gap-2 px-4 py-2 bg-slate-600 text-white rounded-xl font-semibold text-sm hover:bg-slate-700">
            <Printer size={16} /> Cetak PDF
          </button>
        </div>
      </div>

      {/* ── PANEL REVISI UNTUK PEMOHON ── */}
      {request.status === "revision" && isRequester && (
        <div className="bg-orange-50 border border-orange-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-start gap-4">
            <div className="w-10 h-10 bg-orange-100 rounded-xl flex items-center justify-center shrink-0">
              <Edit size={20} className="text-orange-600" />
            </div>
            <div className="flex-1">
              <h2 className="font-bold text-slate-800 mb-1">Permohonan Perlu Revisi</h2>
              <p className="text-sm text-slate-600">
                Permohonan Anda diminta revisi. Perbaiki data di bawah ini
                (alasan, link referensi, dan nama barang pada tabel), lalu kirim ulang.
              </p>
              {request.revision_notes && (
                <div className="mt-3 bg-white border border-orange-200 rounded-xl p-3">
                  <p className="text-xs font-bold text-orange-700 uppercase mb-1">Catatan Revisi</p>
                  <p className="text-sm text-slate-700 italic">"{request.revision_notes}"</p>
                </div>
              )}
            </div>
          </div>
          <button
            onClick={handleResubmit}
            disabled={processing}
            className="flex items-center gap-2 px-6 py-3 bg-orange-600 text-white rounded-xl font-bold hover:bg-orange-700 disabled:opacity-50 transition-all"
          >
            {processing
              ? <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
              : <ClipboardCheck size={18} />
            }
            Kirim Ulang Permohonan
          </button>
        </div>
      )}

      {/* Info untuk reviewer saat status revisi */}
      {request.status === "revision" && !isRequester && (
        <div className="bg-orange-50 border border-orange-200 rounded-2xl p-5 flex items-start gap-4">
          <div className="w-10 h-10 bg-orange-100 rounded-xl flex items-center justify-center shrink-0">
            <Clock size={20} className="text-orange-600" />
          </div>
          <div>
            <h2 className="font-bold text-slate-800 mb-1">Menunggu Revisi Pemohon</h2>
            <p className="text-sm text-slate-600">
              Permohonan ini sedang direvisi oleh pemohon. Setelah dikirim ulang,
              pemeriksaan akan diulang dari awal oleh Operator.
            </p>
          </div>
        </div>
      )}

      {/* ── INFO STATUS UNTUK USER ── */}
      {isUser && (
        <>
          {request.status === "pending" && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-2xl p-5 flex items-start gap-4">
              <div className="w-10 h-10 bg-yellow-100 rounded-xl flex items-center justify-center shrink-0">
                <Clock size={20} className="text-yellow-600" />
              </div>
              <div>
                <p className="font-bold text-slate-800">Menunggu Pemeriksaan Operator</p>
                <p className="text-sm text-slate-500 mt-0.5">
                  Permohonan Anda sedang dalam antrean untuk diperiksa oleh Operator.
                </p>
              </div>
            </div>
          )}

          {request.status === "verified" && (
            <div className="bg-blue-50 border border-blue-200 rounded-2xl p-5 flex items-start gap-4">
              <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center shrink-0">
                <ClipboardCheck size={20} className="text-blue-600" />
              </div>
              <div className="space-y-1">
                <p className="font-bold text-slate-800">Sudah Diperiksa Operator — Menunggu Persetujuan Kasubbag</p>
                <p className="text-sm text-slate-500">
                  Operator telah memeriksa permohonan Anda dan meneruskannya ke Kasubbag.
                </p>
                {request.estimated_ready_date && (
                  <div className="flex items-center gap-2 mt-2">
                    <Clock size={15} className="text-blue-500 shrink-0" />
                    <p className="text-sm text-blue-800">
                      Estimasi barang tersedia:{" "}
                      <strong>
                        {new Date(request.estimated_ready_date).toLocaleDateString("id-ID", {
                          day: "numeric", month: "long", year: "numeric",
                        })}
                      </strong>
                    </p>
                  </div>
                )}
                {request.operator_notes && (
                  <p className="text-sm text-slate-600 mt-1 italic">"{request.operator_notes}"</p>
                )}
              </div>
            </div>
          )}

          {request.status === "approved" && (
            <div className="bg-green-50 border border-green-200 rounded-2xl p-5 flex items-start gap-4">
              <div className="w-10 h-10 bg-green-100 rounded-xl flex items-center justify-center shrink-0">
                <CheckCircle size={20} className="text-green-600" />
              </div>
              <div className="space-y-1">
                <p className="font-bold text-slate-800">Permohonan Disetujui</p>
                <p className="text-sm text-slate-500">
                  Kasubbag telah menyetujui permohonan Anda. Barang akan segera ditambahkan ke katalog ATK.
                </p>
                {request.estimated_ready_date && (
                  <div className="flex items-center gap-2 mt-1">
                    <Clock size={15} className="text-green-500 shrink-0" />
                    <p className="text-sm text-green-800">
                      Estimasi tersedia:{" "}
                      <strong>
                        {new Date(request.estimated_ready_date).toLocaleDateString("id-ID", {
                          day: "numeric", month: "long", year: "numeric",
                        })}
                      </strong>
                    </p>
                  </div>
                )}
                {request.review_notes && (
                  <p className="text-sm text-slate-600 mt-1 italic">"{request.review_notes}"</p>
                )}
              </div>
            </div>
          )}

          {request.status === "rejected" && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-5 flex items-start gap-4">
              <div className="w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center shrink-0">
                <XCircle size={20} className="text-red-600" />
              </div>
              <div className="space-y-1">
                <p className="font-bold text-slate-800">Permohonan Ditolak</p>
                {request.review_notes && (
                  <p className="text-sm text-slate-700">
                    Alasan: <span className="italic">"{request.review_notes}"</span>
                  </p>
                )}
                <p className="text-xs text-slate-400 mt-1">
                  Anda dapat mengajukan permohonan baru dengan informasi yang lebih lengkap.
                </p>
              </div>
            </div>
          )}
        </>
      )}

      {/* Daftar Item dan Ringkasan — mengikuti layout halaman permintaan */}
      <div className="grid w-full min-w-0 grid-cols-1 items-stretch gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.8fr)]">
        {/* Kiri: Daftar Item */}
        <section className="w-full min-w-0 space-y-3 overflow-hidden rounded-2xl border-2 border-blue-200 bg-blue-50/40 px-2 py-2 sm:px-3 sm:py-3">
          <div className="flex min-w-0 w-full flex-col items-start gap-3">
            <div className="flex min-w-0 w-full items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
                <ClipboardCheck size={26} strokeWidth={2.2} />
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-extrabold text-slate-900">Daftar Item</h2>
                <p className="mt-0.5 text-sm text-slate-600">Periksa nama barang, satuan, dan jumlah yang dimohonkan.</p>
              </div>
            </div>
            <span className="inline-flex w-fit items-center rounded-full border border-blue-200 bg-white px-3 py-1.5 text-sm font-bold text-blue-800">
              {editingItems.length} item
            </span>
          </div>

          <div className="min-w-0 w-full space-y-3">
            {editingItems.map((item, index) => (
              <div key={item.id} className="w-full min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm sm:p-3">
                <div className="mb-3 flex min-w-0 items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-100 text-base font-extrabold text-blue-800">{index + 1}</span>
                    <span className="text-base font-bold text-slate-800">Item ke-{index + 1}</span>
                  </div>
                  {canEditItems && (
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">Dapat diedit</span>
                  )}
                </div>

                <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_6.5rem_5.5rem] sm:items-end">
                  <div className="min-w-0">
                    <label className="mb-1.5 block text-sm font-bold text-slate-700">Nama Barang</label>
                    {canEditItems ? (
                      <input
                        type="text"
                        value={item.final_item_name || item.item_name}
                        onChange={e => updateEditingItem(index, "final_item_name", e.target.value)}
                        className="h-11 w-full min-w-0 rounded-md border border-input bg-white px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                        placeholder="Edit nama barang jika perlu..."
                      />
                    ) : (
                      <div className="flex min-h-11 items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-800">
                        {item.final_item_name || item.item_name}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <label className="mb-1.5 block text-sm font-bold text-slate-700">Satuan</label>
                    {canEditUnitQty ? (
                      <select
                        value={item.unit}
                        onChange={e => updateEditingItem(index, "unit", e.target.value)}
                        className="h-11 w-full min-w-0 rounded-md border border-input bg-white px-2 py-1 text-center text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                      >
                        {UNIT_OPTIONS.map(u => <option key={u} value={u}>{u}</option>)}
                      </select>
                    ) : (
                      <div className="flex h-11 items-center justify-center rounded-md border border-slate-200 bg-slate-50 px-2 text-sm text-slate-700">{item.unit}</div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <label className="mb-1.5 block text-sm font-bold text-slate-700">Jumlah</label>
                    {canEditUnitQty ? (
                      <input
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={e => updateEditingItem(index, "quantity", e.target.value)}
                        className="h-11 w-full min-w-0 rounded-md border border-input bg-white px-2 text-center text-sm font-bold shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                      />
                    ) : (
                      <div className="flex h-11 items-center justify-center rounded-md border border-slate-200 bg-slate-50 px-2 text-sm font-bold text-slate-800">{item.quantity}</div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Kanan: Ringkasan */}
        <aside className="flex h-full min-h-0 w-full min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-4 flex items-center gap-3 border-b border-slate-100 pb-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
              <CheckCircle size={22} />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-slate-900">Ringkasan Permohonan</h3>
              <p className="text-xs text-slate-500">Rincian item dalam permohonan ini.</p>
            </div>
          </div>

          <div className="mb-4 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-blue-50 px-3 py-4">
              <p className="text-xs font-semibold text-blue-700">Jenis barang</p>
              <p className="mt-1 text-2xl font-extrabold text-blue-900">{editingItems.length}</p>
            </div>
            <div className="rounded-xl bg-indigo-50 px-3 py-4">
              <p className="text-xs font-semibold text-indigo-700">Total jumlah</p>
              <p className="mt-1 text-2xl font-extrabold text-indigo-900">
                {editingItems.reduce((total, item) => total + (Number(item.quantity) || 0), 0)}
              </p>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col space-y-2">
            <p className="text-sm font-bold text-slate-700">Item yang dimohonkan</p>
            <div className="flex min-h-[120px] min-w-0 flex-1 flex-col gap-2 overflow-y-auto pr-1">
              {editingItems.map((item, index) => (
                <div key={item.id} className="flex min-h-[76px] min-w-0 flex-1 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-sm font-extrabold text-indigo-700">{index + 1}</span>
                  <div className="min-w-0">
                    <p className="break-words text-sm font-bold text-slate-800">{item.final_item_name || item.item_name}</p>
                    <p className="mt-1 text-xs text-slate-500">Jumlah: <span className="font-semibold text-slate-700">{item.quantity} {item.unit}</span></p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* ── INFO KASUBBAG: Menunggu Operator ── */}
      {isKasubbag && request.status === "pending" && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 flex items-start gap-4">
          <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center shrink-0">
            <Clock size={20} className="text-amber-600" />
          </div>
          <div>
            <h2 className="font-bold text-slate-800 mb-1">Menunggu Pemeriksaan Operator</h2>
            <p className="text-sm text-slate-600">
              Permohonan ini belum diperiksa oleh Operator. Setelah Operator meneruskan, 
              Anda akan dapat memberikan keputusan persetujuan atau penolakan.
            </p>
          </div>
        </div>
      )}

      {/* ── AKSI OPERATOR: Periksa ── */}
      {canOperatorVerify && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shrink-0">
              <ClipboardCheck size={20} className="text-white" />
            </div>
            <div>
              <h2 className="font-bold text-slate-800">Pemeriksaan Operator</h2>
              <p className="text-xs text-slate-500">Edit nama barang jika perlu, lalu teruskan ke Kasubbag.</p>
            </div>
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Estimasi Barang Tersedia <span className="text-slate-400 font-normal">(opsional)</span>
            </label>
            <input
              type="date"
              value={estimatedReadyDate}
              onChange={e => setEstimatedReadyDate(e.target.value)}
              min={new Date().toISOString().split("T")[0]}
              className="w-full px-4 py-3 rounded-xl border-2 border-slate-200 focus:border-blue-500 focus:outline-none text-sm"
            />
            <p className="text-xs text-slate-400 mt-1">
              Isi jika barang perlu waktu pengadaan sebelum bisa disetujui Kasubbag
            </p>
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Catatan Operator <span className="text-slate-400 font-normal">(opsional)</span>
            </label>
            <textarea
              value={operatorNotes}
              onChange={e => setOperatorNotes(e.target.value)}
              rows={3}
              placeholder="Catatan pemeriksaan untuk Kasubbag..."
              className="w-full px-4 py-3 rounded-xl border-2 border-slate-200 focus:border-blue-500 focus:outline-none text-sm resize-none"
            />
          </div>
          <div className="flex gap-3">
            <button
              onClick={handleRequestRevision}
              disabled={processing}
              className="flex items-center gap-2 px-6 py-3 bg-orange-500 text-white rounded-xl font-bold hover:bg-orange-600 disabled:opacity-50 transition-all"
            >
              {processing
                ? <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
                : <Edit size={18} />
              }
              Minta Revisi
            </button>
            <button
              onClick={handleVerify}
              disabled={processing}
              className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 disabled:opacity-50 transition-all"
            >
              {processing
                ? <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
                : <ClipboardCheck size={18} />
              }
              Teruskan ke Kasubbag
            </button>
          </div>
        </div>
      )}

      {/* ── AKSI KASUBBAG: Setujui / Tolak ── */}
      {canKasubbagDecide && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shrink-0">
              <ShieldCheck size={20} className="text-white" />
            </div>
            <div>
              <h2 className="font-bold text-slate-800">Keputusan Kasubbag</h2>
              <p className="text-xs text-slate-500">Permohonan sudah diperiksa Operator dan menunggu keputusan Anda.</p>
            </div>
          </div>

          {/* Catatan operator jika ada */}
          {(request.operator_notes || request.estimated_ready_date) && (
            <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 space-y-2">
              <p className="text-xs font-bold text-blue-700 uppercase tracking-wide">
                Hasil Pemeriksaan Operator ({request.operator_name})
              </p>
              {(request.estimated_ready_date || editEstimatedDate) && (
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Clock size={15} className="text-blue-500 shrink-0" />
                    <span className="text-xs font-semibold text-blue-700">Estimasi barang tersedia:</span>
                  </div>
                  <input
                    type="date"
                    value={editEstimatedDate}
                    onChange={e => setEditEstimatedDate(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-blue-200 bg-white focus:border-blue-500 focus:outline-none text-sm"
                  />
                </div>
              )}
              {request.operator_notes && (
                <p className="text-sm text-blue-800">{request.operator_notes}</p>
              )}
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Catatan Keputusan <span className="text-red-500 text-xs">(wajib diisi jika menolak)</span>
            </label>
            <textarea
              value={reviewNotes}
              onChange={e => setReviewNotes(e.target.value)}
              rows={3}
              placeholder="Catatan persetujuan atau alasan penolakan..."
              className="w-full px-4 py-3 rounded-xl border-2 border-slate-200 focus:border-blue-500 focus:outline-none text-sm resize-none"
            />
          </div>

          <div className="flex gap-3 flex-wrap">
            <button
              onClick={handleReject}
              disabled={processing}
              className="flex items-center gap-2 px-6 py-3 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 disabled:opacity-50 transition-all"
            >
              {processing
                ? <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
                : <XCircle size={18} />
              }
              Tolak
            </button>
            <button
              onClick={handleRequestRevision}
              disabled={processing}
              className="flex items-center gap-2 px-6 py-3 bg-orange-500 text-white rounded-xl font-bold hover:bg-orange-600 disabled:opacity-50 transition-all"
            >
              {processing
                ? <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
                : <Edit size={18} />
              }
              Minta Revisi
            </button>
            <button
              onClick={handleApprove}
              disabled={processing}
              className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white rounded-xl font-bold hover:bg-green-700 disabled:opacity-50 transition-all"
            >
              {processing
                ? <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
                : <CheckCircle size={18} />
              }
              Setujui & Tambah ke Master ATK
            </button>
          </div>
        </div>
      )}

      {/* Hasil Review (read-only untuk status final) */}
      {(request.status === "approved" || request.status === "rejected") && (
        <div className={`rounded-2xl border p-6 space-y-3 ${request.status === "approved" ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200"}`}>
          <div className="flex items-center gap-2">
            {request.status === "approved"
              ? <CheckCircle size={20} className="text-green-600" />
              : <XCircle size={20} className="text-red-600" />
            }
            <h2 className="font-bold text-slate-800">
              {request.status === "approved" ? "Permohonan Disetujui" : "Permohonan Ditolak"}
            </h2>
          </div>
          {request.operator_notes && (
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase mb-1">Catatan Operator ({request.operator_name})</p>
              <p className="text-sm text-slate-700">{request.operator_notes}</p>
            </div>
          )}
          {request.review_notes && (
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase mb-1">Catatan Kasubbag ({request.reviewer_name})</p>
              <p className="text-sm text-slate-700">{request.review_notes}</p>
            </div>
          )}
          {request.reviewed_at && (
            <p className="text-xs text-slate-400">
              {new Date(request.reviewed_at).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" })}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
