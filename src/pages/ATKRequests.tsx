/* eslint-disable react-hooks/exhaustive-deps */
import { useState, useEffect } from "react";
import { db, type ATKRequest, type ATKRequestItem } from "../lib/db";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import {
  FileText,
  Plus,
  ArrowUpRight,
  Clock,
  CheckCircle,
  XCircle,
  ClipboardCheck,
  Edit,
  Trash2,
} from "lucide-react";
import { useDialog } from "../hooks/useDialog";
import Dialog from "../components/Dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import ATKRequestDetailSheet from "../components/ATKRequestDetailSheet";

interface RequestWithItems extends ATKRequest {
  items: ATKRequestItem[];
  requester_name: string;
}

type StatusVariant = "default" | "secondary" | "destructive" | "outline" | "success" | "warning" | "info" | "danger";

const statusConfig: Record<string, { label: string; variant: StatusVariant; icon: React.ElementType }> = {
  pending:  { label: "Menunggu Pemeriksaan",          variant: "warning",     icon: Clock          },
  revision: { label: "Perlu Revisi",                  variant: "warning",     icon: Edit           },
  verified: { label: "Menunggu Kasubbag",             variant: "info",        icon: ClipboardCheck },
  approved: { label: "Disetujui",                     variant: "success",     icon: CheckCircle    },
  rejected: { label: "Ditolak",                       variant: "danger",      icon: XCircle        },
};

function formatDate(value?: string | null) {
  if (!value) return "-";
  const d = new Date(value);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}

export default function ATKRequests() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { dialogState, closeDialog, alert, confirm } = useDialog();
  const [requests, setRequests] = useState<RequestWithItems[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const loadRequests = async () => {
    try {
      let requestData: ATKRequest[];
      if (user?.role?.includes("admin")) {
        requestData = await db.atk_requests.orderBy("created_at").reverse().toArray();
      } else {
        requestData = await db.atk_requests.where("requester_id").equals(user?.id || 0).toArray();
        requestData.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      }

      const withDetails = await Promise.all(
        requestData.map(async (request: ATKRequest) => {
          const items = await db.atk_request_items.where("request_id").equals(request.id!).toArray();
          const requester = await db.users.get(request.requester_id);
          return { ...request, items, requester_name: requester?.name || "Unknown" };
        }),
      );

      setRequests(withDetails);
    } catch (err) {
      console.error("Gagal memuat permohonan pengadaan:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadRequests(); }, []);

  const handleDelete = async (e: React.MouseEvent, request: RequestWithItems) => {
    e.stopPropagation();
    const ok = await confirm(`Yakin ingin menghapus ${request.document_number}?`, { destructive: true, confirmLabel: "Ya, Hapus" });
    if (!ok) return;
    try {
      await db.atk_request_items.where("request_id").equals(request.id!).delete();
      await db.atk_requests.delete(request.id!);
      loadRequests();
    } catch (err) {
      await alert("Gagal menghapus: " + (err as Error).message);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="flex-1 space-y-4 p-4 md:p-5">
      <Dialog state={dialogState} onClose={closeDialog} />

      {/* Page heading */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">
            {user?.role?.includes("admin") ? "Semua Permohonan Pengadaan ATK" : "Permohonan Pengadaan ATK Saya"}
          </h1>
          <p className="text-sm text-muted-foreground">
            Daftar permohonan pengadaan barang ATK baru.
          </p>
        </div>
        <Button onClick={() => navigate("/app/atk-requests/new")}>
          <Plus className="mr-2 h-4 w-4" />
          Buat Permohonan
        </Button>
      </div>

      {/* List */}
      <Card className="flex flex-col">
        <CardHeader>
          <CardTitle>Riwayat Permohonan</CardTitle>
          <CardDescription>Klik baris untuk melihat detail permohonan.</CardDescription>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {requests.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="mb-3 rounded-full bg-muted p-3">
                <FileText className="h-5 w-5 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium">Belum ada permohonan</p>
              <p className="mt-1 text-xs text-muted-foreground mb-4">
                Permohonan pengadaan ATK yang Anda buat akan ditampilkan di sini.
              </p>
              <Button variant="outline" size="sm" onClick={() => navigate("/app/atk-requests/new")}>
                Buat permohonan pertama
              </Button>
            </div>
          ) : (
            <div className="overflow-auto max-h-[60vh]">
            {requests.map((req, index) => {
              const config = statusConfig[req.status];
              const canDelete = req.status === "pending" &&
                (req.requester_id === user?.id || user?.role?.includes("admin"));
              return (
                <div key={req.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(req.id!)}
                    className="w-full flex items-center justify-between gap-3 px-6 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                        <FileText className="h-4 w-4 text-muted-foreground" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <p className="truncate text-sm font-medium">
                          {req.document_number || `Permohonan #${req.id}`}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {req.items.length} item · {formatDate(req.created_at)}
                          {user?.role?.includes("admin") && ` · ${req.requester_name}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant={config?.variant ?? "outline"} className="gap-1">
                        {config?.label ?? req.status}
                      </Badge>
                      {canDelete ? (
                        <button
                          type="button"
                          onClick={(e) => handleDelete(e, req)}
                          className="p-1 rounded hover:bg-destructive/10 text-destructive transition-colors"
                          title="Hapus"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ) : (
                        <ArrowUpRight className="hidden h-4 w-4 text-muted-foreground sm:block" />
                      )}
                    </div>
                  </button>
                  {index < requests.length - 1 && <Separator />}
                </div>
              );
            })}
            </div>
          )}
        </CardContent>
      </Card>

      <ATKRequestDetailSheet
        requestId={selectedId}
        onClose={() => setSelectedId(null)}
      />
    </div>
  );
}
