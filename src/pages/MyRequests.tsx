/* eslint-disable react-hooks/exhaustive-deps */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { db, type Request } from "../lib/db";
import { FileText, Plus, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import RequestDetailSheet from "../components/RequestDetailSheet";

type StatusVariant = "default" | "secondary" | "destructive" | "outline" | "success" | "warning" | "info" | "danger";

const statusConfig: Record<string, { label: string; variant: StatusVariant }> = {
  pending_verification: { label: "Menunggu Verifikasi", variant: "warning"  },
  verified:             { label: "Terverifikasi",        variant: "info"     },
  approved:             { label: "Disetujui",            variant: "success"  },
  rejected:             { label: "Ditolak",              variant: "danger"   },
  revision_requested:   { label: "Perlu Revisi",         variant: "warning"  },
  diserahkan:           { label: "Diserahkan",           variant: "success"  },
};

function formatDate(value?: string | null) {
  if (!value) return "-";
  const d = new Date(value);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}

export default function MyRequests() {
  const { user } = useAuth();
  const [requests, setRequests] = useState<Request[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const loadData = async () => {
    try {
      const all = await db.requests.where("requester_id").equals(user!.id).toArray();
      all.sort((a: { created_at: string | number | Date; }, b: { created_at: string | number | Date; }) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      setRequests(all || []);
    } catch (err) {
      console.error("Gagal memuat permintaan saya:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (user) loadData(); }, [user]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="flex-1 space-y-4 p-4 md:p-5">
      {/* Page heading */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">Permintaan ATK Saya</h1>
          <p className="text-sm text-muted-foreground">
            Daftar seluruh permintaan ATK yang telah Anda buat.
          </p>
        </div>
        <Button asChild>
          <Link to="/app/new-request">
            <Plus className="mr-2 h-4 w-4" />
            Buat Permintaan
          </Link>
        </Button>
      </div>

      {/* List */}
      <Card className="flex flex-col">
        <CardHeader>
          <CardTitle>Riwayat Permintaan</CardTitle>
          <CardDescription>Klik baris untuk melihat detail permintaan.</CardDescription>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {requests.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="mb-3 rounded-full bg-muted p-3">
                <FileText className="h-5 w-5 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium">Belum ada permintaan</p>
              <p className="mt-1 text-xs text-muted-foreground mb-4">
                Permintaan ATK yang Anda buat akan ditampilkan di sini.
              </p>
              <Button asChild variant="outline" size="sm">
                <Link to="/app/new-request">Buat permintaan pertama</Link>
              </Button>
            </div>
          ) : (
            requests.map((req, index) => {
              const config = statusConfig[req.status];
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
                          {req.document_number || `Permintaan #${req.id}`}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {req.items?.length ?? 0} item · Dok: {formatDate(req.document_date || req.submission_date)}
                          {req.book_date && ` · Buku: ${formatDate(req.book_date)}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant={config?.variant ?? "outline"}>
                        {config?.label ?? req.status}
                      </Badge>
                      <ArrowUpRight className="hidden h-4 w-4 text-muted-foreground sm:block" />
                    </div>
                  </button>
                  {index < requests.length - 1 && <Separator />}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <RequestDetailSheet
        requestId={selectedId}
        onClose={() => setSelectedId(null)}
      />
    </div>
  );
}
