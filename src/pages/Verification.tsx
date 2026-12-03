import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { db, type Request, type User } from "../lib/db";
import { useAuth } from "../context/AuthContext";
import { useDialog } from "../hooks/useDialog";
import Dialog from "../components/Dialog";
import { ListChecks, Clock, CheckCircle, XCircle, ClipboardCheck, FileSearch, Edit } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";

type StatusVariant = "default" | "secondary" | "destructive" | "outline";

const statusConfig: Record<string, { label: string; variant: StatusVariant; icon: React.ElementType }> = {
  pending_verification: { label: "Menunggu Verifikasi", variant: "outline",     icon: Clock           },
  verified:             { label: "Terverifikasi",        variant: "secondary",   icon: ClipboardCheck  },
  approved:             { label: "Disetujui",            variant: "default",     icon: CheckCircle     },
  rejected:             { label: "Ditolak",              variant: "destructive", icon: XCircle         },
  revision_requested:   { label: "Perlu Revisi",         variant: "outline",     icon: Edit            },
  diserahkan:           { label: "Diserahkan",           variant: "secondary",   icon: CheckCircle     },
};

interface DailyRequestRow extends Request {
  requester_name: string;
  item_count: number;
}

function formatDate(value?: string | null) {
  if (!value) return "-";
  const d = new Date(value);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}

export default function Verification() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { dialogState, closeDialog } = useDialog();

  const canVerify = user?.role?.some(r => ["operator", "admin"].includes(r)) ?? false;

  const [requests, setRequests] = useState<DailyRequestRow[]>([]);
  const [loading, setLoading] = useState(true);

  const waitFilter = canVerify ? "pending_verification" : "verified";
  const waitLabel = canVerify ? "Menunggu Verifikasi" : "Menunggu Tindakan Anda";

  const [filter, setFilter] = useState<"pending_verification" | "all" | "verified" | "approved" | "rejected">(
    canVerify ? "pending_verification" : "verified"
  );

  const loadData = async () => {
    try {
      const [allRequests, users] = await Promise.all([
        db.requests.orderBy("created_at").reverse().toArray(),
        db.users.toArray(),
      ]);
      const userMap = new Map<number, User>();
      users.forEach((u: User) => { if (u.id) userMap.set(u.id, u); });
      const mapped: DailyRequestRow[] = allRequests.map((req: Request) => ({
        ...req,
        requester_name: userMap.get(req.requester_id)?.name || "Unknown",
        item_count: req.items?.length || 0,
      }));
      setRequests(mapped);
    } catch (err) {
      console.error("Gagal memuat data verifikasi:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const filteredRequests = requests.filter(r => filter === "all" ? true : r.status === filter);
  const pendingVerifyCount = requests.filter(r => r.status === waitFilter).length;

  const filterTabs = [
    { key: waitFilter, label: waitLabel },
    { key: "all", label: "Semua" },
    { key: canVerify ? "verified" : "pending_verification", label: canVerify ? "Terverifikasi" : "Menunggu Operator" },
    { key: "approved", label: "Disetujui" },
    { key: "rejected", label: "Ditolak" },
  ];

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8">
      <Dialog state={dialogState} onClose={closeDialog} />

      {/* Page heading */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">Verifikasi Permintaan ATK</h1>
          <p className="text-sm text-muted-foreground">
            Formulir permintaan ATK yang menunggu proses verifikasi Operator.
          </p>
        </div>
        {pendingVerifyCount > 0 && (
          <Badge variant={canVerify ? "outline" : "secondary"} className="gap-1.5 px-3 py-1.5 text-sm self-start sm:self-auto">
            <Clock className="h-3.5 w-3.5" />
            {pendingVerifyCount} {canVerify ? "perlu verifikasi" : "menunggu tindakan Anda"}
          </Badge>
        )}
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 flex-wrap">
        {filterTabs.map(({ key, label }) => {
          const count = key === "all" ? requests.length : requests.filter(r => r.status === key).length;
          return (
            <Button
              key={key}
              size="sm"
              variant={filter === key ? "default" : "outline"}
              onClick={() => setFilter(key as typeof filter)}
              className="gap-2"
            >
              {label}
              <Badge variant={filter === key ? "secondary" : "outline"} className="text-[10px] px-1.5 py-0 h-4">
                {count}
              </Badge>
            </Button>
          );
        })}
      </div>

      {/* Table */}
      <Card>
        <CardContent className="px-0 pb-0">
          {filteredRequests.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="mb-3 rounded-full bg-muted p-3">
                <FileSearch className="h-5 w-5 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium">Tidak ada permintaan</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {filter === waitFilter ? `Tidak ada yang ${canVerify ? "menunggu verifikasi" : "menunggu tindakan Anda"}` : "Coba filter yang lain"}
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>No. Dokumen</TableHead>
                  <TableHead>Pemohon</TableHead>
                  <TableHead>Tanggal</TableHead>
                  <TableHead className="text-right">Item</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRequests.map((req) => {
                  const config = statusConfig[req.status];
                  const Icon = config?.icon;
                  return (
                    <TableRow
                      key={req.id}
                      className="cursor-pointer"
                      onClick={() => navigate(`/app/request/${req.id}`)}
                    >
                      <TableCell className="font-medium">{req.document_number}</TableCell>
                      <TableCell>
                        <div className="text-sm font-medium">{req.requester_name}</div>
                        {req.fungsi_bagian && <div className="text-xs text-muted-foreground">{req.fungsi_bagian}</div>}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {formatDate(req.book_date || req.submission_date || req.created_at)}
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground text-sm">{req.item_count} item</TableCell>
                      <TableCell className="text-center">
                        <Badge variant={config?.variant ?? "outline"} className="gap-1">
                          {Icon && <Icon className="h-3 w-3" />}
                          {config?.label ?? req.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Info panel */}
      <div className="rounded-lg border bg-muted/50 p-4 flex items-start gap-3 text-sm text-muted-foreground">
        {canVerify ? <ListChecks className="h-4 w-4 shrink-0 mt-0.5" /> : <ClipboardCheck className="h-4 w-4 shrink-0 mt-0.5" />}
        <span>
          {canVerify
            ? <><strong className="text-foreground">Alur Verifikasi:</strong> Klik baris permintaan untuk membuka detail, periksa daftar barang, lalu lakukan <strong className="text-foreground">Verifikasi</strong>. Permintaan terverifikasi diteruskan ke Kasubbag.</>
            : <><strong className="text-foreground">Antrian Kasubbag:</strong> Tab "Menunggu Tindakan Anda" berisi permintaan yang sudah diverifikasi Operator. Klik baris untuk membuka detail, lalu berikan <strong className="text-foreground">persetujuan akhir</strong> atau penolakan.</>
          }
        </span>
      </div>
    </div>
  );
}
