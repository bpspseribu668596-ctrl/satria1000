import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { db, type ATKRequest, type ATKRequestItem, type User } from "../lib/db";
import { useAuth } from "../context/AuthContext";
import { useDialog } from "../hooks/useDialog";
import Dialog from "../components/Dialog";
import {
  ShieldCheck,
  Clock,
  CheckCircle,
  XCircle,
  ClipboardCheck,
  PackageSearch,
  Edit,
} from "lucide-react";

interface ProcurementRow extends ATKRequest {
  requester_name: string;
  item_count: number;
  items: ATKRequestItem[];
}

export default function Approval() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { dialogState, closeDialog } = useDialog();

  // Hanya Kasubbag (dan admin) yang bisa memberi keputusan akhir.
  // Operator hanya dapat memantau antrian (read-only).
  const canDecide = user?.role?.some(r => ["kasubbag", "admin"].includes(r)) ?? false;

  const [requests, setRequests] = useState<ProcurementRow[]>([]);
  const [loading, setLoading] = useState(true);

  const waitFilter = canDecide ? "verified" : "pending";
  const waitLabel = canDecide ? "Menunggu Keputusan" : "Menunggu Pemeriksaan";

  const [filter, setFilter] = useState<
    "verified" | "pending" | "all" | "approved" | "rejected" | "revision"
  >(canDecide ? "verified" : "pending");

  const loadData = async () => {
    try {
      const [allRequests, users, atkItems] = await Promise.all([
        db.atk_requests.orderBy("created_at").reverse().toArray(),
        db.users.toArray(),
        db.atk_request_items.toArray(),
      ]);

      const userMap = new Map<number, User>();
      users.forEach((u: User) => {
        if (u.id) userMap.set(u.id, u);
      });

      const withDetails: ProcurementRow[] = allRequests.map((req: ATKRequest) => {
        const items = atkItems.filter(
          (it: ATKRequestItem) => it.request_id === req.id
        );
        return {
          ...req,
          requester_name: userMap.get(req.requester_id)?.name || "Unknown",
          item_count: items.length,
          items,
        };
      });
      setRequests(withDetails);
    } catch (err) {
      console.error("Gagal memuat data persetujuan pengadaan:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredRequests = requests.filter((r) => {
    if (filter === "all") return true;
    return r.status === filter;
  });

  const pendingCount = requests.filter(r => r.status === waitFilter).length;

  const statusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-yellow-100 text-yellow-700 rounded-lg text-xs font-semibold">
            <Clock size={12} /> Menunggu Pemeriksaan Operator
          </span>
        );
      case "verified":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-blue-100 text-blue-700 rounded-lg text-xs font-semibold">
            <ClipboardCheck size={12} /> Menunggu Keputusan Kasubbag
          </span>
        );
      case "approved":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded-lg text-xs font-semibold">
            <CheckCircle size={12} /> Disetujui
          </span>
        );
      case "rejected":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-red-100 text-red-700 rounded-lg text-xs font-semibold">
            <XCircle size={12} /> Ditolak
          </span>
        );
      case "revision":
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-orange-100 text-orange-700 rounded-lg text-xs font-semibold">
            <Edit size={12} /> Perlu Revisi
          </span>
        );
      default:
        return (
          <span className="px-2 py-1 bg-slate-100 text-slate-600 rounded-lg text-xs font-semibold">
            {status}
          </span>
        );
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Dialog state={dialogState} onClose={closeDialog} />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Verifikasi Pengadaan ATK</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Permohonan pengadaan barang baru yang sudah diperiksa Operator dan menunggu keputusan akhir Kasubbag
          </p>
        </div>
        {canDecide ? (
          pendingCount > 0 && (
            <div className="flex items-center gap-2 px-4 py-2 bg-blue-50 border border-blue-200 rounded-xl">
              <ShieldCheck size={18} className="text-blue-600" />
              <span className="text-sm font-bold text-blue-700">
                {pendingCount} menunggu keputusan
              </span>
            </div>
          )
        ) : (
          <div className="flex items-center gap-2 px-4 py-2.5 bg-slate-100 border border-slate-200 rounded-xl">
            <ClipboardCheck size={18} className="text-slate-500" />
            <span className="text-xs font-semibold text-slate-500">
              {pendingCount > 0
                ? `${pendingCount} permohonan menunggu pemeriksaan Anda`
                : "Tidak ada permohonan yang menunggu pemeriksaan Anda"}
            </span>
          </div>
        )}
      </div>

      {/* Filter Tab Status */}
      <div className="flex gap-2 flex-wrap">
        {[
          { key: waitFilter, label: waitLabel },
          { key: "all",      label: "Semua" },
          { key: "approved", label: "Disetujui" },
          { key: "rejected", label: "Ditolak" },
        ].map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setFilter(key as typeof filter)}
            className={`px-4 py-2 rounded-lg font-semibold text-sm transition-colors ${
              filter === key
                ? "bg-blue-600 text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            {label}
            <span className={`ml-1.5 text-xs font-bold px-1.5 py-0.5 rounded-full ${
              filter === key ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
            }`}>
              {key === "all"
                ? requests.length
                : requests.filter(r => r.status === key).length}
            </span>
          </button>
        ))}
      </div>

      {/* List */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {filteredRequests.length === 0 ? (
          <div className="py-16 text-center">
            <PackageSearch size={48} className="mx-auto text-slate-300 mb-4" />
            <p className="text-slate-500 font-medium">
              {filter === waitFilter
                ? `Tidak ada permohonan yang ${canDecide ? "menunggu keputusan" : "menunggu pemeriksaan Anda"}`
                : "Tidak ada permohonan"}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600">No. Dokumen</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600">Pemohon</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600">Tanggal</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-slate-600">Jumlah Item</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-slate-600">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRequests.map((req) => (
                  <tr
                    key={req.id}
                    onClick={() => navigate(`/app/atk-requests/${req.id}`)}
                    className={`cursor-pointer transition-colors hover:bg-blue-50 ${
                      req.status === waitFilter ? "bg-blue-50/30" : ""
                    }`}
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800 text-sm">{req.document_number}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-sm font-medium text-slate-800">{req.requester_name}</div>
                      {req.fungsi_bagian && (
                        <div className="text-xs text-slate-400">{req.fungsi_bagian}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">
                      {new Date(req.created_at).toLocaleDateString("id-ID", {
                        day: "2-digit", month: "short", year: "numeric"
                      })}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600 text-right">
                      {req.item_count} item
                    </td>
                    <td className="px-4 py-3 text-center">
                      {statusBadge(req.status)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Info panel sesuai peran */}
      {canDecide ? (
        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 flex items-start gap-3">
          <ShieldCheck size={20} className="text-indigo-600 shrink-0 mt-0.5" />
          <div className="text-sm text-indigo-800">
            <strong>Alur Keputusan Akhir:</strong> Klik baris permohonan untuk membuka detail, periksa
            hasil pemeriksaan Operator, lalu berikan keputusan <strong>Setujui</strong> atau
            <strong> Tolak</strong>. Permohonan yang disetujui akan otomatis masuk ke Master ATK.
          </div>
        </div>
      ) : (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-start gap-3">
          <ClipboardCheck size={20} className="text-slate-500 shrink-0 mt-0.5" />
          <div className="text-sm text-slate-600">
            <strong>Antrian Pemeriksaan Operator:</strong> Klik baris permohonan untuk membuka
            detail, periksa daftar barang, beri estimasi tanggal barang tersedia bila perlu,
            lalu <strong>teruskan ke Kasubbag</strong>. Keputusan akhir dilakukan oleh Kasubbag.
          </div>
        </div>
      )}
    </div>
  );
}
