import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { db, type ATKRequest, type ATKRequestItem, type Settings } from "../lib/db";
import {
  X,
  FileText,
  CheckCircle,
  XCircle,
  Clock,
  Edit,
  ClipboardCheck,
  ShieldCheck,
  ExternalLink,
  Link as LinkIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface RequestWithItems extends ATKRequest {
  items: ATKRequestItem[];
  requester_name: string;
  operator_name?: string;
  reviewer_name?: string;
}

type StatusVariant = "default" | "secondary" | "destructive" | "outline" | "success" | "warning" | "info" | "danger";

const statusConfig: Record<
  string,
  { label: string; icon: React.ElementType; variant: StatusVariant }
> = {
  pending:  { label: "Menunggu Pemeriksaan",                icon: Clock,         variant: "warning" },
  revision: { label: "Perlu Revisi",                        icon: Edit,          variant: "warning" },
  verified: { label: "Sudah Diperiksa — Menunggu Kasubbag", icon: ClipboardCheck,variant: "info"    },
  approved: { label: "Disetujui",                           icon: CheckCircle,   variant: "success" },
  rejected: { label: "Ditolak",                             icon: XCircle,       variant: "danger"  },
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

export default function ATKRequestDetailSheet({ requestId, onClose }: Props) {
  const [request, setRequest] = useState<RequestWithItems | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (requestId === null) {
      setRequest(null);
      return;
    }
    setLoading(true);
    Promise.all([
      db.atk_requests.get(requestId),
      db.atk_request_items.where("request_id").equals(requestId).toArray(),
      db.settings.get(1),
    ])
      .then(async ([req, items, sett]) => {
        if (!req) { setRequest(null); return; }
        const [requester, operatorUser, reviewerUser] = await Promise.all([
          db.users.get(req.requester_id),
          req.operator_id ? db.users.get(req.operator_id) : Promise.resolve(undefined),
          req.reviewed_by  ? db.users.get(req.reviewed_by)  : Promise.resolve(undefined),
        ]);
        setRequest({
          ...req,
          items,
          requester_name: requester?.name  ?? "Unknown",
          operator_name:  operatorUser?.name,
          reviewer_name:  reviewerUser?.name,
        });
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

  const handleOverlayClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) onClose();
  };

  if (!isOpen) return null;

  const cfg = request ? statusConfig[request.status] : null;
  const StatusIcon = cfg?.icon ?? Clock;

  const steps = [
    {
      label: "Diajukan",
      sub: request?.requester_name ?? "-",
      done: true,
      color: "bg-green-500",
    },
    {
      label: "Diperiksa Operator",
      sub: request?.operator_name ?? (request?.status === "pending" ? "Menunggu..." : "-"),
      done: ["verified", "approved", "rejected"].includes(request?.status ?? ""),
      color: "bg-blue-500",
    },
    {
      label: "Keputusan Kasubbag",
      sub: request?.reviewer_name ?? (request?.status === "verified" ? "Menunggu..." : "-"),
      done: ["approved", "rejected"].includes(request?.status ?? ""),
      color: request?.status === "rejected" ? "bg-red-500" : "bg-green-500",
    },
  ];

  return createPortal(
    <>
      {/* Overlay dirender langsung di body agar tidak terpotong parent */}
      <div
        className="fixed inset-0 h-dvh w-screen bg-black/40 backdrop-blur-sm z-[100] transition-opacity duration-300"
        onClick={handleOverlayClick}
      />

      {/* Sheet */}
      <div className="fixed inset-y-0 right-0 z-[101] flex h-dvh max-h-dvh w-full min-h-0 max-w-2xl flex-col overflow-hidden bg-white shadow-2xl">

        {/* ── Header ── */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b bg-gradient-to-r from-indigo-600 via-indigo-700 to-purple-600 text-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 bg-white/20 rounded-xl flex items-center justify-center shrink-0">
              <FileText size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-indigo-200 font-medium">Detail Permohonan Pengadaan ATK</p>
              <p className="font-bold text-sm truncate">
                {request?.document_number ?? (loading ? "Memuat..." : `Permohonan #${requestId}`)}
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
              {request && (
                <Badge variant={cfg?.variant ?? "outline"} className="gap-1.5 px-3.5 py-1.5 text-sm">
                  <StatusIcon size={15} />
                  {cfg?.label ?? request.status}
                </Badge>
              )}

              {/* Alur progress */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4">Alur Permohonan</p>
                <div className="flex items-center gap-2">
                  {steps.map((step, i) => (
                    <>
                      <div key={`step-${i}`} className="flex items-center gap-2 shrink-0">
                        <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${step.done ? step.color : "bg-slate-200"}`}>
                          {step.done
                            ? <CheckCircle size={14} className="text-white" />
                            : <Clock size={14} className="text-slate-400" />
                          }
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-700 leading-tight">{step.label}</p>
                          <p className="text-[10px] text-slate-400 leading-tight">{step.sub}</p>
                        </div>
                      </div>
                      {i < steps.length - 1 && (
                        <div key={`line-${i}`} className={`flex-1 h-1 rounded-full mx-1 ${steps[i + 1].done ? "bg-blue-300" : "bg-slate-200"}`} />
                      )}
                    </>
                  ))}
                </div>
              </div>

              {/* Info grid */}
              <div className="grid grid-cols-2 gap-3">
                <InfoCard label="Pemohon"      value={request.requester_name} />
                <InfoCard label="Fungsi / Bagian" value={request.fungsi_bagian || "-"} />
                <InfoCard label="Tanggal Ajuan"   value={formatDate(request.created_at)} />
                {request.estimated_ready_date && (
                  <InfoCard label="Estimasi Tersedia" value={formatDate(request.estimated_ready_date)} highlight />
                )}
              </div>

              {/* Alasan */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1.5">Alasan Permohonan</p>
                <p className="text-sm text-slate-700 leading-relaxed">{request.reason}</p>
              </div>

              {/* Referensi ditampilkan sebagai teks biasa, tanpa navigasi */}
              {request.reference_link && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-2">Referensi</p>
                  <div className="flex flex-col gap-1.5">
                    {request.reference_link.split("\\n").filter(Boolean).map((link, i) => (
                      <p key={i} className="text-sm text-slate-600 break-all">{link}</p>
                    ))}
                  </div>
                </div>
              )}

              {/* Catatan revisi */}
              {request.status === "revision" && request.revision_notes && (
                <div className="p-3 bg-orange-50 border border-orange-200 rounded-xl text-sm">
                  <span className="font-semibold text-orange-700">Catatan Revisi: </span>
                  <span className="text-orange-600 italic">"{request.revision_notes}"</span>
                </div>
              )}

              {/* Catatan operator */}
              {request.operator_notes && (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-sm">
                  <p className="font-semibold text-blue-700 mb-0.5">Catatan Operator ({request.operator_name}):</p>
                  <p className="text-blue-600 italic">"{request.operator_notes}"</p>
                </div>
              )}

              {/* Catatan kasubbag */}
              {request.review_notes && (
                <div className={`p-3 rounded-xl text-sm border ${request.status === "rejected" ? "bg-red-50 border-red-200" : "bg-green-50 border-green-200"}`}>
                  <p className={`font-semibold mb-0.5 ${request.status === "rejected" ? "text-red-700" : "text-green-700"}`}>
                    Catatan Kasubbag ({request.reviewer_name}):
                  </p>
                  <p className={`italic ${request.status === "rejected" ? "text-red-600" : "text-green-600"}`}>"{request.review_notes}"</p>
                  {request.reviewed_at && (
                    <p className="text-[10px] text-slate-400 mt-1 not-italic">
                      {new Date(request.reviewed_at).toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" })}
                    </p>
                  )}
                </div>
              )}

              {/* Tabel item */}
              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-2">
                  Daftar Item ({request.items.length})
                </h3>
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
                      {request.items.map((item, i) => (
                        <tr key={item.id ?? i} className={i % 2 === 0 ? "bg-white" : "bg-slate-50/50"}>
                          <td className="px-3 py-2.5 text-center text-slate-400 font-medium">{i + 1}</td>
                          <td className="px-3 py-2.5 text-slate-800 font-medium">
                            {item.final_item_name || item.item_name}
                            {item.final_item_name && item.final_item_name !== item.item_name && (
                              <span className="ml-1.5 text-[10px] text-slate-400 line-through">{item.item_name}</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center font-bold text-indigo-600">{item.quantity}</td>
                          <td className="px-3 py-2.5 text-slate-500">{item.unit}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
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

function InfoCard({
  label,
  value,
  highlight,
  className,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  className?: string;
}) {
  return (
    <div className={`bg-slate-50 border border-slate-200 rounded-xl p-3 ${className ?? ""}`}>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">{label}</p>
      <p className={`font-semibold text-sm ${highlight ? "text-indigo-700" : "text-slate-800"}`}>{value}</p>
    </div>
  );
}
