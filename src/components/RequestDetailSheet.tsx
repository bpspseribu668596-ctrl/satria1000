import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { db, type Request, type User, type Settings } from "../lib/db";
import { X, FileText, CheckCircle, XCircle, Clock, Edit } from "lucide-react";

type StatusVariant = "default" | "secondary" | "destructive" | "outline";

const statusConfig: Record<string, { label: string; variant: StatusVariant; color: string }> = {
  pending_verification: { label: "Menunggu Verifikasi", variant: "outline",     color: "bg-yellow-50 text-yellow-700 border-yellow-200" },
  verified:             { label: "Terverifikasi",        variant: "secondary",   color: "bg-blue-50 text-blue-700 border-blue-200"       },
  approved:             { label: "Disetujui",            variant: "default",     color: "bg-green-50 text-green-700 border-green-200"    },
  rejected:             { label: "Ditolak",              variant: "destructive", color: "bg-red-50 text-red-700 border-red-200"          },
  revision_requested:   { label: "Perlu Revisi",         variant: "outline",     color: "bg-orange-50 text-orange-700 border-orange-200" },
  diserahkan:           { label: "Diserahkan",           variant: "secondary",   color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
};

function formatDate(value?: string | null) {
  if (!value) return "-";
  const d = new Date(value);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
}

interface Props {
  requestId: number | null;
  onClose: () => void;
}

export default function RequestDetailSheet({ requestId, onClose }: Props) {
  const [request, setRequest] = useState<Request | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (requestId === null) {
      setRequest(null);
      return;
    }
    setLoading(true);
    Promise.all([
      db.requests.get(requestId),
      db.users.toArray(),
      db.settings.get(1),
    ])
      .then(([req, usrs, sett]) => {
        setRequest(req ?? null);
        setUsers(usrs);
        setSettings(sett ?? null);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [requestId]);

  const isOpen = requestId !== null;

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  const getUser = (id: number | null) => {
    if (!id) return null;
    return users.find((u) => u.id === id) ?? null;
  };

  const getVerifierDisplay = () => {
    if (!request) return null;
    if (request.verification_notes) {
      const m = request.verification_notes.match(/^(.+?) \((.+?)\)/);
      if (m) return { name: m[1], nip: m[2] };
    }
    const v = getUser(request.verifier_id);
    return v ? { name: v.name, nip: v.nip } : null;
  };

  const getApproverDisplay = () => {
    if (!request) return null;
    if (request.approval_notes) {
      const m = request.approval_notes.match(/^(.+?) \((.+?)\)/);
      if (m) return { name: m[1], nip: m[2] };
    }
    const s = getUser(request.supervisor_id);
    return s ? { name: s.name, nip: s.nip } : null;
  };

  // Tutup sheet saat klik overlay
  const handleOverlayClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) onClose();
  };

  if (!isOpen) return null;

  const cfg = request ? statusConfig[request.status] : null;
  const requester = request ? getUser(request.requester_id) : null;
  const verifierDisplay = getVerifierDisplay();
  const approverDisplay = getApproverDisplay();

  return createPortal(
    <>
      {/* Overlay: dirender langsung di body agar tidak terpotong parent */}
      <div
        className="fixed inset-0 h-dvh w-screen bg-black/40 backdrop-blur-sm z-[100] transition-opacity duration-300"
        onClick={handleOverlayClick}
      />

      {/* Sheet panel — slide dari kanan */}
      <div className="fixed inset-y-0 right-0 z-[101] flex h-dvh max-h-dvh w-full min-h-0 max-w-2xl flex-col overflow-hidden bg-white shadow-2xl">

        {/* ── Header ── */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b bg-gradient-to-r from-blue-600 via-blue-700 to-cyan-600 text-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 bg-white/20 rounded-xl flex items-center justify-center shrink-0">
              <FileText size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-blue-200 font-medium">Detail Permintaan</p>
              <p className="font-bold text-sm truncate">
                {request?.document_number || (loading ? "Memuat..." : `Permintaan #${requestId}`)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/20 transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* ── Body ── */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {loading && (
            <div className="flex items-center justify-center h-64">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          )}

          {!loading && !request && (
            <div className="flex flex-col items-center justify-center h-64 text-muted-foreground gap-2">
              <FileText size={32} className="opacity-30" />
              <p className="text-sm">Data tidak ditemukan</p>
            </div>
          )}

          {!loading && request && (
            <div className="p-5 space-y-5">

              {/* Status badge */}
              <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold border ${cfg?.color ?? "bg-muted text-muted-foreground"}`}>
                {request.status === "approved"   && <CheckCircle size={16} />}
                {request.status === "rejected"   && <XCircle size={16} />}
                {request.status === "diserahkan" && <CheckCircle size={16} />}
                {["pending_verification", "verified"].includes(request.status) && <Clock size={16} />}
                {request.status === "revision_requested" && <Edit size={16} />}
                {cfg?.label ?? request.status}
              </div>

              {/* Info grid */}
              <div className="grid grid-cols-2 gap-3">
                <InfoCard label="Pemohon" value={requester?.name ?? "-"} sub={requester?.nip ? `NIP. ${requester.nip}` : ""} />
                <InfoCard label="Fungsi / Bagian" value={request.fungsi_bagian || requester?.bagian || "-"} />
                <InfoCard label="Tanggal Dokumen" value={formatDate(request.document_date || request.submission_date)} />
                <InfoCard label="Tanggal Buku (SAKTI)" value={formatDate(request.book_date || request.submission_date)} highlight />
                <InfoCard label="Lokasi Pengajuan" value={request.submission_location || "-"} className="col-span-2" />
              </div>

              {/* Alasan penolakan */}
              {request.status === "rejected" && request.rejection_reason && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm">
                  <span className="font-semibold text-red-700">Alasan Penolakan: </span>
                  <span className="text-red-600">{request.rejection_reason}</span>
                </div>
              )}

              {/* Catatan revisi */}
              {request.status === "revision_requested" && request.verification_notes && (
                <div className="p-3 bg-orange-50 border border-orange-200 rounded-xl text-sm">
                  <span className="font-semibold text-orange-700">Catatan Revisi: </span>
                  <span className="text-orange-600 italic">"{request.verification_notes}"</span>
                </div>
              )}

              {/* Tabel barang */}
              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-2">Daftar Barang yang Diminta</h3>
                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        <th className="px-3 py-2.5 text-left text-xs font-semibold text-slate-500 uppercase w-10">No</th>
                        <th className="px-3 py-2.5 text-left text-xs font-semibold text-slate-500 uppercase">Nama Barang</th>
                        <th className="px-3 py-2.5 text-center text-xs font-semibold text-slate-500 uppercase w-20">Jml</th>
                        <th className="px-3 py-2.5 text-left text-xs font-semibold text-slate-500 uppercase w-20">Satuan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(request.items ?? []).map((item, i) => (
                        <tr key={i} className={i % 2 === 0 ? "bg-white" : "bg-slate-50/50"}>
                          <td className="px-3 py-2.5 text-center text-slate-400 font-medium">{i + 1}</td>
                          <td className="px-3 py-2.5 text-slate-800 font-medium">{item.name}</td>
                          <td className="px-3 py-2.5 text-center font-bold text-blue-600">{item.quantity}</td>
                          <td className="px-3 py-2.5 text-slate-500">{item.unit}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Tanda tangan */}
              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-3">Tanda Tangan</h3>
                <div className="grid grid-cols-3 gap-3">
                  <SignatureCard
                    title="Pemohon"
                    signature={request.requester_signature}
                    name={
                      (() => {
                        if (request.requester_notes) {
                          const m = request.requester_notes.match(/^(.+?)(?: \((.+?)\))?$/);
                          return m ? m[1] : request.requester_notes;
                        }
                        return requester?.name ?? "-";
                      })()
                    }
                    nip={
                      (() => {
                        if (request.requester_notes) {
                          const m = request.requester_notes.match(/^.+? \((.+?)\)$/);
                          return m ? m[1] : (requester?.nip ?? "");
                        }
                        return requester?.nip ?? "";
                      })()
                    }
                  />
                  <SignatureCard
                    title="Verifikator"
                    signature={request.verifier_signature}
                    name={verifierDisplay?.name ?? (request.status === "pending_verification" ? "Menunggu" : "-")}
                    nip={verifierDisplay?.nip ?? ""}
                    pending={!request.verifier_signature && request.status === "pending_verification"}
                  />
                  <SignatureCard
                    title="Penanggung Jawab"
                    signature={request.supervisor_signature}
                    name={approverDisplay?.name ?? (settings?.official_name ?? "-")}
                    nip={approverDisplay?.nip ?? (settings?.official_nip ?? "")}
                    pending={!request.supervisor_signature && ["pending_verification", "verified"].includes(request.status)}
                  />
                </div>
              </div>



            </div>
          )}
        </div>

        {/* ── Footer ── */}
        {!loading && request && (
          <div className="shrink-0 border-t px-5 py-3 bg-slate-50">
            <p className="text-xs text-muted-foreground">
              Dibuat: {formatDate(request.created_at)} · Hanya tampilan
            </p>
          </div>
        )}
      </div>
    </>,
    document.body
  );
}

// ── Helper components ────────────────────────────────────────────────────────

function InfoCard({
  label,
  value,
  sub,
  highlight,
  className,
}: {
  label: string;
  value: string;
  sub?: string;
  highlight?: boolean;
  className?: string;
}) {
  return (
    <div className={`bg-slate-50 border border-slate-200 rounded-xl p-3 ${className ?? ""}`}>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">{label}</p>
      <p className={`font-semibold text-sm ${highlight ? "text-purple-700" : "text-slate-800"}`}>{value}</p>
      {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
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
    <div className="border border-slate-200 rounded-xl p-3 text-center flex flex-col gap-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{title}</p>
      <div className="h-14 flex items-center justify-center bg-slate-50 rounded-lg">
        {signature ? (
          <img src={signature} alt={`TTD ${title}`} className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="text-[10px] text-slate-300 italic">
            {pending ? "Menunggu..." : "-"}
          </span>
        )}
      </div>
      <div className="border-t border-slate-100 pt-2">
        <p className="text-xs font-semibold text-slate-700 leading-tight">{name}</p>
        {nip && <p className="text-[10px] text-slate-400 font-mono">{nip}</p>}
      </div>
    </div>
  );
}
