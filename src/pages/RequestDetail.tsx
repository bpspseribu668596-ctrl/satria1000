import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { db, type Request, type User, type Settings } from "../lib/db";
import { useAuth } from "../context/AuthContext";
import { useDialog } from "../hooks/useDialog";
import Dialog from "../components/Dialog";
import {
  ArrowLeft,
  CheckCircle,
  XCircle,
  Clock,
  ClipboardCheck,
  ShieldCheck,
  FileText,
  Printer,
  Edit,
  Truck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type StatusVariant = "default" | "secondary" | "destructive" | "outline" | "success" | "warning" | "info" | "danger";

const statusConfig: Record<string, { label: string; variant: StatusVariant }> = {
  pending_verification: { label: "Menunggu Verifikasi",  variant: "warning" },
  verified:             { label: "Terverifikasi",         variant: "info"    },
  approved:             { label: "Disetujui",             variant: "success" },
  rejected:             { label: "Ditolak",               variant: "danger"  },
  revision_requested:   { label: "Perlu Revisi",          variant: "warning" },
};

function formatDate(value?: string | null) {
  if (!value) return "-";
  const d = new Date(value);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
}

export default function RequestDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { dialogState, closeDialog, alert, confirm, prompt } = useDialog();

  const [request, setRequest] = useState<Request | null>(null);
  const [requester, setRequester] = useState<User | null>(null);
  const [verifier, setVerifier] = useState<User | null>(null);
  const [supervisor, setSupervisor] = useState<User | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  // Form state untuk action
  const [verificationNotes, setVerificationNotes] = useState("");
  const [approvalNotes, setApprovalNotes] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");

  const loadData = async () => {
    if (!id) return;
    try {
      const [req, sett] = await Promise.all([
        db.requests.get(Number(id)),
        db.settings.get(1),
      ]);

      if (!req) {
        await alert("Permintaan tidak ditemukan");
        navigate("/app/verification");
        return;
      }

      setRequest(req);
      setSettings(sett || null);

      const [reqUser, verUser, supUser] = await Promise.all([
        db.users.get(req.requester_id),
        req.verifier_id ? db.users.get(req.verifier_id) : Promise.resolve(undefined),
        req.supervisor_id ? db.users.get(req.supervisor_id) : Promise.resolve(undefined),
      ]);

      setRequester(reqUser || null);
      setVerifier(verUser || null);
      setSupervisor(supUser || null);
    } catch (err) {
      console.error("Gagal memuat data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [id]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
      </div>
    );
  }

  if (!request) {
    return <div className="text-center py-12 text-slate-500">Permintaan tidak ditemukan</div>;
  }

  // --- Role checks ---
  const isOperator  = user?.role?.some(r => ["operator", "admin"].includes(r)) ?? false;
  const isKasubbag  = user?.role?.some(r => ["kasubbag", "admin"].includes(r)) ?? false;
  const isRequester = Number(request.requester_id) === Number(user?.id);

  // Operator: bisa verifikasi jika status pending_verification
  const canVerify = isOperator && request.status === "pending_verification";
  // Kasubbag: bisa setujui/tolak jika status verified
  const canDecide = isKasubbag && request.status === "verified";
  // Pemohon bisa edit jika masih pending_verification dan dia yang mengajukan
  const canEdit =
    isRequester &&
    request.status === "pending_verification";
  // Tombol Delivery Document: hanya jika approved
  const canDeliver = request.status === "approved";

  // --- Handlers ---

  // Operator: verifikasi → status: verified
  const handleVerify = async () => {
    if (!request || !user) return;
    const ok = await confirm(
      "Verifikasi permintaan ini dan teruskan ke Kasubbag untuk persetujuan?",
      { confirmLabel: "Ya, Verifikasi" }
    );
    if (!ok) return;
    setProcessing(true);
    try {
      const now = new Date().toISOString();
      await db.requests.update(request.id!, {
        status: "verified",
        verifier_id: user.id!,
        verification_date: now,
        verifier_signature: user.signature || null,
        verification_notes: verificationNotes.trim() || `${user.name} (${user.nip})`,
      });
      await alert("Permintaan berhasil diverifikasi dan diteruskan ke Kasubbag.");
      navigate("/app/verification");
    } catch (err) {
      await alert("Gagal: " + (err as Error).message);
    } finally {
      setProcessing(false);
    }
  };

  // Kasubbag: setujui → status: approved
  const handleApprove = async () => {
    if (!request || !user) return;
    const ok = await confirm(
      "Setujui permintaan ATK ini?",
      { confirmLabel: "Ya, Setujui" }
    );
    if (!ok) return;
    setProcessing(true);
    try {
      const now = new Date().toISOString();
      await db.requests.update(request.id!, {
        status: "approved",
        supervisor_id: user.id!,
        approval_date: now,
        supervisor_signature: user.signature || null,
        approval_notes: approvalNotes.trim() || `${user.name} (${user.nip})`,
      });
      await alert("Permintaan disetujui.");
      navigate("/app/verification");
    } catch (err) {
      await alert("Gagal: " + (err as Error).message);
    } finally {
      setProcessing(false);
    }
  };

  // Kasubbag: tolak → status: rejected
  const handleReject = async () => {
    if (!request || !user) return;
    if (!rejectionReason.trim()) {
      await alert("Harap isi alasan penolakan.");
      return;
    }
    const ok = await confirm(
      "Tolak permintaan ATK ini?",
      { destructive: true, confirmLabel: "Ya, Tolak" }
    );
    if (!ok) return;
    setProcessing(true);
    try {
      const now = new Date().toISOString();
      await db.requests.update(request.id!, {
        status: "rejected",
        rejected_by: user.id!,
        rejection_reason: rejectionReason.trim(),
        supervisor_id: user.id!,
        approval_date: now,
        supervisor_signature: user.signature || null,
        approval_notes: `${user.name} (${user.nip})`,
      });
      await alert("Permintaan ditolak.");
      navigate("/app/verification");
    } catch (err) {
      await alert("Gagal: " + (err as Error).message);
    } finally {
      setProcessing(false);
    }
  };

  // Operator/Kasubbag: minta revisi → status: revision_requested
  const handleRequestRevision = async () => {
    if (!request || !user) return;
    const notes = await prompt("Masukkan catatan revisi untuk pemohon:", {
      placeholder: "Contoh: Harap lengkapi spesifikasi barang...",
    });
    if (!notes) return;
    setProcessing(true);
    try {
      await db.requests.update(request.id!, {
        status: "revision_requested",
        verification_notes: notes,
      });
      await alert("Permintaan dikembalikan ke pemohon untuk direvisi.");
      navigate("/app/verification");
    } catch (err) {
      await alert("Gagal: " + (err as Error).message);
    } finally {
      setProcessing(false);
    }
  };

  const cfg = statusConfig[request.status];

  // Nama verifikator: dari field verification_notes (format "Nama (NIP)") atau dari object verifier
  const verifierName = (() => {
    if (request.verification_notes) {
      const m = request.verification_notes.match(/^(.+?) \((.+?)\)/);
      if (m) return m[1];
    }
    return verifier?.name || null;
  })();

  // Nama penyetuju: dari approval_notes atau supervisor object
  const supervisorName = (() => {
    if (request.approval_notes) {
      const m = request.approval_notes.match(/^(.+?) \((.+?)\)/);
      if (m) return m[1];
    }
    return supervisor?.name || settings?.official_name || null;
  })();

  return (
    <div className="flex-1 space-y-6 p-4 md:p-5">
      <Dialog state={dialogState} onClose={closeDialog} />

      {/* ── Header ── */}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="outline"
          size="icon"
          onClick={() => navigate(-1)}
          aria-label="Kembali"
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">Detail Permintaan ATK</h1>
          <p className="text-sm text-muted-foreground">
            {request.document_number || `Permintaan #${request.id}`}
          </p>
        </div>
        <Badge variant={cfg?.variant ?? "outline"} className="gap-1.5 px-3 py-1.5 text-sm shrink-0">
          {request.status === "approved"            && <CheckCircle className="h-3.5 w-3.5" />}
          {request.status === "rejected"            && <XCircle className="h-3.5 w-3.5" />}
          {request.status === "verified"            && <ClipboardCheck className="h-3.5 w-3.5" />}
          {request.status === "pending_verification"&& <Clock className="h-3.5 w-3.5" />}
          {request.status === "revision_requested"  && <Edit className="h-3.5 w-3.5" />}
          {cfg?.label ?? request.status}
        </Badge>
      </div>

      {/* ── Alur Progress ── */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <p className="mb-4 text-xs font-bold uppercase tracking-wider text-slate-400">Alur Permintaan</p>
        <div className="flex items-center gap-2">
          {/* Step 1: Pengajuan */}
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-green-500 shrink-0">
              <CheckCircle size={15} className="text-white" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-700">Diajukan</p>
              <p className="text-[10px] text-slate-400">{requester?.name || "-"}</p>
            </div>
          </div>

          <div className={`h-1 flex-1 rounded-full mx-1 ${
            ["verified", "approved", "rejected"].includes(request.status) ? "bg-blue-400" : "bg-slate-200"
          }`} />

          {/* Step 2: Verifikasi Operator */}
          <div className="flex shrink-0 items-center gap-2">
            <div className={`flex h-8 w-8 items-center justify-center rounded-full shrink-0 ${
              ["verified", "approved", "rejected"].includes(request.status) ? "bg-blue-500" : "bg-slate-200"
            }`}>
              <ClipboardCheck size={15} className={
                ["verified", "approved", "rejected"].includes(request.status) ? "text-white" : "text-slate-400"
              } />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-700">Verifikasi Operator</p>
              <p className="text-[10px] text-slate-400">
                {verifierName || (request.status === "pending_verification" ? "Menunggu..." : "-")}
              </p>
            </div>
          </div>

          <div className={`h-1 flex-1 rounded-full mx-1 ${
            ["approved", "rejected"].includes(request.status) ? "bg-green-400" : "bg-slate-200"
          }`} />

          {/* Step 3: Persetujuan Kasubbag */}
          <div className="flex shrink-0 items-center gap-2">
            <div className={`flex h-8 w-8 items-center justify-center rounded-full shrink-0 ${
              request.status === "approved" ? "bg-green-500"
              : request.status === "rejected" ? "bg-red-500"
              : "bg-slate-200"
            }`}>
              <ShieldCheck size={15} className={
                ["approved", "rejected"].includes(request.status) ? "text-white" : "text-slate-400"
              } />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-700">Persetujuan Kasubbag</p>
              <p className="text-[10px] text-slate-400">
                {supervisorName || (request.status === "verified" ? "Menunggu..." : "-")}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ── Info Permintaan ── */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase text-slate-400">Pemohon</p>
            <p className="font-semibold text-slate-800">{requester?.name || "-"}</p>
            {requester?.nip && <p className="text-xs text-slate-400 font-mono">{requester.nip}</p>}
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold uppercase text-slate-400">Fungsi / Bagian</p>
            <p className="text-sm text-slate-700">{request.fungsi_bagian || requester?.bagian || "-"}</p>
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold uppercase text-slate-400">Tanggal Dokumen</p>
            <p className="text-sm text-slate-700">{formatDate(request.document_date || request.submission_date)}</p>
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold uppercase text-slate-400">Tanggal Buku (SAKTI)</p>
            <p className="text-sm font-semibold text-purple-700">{formatDate(request.book_date || request.submission_date)}</p>
          </div>
        </div>

        {request.submission_location && (
          <div className="border-t border-slate-100 pt-4">
            <p className="mb-1 text-xs font-semibold uppercase text-slate-400">Lokasi Pengajuan</p>
            <p className="text-sm text-slate-700">{request.submission_location}</p>
          </div>
        )}

        {/* Alasan penolakan */}
        {request.status === "rejected" && request.rejection_reason && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="mb-1 text-xs font-bold uppercase text-red-700">Alasan Penolakan</p>
            <p className="text-sm text-red-800">{request.rejection_reason}</p>
          </div>
        )}

        {/* Catatan revisi */}
        {request.status === "revision_requested" && request.verification_notes && (
          <div className="rounded-xl border border-orange-200 bg-orange-50 p-4">
            <p className="mb-1 text-xs font-bold uppercase text-orange-700">Catatan Revisi</p>
            <p className="text-sm text-orange-800 italic">"{request.verification_notes}"</p>
          </div>
        )}

        {/* Tombol cetak + edit + delivery */}
        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4 print:hidden">
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 rounded-xl bg-slate-600 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
          >
            <Printer size={16} /> Cetak PDF
          </button>
          {canEdit && (
            <Button variant="outline" asChild>
              <Link to={`/app/request/${request.id}/edit`}>
                <Edit className="mr-2 h-4 w-4" />
                Edit Permintaan
              </Link>
            </Button>
          )}
          {canDeliver && (
            <Button variant="outline" asChild>
              <Link to={`/app/request/${request.id}/delivery`}>
                <Truck className="mr-2 h-4 w-4" />
                Dokumen Pengiriman
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* ── Daftar Barang ── */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center gap-3 border-b border-slate-100 p-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
            <FileText size={20} />
          </div>
          <div>
            <h2 className="font-bold text-slate-900">Daftar Barang yang Diminta</h2>
            <p className="text-xs text-slate-500">{request.items?.length ?? 0} jenis barang</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50">
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 w-10">No</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Nama Barang</th>
                <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-slate-500 w-24">Jumlah</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 w-24">Satuan</th>
              </tr>
            </thead>
            <tbody>
              {(request.items ?? []).map((item, i) => (
                <tr key={i} className={i % 2 === 0 ? "bg-white" : "bg-slate-50/50"}>
                  <td className="px-4 py-3 text-center text-slate-400 font-medium">{i + 1}</td>
                  <td className="px-4 py-3 font-medium text-slate-800">{item.name}</td>
                  <td className="px-4 py-3 text-center font-bold text-blue-600">{item.quantity}</td>
                  <td className="px-4 py-3 text-slate-500">{item.unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Tanda Tangan (read-only) ── */}
      {(request.requester_signature || request.verifier_signature || request.supervisor_signature) && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-4 font-bold text-slate-900">Tanda Tangan</h2>
          <div className="grid grid-cols-3 gap-4">
            <SignatureCard
              title="Pemohon"
              signature={request.requester_signature}
              name={
                (() => {
                  if (request.requester_notes) {
                    const m = request.requester_notes.match(/^(.+?)(?: \(.+?\))?$/);
                    return m ? m[1] : request.requester_notes;
                  }
                  return requester?.name ?? "-";
                })()
              }
              nip={
                (() => {
                  if (request.requester_notes) {
                    const m = request.requester_notes.match(/\((.+?)\)/);
                    return m ? m[1] : (requester?.nip ?? "");
                  }
                  return requester?.nip ?? "";
                })()
              }
              pending={!request.requester_signature}
            />
            <SignatureCard
              title="Verifikator"
              signature={request.verifier_signature}
              name={verifierName ?? (request.status === "pending_verification" ? "Menunggu" : "-")}
              nip={verifier?.nip ?? ""}
              pending={!request.verifier_signature && request.status === "pending_verification"}
            />
            <SignatureCard
              title="Penanggung Jawab"
              signature={request.supervisor_signature}
              name={supervisorName ?? (settings?.official_name ?? "-")}
              nip={supervisor?.nip ?? (settings?.official_nip ?? "")}
              pending={!request.supervisor_signature && ["pending_verification", "verified"].includes(request.status)}
            />
          </div>
        </div>
      )}

      {/* ── INFO: Status menunggu (non-privileged) ── */}
      {!isOperator && !isKasubbag && (
        <>
          {request.status === "pending_verification" && (
            <InfoPanel
              color="yellow"
              icon={<Clock size={20} className="text-yellow-600" />}
              title="Menunggu Verifikasi Operator"
              desc="Permintaan Anda sedang dalam antrean verifikasi."
            />
          )}
          {request.status === "verified" && (
            <InfoPanel
              color="blue"
              icon={<ClipboardCheck size={20} className="text-blue-600" />}
              title="Sudah Diverifikasi — Menunggu Persetujuan Kasubbag"
              desc={`Operator ${verifierName ? `(${verifierName}) ` : ""}telah memverifikasi permintaan Anda.`}
            />
          )}
          {request.status === "approved" && (
            <InfoPanel
              color="green"
              icon={<CheckCircle size={20} className="text-green-600" />}
              title="Permintaan Disetujui"
              desc="Kasubbag telah menyetujui permintaan Anda."
            />
          )}
          {request.status === "rejected" && (
            <InfoPanel
              color="red"
              icon={<XCircle size={20} className="text-red-600" />}
              title="Permintaan Ditolak"
              desc={request.rejection_reason ? `Alasan: ${request.rejection_reason}` : "Silakan ajukan permintaan baru."}
            />
          )}
          {request.status === "revision_requested" && (
            <InfoPanel
              color="orange"
              icon={<Edit size={20} className="text-orange-600" />}
              title="Permintaan Perlu Direvisi"
              desc="Silakan edit permintaan sesuai catatan revisi, lalu simpan ulang."
            />
          )}
        </>
      )}

      {/* ── INFO Kasubbag: masih pending, belum bisa action ── */}
      {isKasubbag && !isOperator && request.status === "pending_verification" && (
        <InfoPanel
          color="amber"
          icon={<Clock size={20} className="text-amber-600" />}
          title="Menunggu Verifikasi Operator"
          desc="Permintaan ini belum diverifikasi Operator. Setelah diverifikasi, Anda dapat memberikan persetujuan."
        />
      )}

      {/* ── AKSI OPERATOR: Verifikasi ── */}
      {canVerify && (
        <div className="rounded-2xl border border-blue-200 bg-blue-50 p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600">
              <ClipboardCheck size={20} className="text-white" />
            </div>
            <div>
              <h2 className="font-bold text-slate-800">Verifikasi Operator</h2>
              <p className="text-xs text-slate-500">Periksa daftar barang, lalu teruskan ke Kasubbag.</p>
            </div>
          </div>
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Catatan Verifikasi <span className="font-normal text-slate-400">(opsional)</span>
            </label>
            <textarea
              value={verificationNotes}
              onChange={e => setVerificationNotes(e.target.value)}
              rows={3}
              placeholder="Catatan pemeriksaan untuk Kasubbag..."
              className="w-full resize-none rounded-xl border-2 border-slate-200 px-4 py-3 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleRequestRevision}
              disabled={processing}
              className="flex items-center gap-2 rounded-xl bg-orange-500 px-6 py-3 font-bold text-white hover:bg-orange-600 disabled:opacity-50 transition-all"
            >
              {processing
                ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                : <Edit size={18} />}
              Minta Revisi
            </button>
            <button
              onClick={handleVerify}
              disabled={processing}
              className="flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 font-bold text-white hover:bg-blue-700 disabled:opacity-50 transition-all"
            >
              {processing
                ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                : <ClipboardCheck size={18} />}
              Verifikasi & Teruskan ke Kasubbag
            </button>
          </div>
        </div>
      )}

      {/* ── AKSI KASUBBAG: Setujui / Tolak ── */}
      {canDecide && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600">
              <ShieldCheck size={20} className="text-white" />
            </div>
            <div>
              <h2 className="font-bold text-slate-800">Persetujuan Kasubbag</h2>
              <p className="text-xs text-slate-500">
                Permintaan sudah diverifikasi Operator dan menunggu keputusan Anda.
              </p>
            </div>
          </div>

          {/* Catatan verifikasi operator */}
          {request.verification_notes && (
            <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
              <p className="mb-1 text-xs font-bold uppercase tracking-wide text-blue-700">
                Catatan Operator{verifierName ? ` (${verifierName})` : ""}
              </p>
              <p className="text-sm text-blue-800">{request.verification_notes}</p>
            </div>
          )}

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Catatan Persetujuan <span className="font-normal text-slate-400">(opsional)</span>
            </label>
            <textarea
              value={approvalNotes}
              onChange={e => setApprovalNotes(e.target.value)}
              rows={2}
              placeholder="Catatan persetujuan..."
              className="w-full resize-none rounded-xl border-2 border-slate-200 px-4 py-3 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Alasan Penolakan <span className="text-xs text-red-500">(wajib diisi jika menolak)</span>
            </label>
            <textarea
              value={rejectionReason}
              onChange={e => setRejectionReason(e.target.value)}
              rows={2}
              placeholder="Isi alasan jika permintaan akan ditolak..."
              className="w-full resize-none rounded-xl border-2 border-slate-200 px-4 py-3 text-sm focus:border-red-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleReject}
              disabled={processing}
              className="flex items-center gap-2 rounded-xl bg-red-600 px-6 py-3 font-bold text-white hover:bg-red-700 disabled:opacity-50 transition-all"
            >
              {processing
                ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                : <XCircle size={18} />}
              Tolak
            </button>
            <button
              onClick={handleRequestRevision}
              disabled={processing}
              className="flex items-center gap-2 rounded-xl bg-orange-500 px-6 py-3 font-bold text-white hover:bg-orange-600 disabled:opacity-50 transition-all"
            >
              {processing
                ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                : <Edit size={18} />}
              Minta Revisi
            </button>
            <button
              onClick={handleApprove}
              disabled={processing}
              className="flex items-center gap-2 rounded-xl bg-green-600 px-6 py-3 font-bold text-white hover:bg-green-700 disabled:opacity-50 transition-all"
            >
              {processing
                ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                : <CheckCircle size={18} />}
              Setujui
            </button>
          </div>
        </div>
      )}

      {/* ── Hasil final (approved / rejected — read only) ── */}
      {(request.status === "approved" || request.status === "rejected") && (isOperator || isKasubbag) && (
        <div className={`rounded-2xl border p-6 space-y-3 ${
          request.status === "approved" ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200"
        }`}>
          <div className="flex items-center gap-2">
            {request.status === "approved"
              ? <CheckCircle size={20} className="text-green-600" />
              : <XCircle size={20} className="text-red-600" />}
            <h2 className="font-bold text-slate-800">
              {request.status === "approved" ? "Permintaan Disetujui" : "Permintaan Ditolak"}
            </h2>
          </div>
          {request.approval_notes && (
            <div>
              <p className="mb-1 text-xs font-bold uppercase text-slate-500">
                Kasubbag{supervisorName ? ` (${supervisorName})` : ""}
              </p>
              <p className="text-sm text-slate-700">{request.approval_notes}</p>
            </div>
          )}
          {request.approval_date && (
            <p className="text-xs text-slate-400">{formatDate(request.approval_date)}</p>
          )}
        </div>
      )}
    </div>
  );
}

// ── Helper components ────────────────────────────────────────────────────────

function InfoPanel({
  color,
  icon,
  title,
  desc,
}: {
  color: "yellow" | "blue" | "green" | "red" | "orange" | "amber";
  icon: React.ReactNode;
  title: string;
  desc: string;
}) {
  const bg: Record<string, string> = {
    yellow: "bg-yellow-50 border-yellow-200",
    blue:   "bg-blue-50 border-blue-200",
    green:  "bg-green-50 border-green-200",
    red:    "bg-red-50 border-red-200",
    orange: "bg-orange-50 border-orange-200",
    amber:  "bg-amber-50 border-amber-200",
  };
  const iconBg: Record<string, string> = {
    yellow: "bg-yellow-100",
    blue:   "bg-blue-100",
    green:  "bg-green-100",
    red:    "bg-red-100",
    orange: "bg-orange-100",
    amber:  "bg-amber-100",
  };
  return (
    <div className={`flex items-start gap-4 rounded-2xl border p-5 ${bg[color]}`}>
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconBg[color]}`}>
        {icon}
      </div>
      <div>
        <p className="font-bold text-slate-800">{title}</p>
        <p className="mt-0.5 text-sm text-slate-600">{desc}</p>
      </div>
    </div>
  );
}

function SignatureCard({
  title,
  signature,
  name,
  nip,
  pending,
}: {
  title: string;
  signature: string | null | undefined;
  name: string;
  nip: string;
  pending?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 text-center">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{title}</p>
      <div className="flex h-14 items-center justify-center rounded-lg bg-slate-50">
        {signature ? (
          <img src={signature} alt={`TTD ${title}`} className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="text-[10px] italic text-slate-300">
            {pending ? "Menunggu..." : "-"}
          </span>
        )}
      </div>
      <div className="border-t border-slate-100 pt-2">
        <p className="text-xs font-semibold leading-tight text-slate-700">{name}</p>
        {nip && <p className="font-mono text-[10px] text-slate-400">{nip}</p>}
      </div>
    </div>
  );
}
