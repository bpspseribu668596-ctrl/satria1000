import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  db,
  type ATKRequest,
  type ATKRequestItem,
  type Settings,
} from "../lib/db";
import { useAuth } from "../context/AuthContext";
import {
  ArrowLeft,
  CheckCircle,
  XCircle,
  MessageCircle,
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
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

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
  const [settings, setSettings] = useState<Settings | null>(null);

  // State editable Kasubbag
  const [editReason, setEditReason] = useState("");
  const [editReferenceLinks, setEditReferenceLinks] = useState<string[]>([""]);
  const [editEstimatedDate, setEditEstimatedDate] = useState("");

  useEffect(() => {
    loadRequest();
    db.settings.get(1).then((s: Settings | undefined) => setSettings(s || null));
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

  const sendWhatsAppReminder = async () => {
    if (!request || !settings?.whatsapp_number) {
      await alert("Nomor WhatsApp admin belum diatur di Pengaturan");
      return;
    }
    const itemList = request.items.map(i => `• ${i.item_name} - ${i.quantity} ${i.unit}`).join("\n");
    const message = `📦 *REMINDER PERMOHONAN ATK*\n\nNo. Dokumen: ${request.document_number}\nPemohon: ${request.requester_name}\nTanggal: ${new Date(request.created_at).toLocaleDateString("id-ID")}\nStatus: ${statusLabel(request.status)}\n\n*Daftar Item:*\n${itemList}\n\n*Alasan:*\n${request.reason}${request.reference_link ? `\n\n*Link Referensi:*\n${request.reference_link}` : ""}\n\nMohon segera ditindaklanjuti. Terima kasih.`;
    window.open(`https://wa.me/${settings.whatsapp_number.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`, "_blank");
  };

  const statusLabel = (status: string) => {
    const map: Record<string, string> = {
      pending: "Menunggu Pemeriksaan",
      verified: "Sudah Diperiksa Operator",
      approved: "Disetujui",
      rejected: "Ditolak",
      revision: "Perlu Revisi",
    };
    return map[status] || status;
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-yellow-100 text-yellow-700 rounded-lg text-sm font-semibold"><Clock size={15} /> Menunggu Pemeriksaan</span>;
      case "revision":
        return <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-orange-100 text-orange-700 rounded-lg text-sm font-semibold"><Edit size={15} /> Perlu Revisi</span>;
      case "verified":
        return <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-100 text-blue-700 rounded-lg text-sm font-semibold"><ClipboardCheck size={15} /> Sudah Diperiksa — Menunggu Kasubbag</span>;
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
    <div className="space-y-6">
      <Dialog state={dialogState} onClose={closeDialog} />

      {/* Header */}
      <div className="flex items-center gap-4">
        <button onClick={() => navigate("/app/atk-requests")} className="p-2 hover:bg-slate-100 rounded-xl transition-colors">
          <ArrowLeft size={24} />
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-slate-800">Detail Permohonan ATK</h1>
          <p className="text-sm text-slate-500 mt-0.5">{request.document_number}</p>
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
          <button onClick={sendWhatsAppReminder} className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-xl font-semibold text-sm hover:bg-green-700">
            <MessageCircle size={16} /> Kirim Reminder WA
          </button>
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

      {/* Daftar Item */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-800">Daftar Item</h2>
          {canEditItems && (
            <span className="text-xs text-blue-600 font-semibold bg-blue-50 px-2 py-1 rounded-lg">
              Nama barang dapat diedit sebelum diteruskan
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 w-10">No</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500">Nama Barang</th>
                <th className="px-4 py-3 text-center text-xs font-semibold text-slate-500 w-24">Satuan</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-500 w-24">Jumlah</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {editingItems.map((item, index) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-sm text-slate-400 text-center">{index + 1}</td>
                  <td className="px-4 py-3">
                    {canEditItems ? (
                      <input
                        type="text"
                        value={item.final_item_name || item.item_name}
                        onChange={e => updateEditingItem(index, "final_item_name", e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:border-blue-500 focus:outline-none"
                        placeholder="Edit nama barang jika perlu..."
                      />
                    ) : (
                      <span className="text-sm font-medium text-slate-800">
                        {item.final_item_name || item.item_name}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-600 text-center">
                    {canEditUnitQty ? (
                      <select
                        value={item.unit}
                        onChange={e => updateEditingItem(index, "unit", e.target.value)}
                        className="w-24 px-2 py-1.5 border border-slate-200 rounded-lg text-sm text-center focus:border-blue-500 focus:outline-none bg-white"
                      >
                        {UNIT_OPTIONS.map(u => (
                          <option key={u} value={u}>{u}</option>
                        ))}
                      </select>
                    ) : item.unit}
                  </td>
                  <td className="px-4 py-3 text-sm font-semibold text-slate-800 text-right">
                    {canEditUnitQty ? (
                      <input
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={e => updateEditingItem(index, "quantity", e.target.value)}
                        className="w-20 px-2 py-1.5 border border-slate-200 rounded-lg text-sm text-right font-bold focus:border-blue-500 focus:outline-none"
                      />
                    ) : item.quantity}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
