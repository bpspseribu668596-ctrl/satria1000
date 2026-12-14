/* eslint-disable react-hooks/set-state-in-effect */

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import RequestDetailSheet from "../components/RequestDetailSheet";
import ATKRequestDetailSheet from "../components/ATKRequestDetailSheet";
import { useAuth } from "../context/AuthContext";
import { db, type Request, type ATKRequest, type ATKRequestItem, type User } from "../lib/db";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  FileText,
  Plus,
  XCircle,
  ClipboardCheck,
  ShieldCheck,
  PackagePlus,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

type StatusVariant = "default" | "secondary" | "destructive" | "outline" | "success" | "warning" | "info" | "danger";

interface VerificationDashboardRow extends Request {
  requester_name: string;
}

interface ApprovalDashboardRow extends ATKRequest {
  requester_name: string;
  item_count: number;
}

const statusConfig: Record<
  string,
  { label: string; variant: StatusVariant }
> = {
  pending_verification: { label: "Menunggu Verifikasi", variant: "warning"  },
  verified:             { label: "Terverifikasi",        variant: "info"     },
  approved:             { label: "Disetujui",            variant: "success"  },
  rejected:             { label: "Ditolak",              variant: "danger"   },
  revision_requested:   { label: "Perlu Revisi",         variant: "warning"  },
};

function formatDate(value?: string | null) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function Dashboard() {
  const { user, loading: authLoading } = useAuth();
  const [requests, setRequests] = useState<Request[]>([]);
  const [myATKRequests, setMyATKRequests] = useState<ATKRequest[]>([]);
  const [verificationRequests, setVerificationRequests] = useState<VerificationDashboardRow[]>([]);
  const [approvalRequests, setApprovalRequests] = useState<ApprovalDashboardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRequestId, setSelectedRequestId] = useState<number | null>(null);
  const [selectedATKRequestId, setSelectedATKRequestId] = useState<number | null>(null);

  const loadData = async () => {
    try {
      const [all, allAtkRequests, allAtkItems, users] = await Promise.all([
        db.requests.orderBy("created_at").reverse().toArray(),
        db.atk_requests.orderBy("created_at").reverse().toArray(),
        db.atk_request_items.toArray(),
        db.users.toArray(),
      ]);

      const userMap = new Map<number, User>();
      users.forEach((item: User) => {
        if (item.id) userMap.set(item.id, item);
      });

      setRequests(all || []);
      setMyATKRequests(
        (allAtkRequests || []).filter(
          (r: ATKRequest) => Number(r.requester_id) === Number(user?.id),
        ),
      );
      setVerificationRequests(
        (all || []).map((request: Request) => ({
          ...request,
          requester_name: userMap.get(Number(request.requester_id))?.name || "Unknown",
        })),
      );
      setApprovalRequests(
        (allAtkRequests || []).map((request: ATKRequest) => ({
          ...request,
          requester_name: userMap.get(Number(request.requester_id))?.name || "Unknown",
          item_count: (allAtkItems || []).filter(
            (item: ATKRequestItem) => item.request_id === request.id,
          ).length,
        })),
      );
    } catch (err) {
      console.error("Dashboard loadData error:", err);
      setRequests([]);
      setVerificationRequests([]);
      setApprovalRequests([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void loadData();
  }, [user, authLoading]);

  const isAdmin = user?.role?.includes("admin") ?? false;
  const isOperator = user?.role?.includes("operator") ?? false;
  const isKasubbag = user?.role?.includes("kasubbag") ?? false;
  const canVerify = isOperator || isAdmin;
  const canDecide = isKasubbag || isAdmin;
  const isPrivilegedRole = isAdmin || isOperator || isKasubbag;

  // Admin bisa action di semua status yang belum final (pending_verification DAN verified).
  // Operator hanya pending_verification, Kasubbag hanya verified.
  const verificationWaitStatuses: string[] = isAdmin
    ? ["pending_verification", "verified"]
    : canVerify
    ? ["pending_verification"]
    : ["verified"];

  const approvalWaitStatuses: string[] = isAdmin
    ? ["pending", "verified"]
    : canDecide
    ? ["verified"]
    : ["pending"];

  const verificationQueue = verificationRequests.filter((request) =>
    verificationWaitStatuses.includes(request.status),
  );
  const approvalQueue = approvalRequests.filter((request) =>
    approvalWaitStatuses.includes(request.status),
  );

  const myRequests = isPrivilegedRole
    ? requests
    : requests.filter(
        (request) => Number(request.requester_id) === Number(user?.id),
      );

  const stats = {
    total: myRequests.length,
    pending: myRequests.filter((request) =>
      ["pending_verification", "verified", "revision_requested"].includes(
        request.status,
      ),
    ).length,
    approved: myRequests.filter((request) => request.status === "approved")
      .length,
    rejected: myRequests.filter((request) => request.status === "rejected")
      .length,
  };

  const statCards = [
    {
      title: "Total Permintaan",
      value: stats.total,
      description: "Seluruh permintaan yang tercatat",
      icon: FileText,
    },
    {
      title: "Dalam Proses",
      value: stats.pending,
      description: "Menunggu tahapan berikutnya",
      icon: Clock3,
    },
    {
      title: "Disetujui",
      value: stats.approved,
      description: "Permintaan telah disetujui",
      icon: CheckCircle2,
    },
    {
      title: "Ditolak",
      value: stats.rejected,
      description: "Permintaan yang ditolak",
      icon: XCircle,
    },
  ];

  if (authLoading || loading) {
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
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Ringkasan permintaan dan aktivitas penyediaan barang.
          </p>
        </div>

        {!isAdmin && (
          <Button asChild>
            <Link to="/app/new-request">
              <Plus className="mr-2 h-4 w-4" />
              Buat Permintaan ATK
            </Link>
          </Button>
        )}
      </div>

      {/* Summary cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map(({ title, value, description, icon: Icon }) => (
          <Card key={title}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{title}</CardTitle>
              <Icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tabular-nums">{value}</div>
              <p className="mt-1 text-xs text-muted-foreground">
                {description}
              </p>
            </CardContent>
          </Card>
        ))}

      </div>

      {/* Main content */}
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
        {/* Pegawai biasa: ringkasan permintaan sendiri */}
        {!isPrivilegedRole && (
          <Card className="flex h-[420px] min-h-0 flex-col">
            <CardHeader className="flex flex-row items-center justify-between gap-4">
              <div className="space-y-1">
                <CardTitle>Permintaan ATK Saya</CardTitle>
                <CardDescription>
                  Status terbaru permintaan yang Anda ajukan.
                </CardDescription>
              </div>
              <Button variant="ghost" size="sm" className="shrink-0" asChild>
                <Link to="/app/my-requests">
                  Lihat semua
                  <ArrowUpRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-0 pb-2">
              {myRequests.length > 0 ? (
                <div>
                  {myRequests.slice(0, 6).map((request, index) => (
                    <div key={request.id}>
                      <button
                        type="button"
                        onClick={() => {
                          if (request.id !== undefined) {
                            setSelectedRequestId(request.id);
                          }
                        }}
                        className="flex w-full items-center justify-between gap-3 px-6 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                        aria-label={`Lihat detail permintaan ${request.document_number || request.id}`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                            <FileText className="h-4 w-4 text-muted-foreground" />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <p className="truncate text-sm font-medium">
                              {request.document_number || `Permintaan #${request.id}`}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {request.items?.length ?? 0} item ·{" "}
                              {formatDate(request.book_date || request.submission_date || request.created_at)}
                            </p>
                          </div>
                        </div>
                        <Badge variant={statusConfig[request.status]?.variant ?? "outline"}>
                          {statusConfig[request.status]?.label ?? request.status}
                        </Badge>
                      </button>
                      {index < Math.min(myRequests.length, 6) - 1 && <Separator />}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center">
                  <FileText className="mb-3 h-8 w-8 text-muted-foreground" />
                  <p className="text-sm font-medium">Belum ada permintaan</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Permintaan ATK yang Anda buat akan ditampilkan di sini.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Pegawai biasa: ringkasan permohonan pengadaan sendiri */}
        {!isPrivilegedRole && (
          <Card className="flex h-[420px] min-h-0 flex-col">
            <CardHeader className="flex flex-row items-center justify-between gap-4">
              <div className="space-y-1">
                <CardTitle>Permohonan Pengadaan ATK Saya</CardTitle>
                <CardDescription>
                  Status terbaru permohonan pengadaan yang Anda ajukan.
                </CardDescription>
              </div>
              <Button variant="ghost" size="sm" className="shrink-0" asChild>
                <Link to="/app/atk-requests">
                  Lihat semua
                  <ArrowUpRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-0 pb-2">
              {myATKRequests.length > 0 ? (
                <div>
                  {myATKRequests.slice(0, 6).map((request, index) => (
                    <div key={request.id}>
                      <button
                        type="button"
                        onClick={() => {
                          if (request.id !== undefined) {
                            setSelectedATKRequestId(request.id);
                          }
                        }}
                        className="flex w-full items-center justify-between gap-3 px-6 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                        aria-label={`Lihat detail permohonan pengadaan ${request.document_number || request.id}`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                            <PackagePlus className="h-4 w-4 text-muted-foreground" />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <p className="truncate text-sm font-medium">
                              {request.document_number || `Pengadaan #${request.id}`}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {formatDate(request.created_at)}
                            </p>
                          </div>
                        </div>
                        <Badge
                          variant={
                            request.status === "approved"
                              ? "success"
                              : request.status === "rejected"
                                ? "danger"
                                : request.status === "revision"
                                  ? "warning"
                                  : request.status === "verified"
                                    ? "info"
                                    : "warning"
                          }
                        >
                          {request.status === "pending"
                            ? "Menunggu Verifikasi"
                            : request.status === "verified"
                              ? "Terverifikasi"
                              : request.status === "approved"
                                ? "Disetujui"
                                : request.status === "rejected"
                                  ? "Ditolak"
                                  : request.status === "revision"
                                    ? "Perlu Revisi"
                                    : request.status}
                        </Badge>
                      </button>
                      {index < Math.min(myATKRequests.length, 6) - 1 && <Separator />}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center">
                  <PackagePlus className="mb-3 h-8 w-8 text-muted-foreground" />
                  <p className="text-sm font-medium">Belum ada permohonan</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Permohonan pengadaan ATK yang Anda buat akan ditampilkan di sini.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Operator/Kasubbag/Admin: antrian verifikasi */}
        {isPrivilegedRole && (
        <>
        {/* Data antrian mengikuti Verification.tsx */}
        <Card className="flex h-[390px] min-h-0 flex-col">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div className="space-y-1">
              <CardTitle>Verifikasi Permintaan ATK</CardTitle>
              <CardDescription>
                {isAdmin
                  ? "Daftar permintaan ATK yang menunggu verifikasi atau persetujuan."
                  : canVerify
                  ? "Daftar permintaan ATK yang menunggu verifikasi Operator."
                  : "Daftar permintaan ATK yang menunggu tindakan Kasubbag."}
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" className="shrink-0" asChild>
              <Link to="/app/verification">
                Lihat semua
                <ArrowUpRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </CardHeader>

          <CardContent className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-0 pb-2">
            {verificationQueue.length > 0 ? (
              <div>
                {verificationQueue.map((request, index) => (
                  <div key={request.id}>
                    <Link
                      to={`/app/request/${request.id}`}
                      className="flex items-center justify-between gap-3 px-6 py-3 transition-colors hover:bg-muted/50"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                          <ClipboardCheck className="h-4 w-4 text-muted-foreground" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <p className="truncate text-sm font-medium">
                            {request.document_number || `Permintaan #${request.id}`}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {request.requester_name} · {request.items?.length ?? 0} item ·{" "}
                            {formatDate(request.book_date || request.submission_date || request.created_at)}
                          </p>
                        </div>
                      </div>
                      <Badge variant={statusConfig[request.status]?.variant ?? "outline"}>
                        {statusConfig[request.status]?.label ?? request.status}
                      </Badge>
                    </Link>
                    {index < verificationQueue.length - 1 && <Separator />}
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center">
                <ClipboardCheck className="mb-3 h-8 w-8 text-muted-foreground" />
                <p className="text-sm font-medium">Tidak ada permintaan</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Belum ada permintaan yang menunggu proses verifikasi.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Data antrian mengikuti Approval.tsx */}
        <Card className="flex h-[390px] min-h-0 flex-col">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div className="space-y-1">
              <CardTitle>Verifikasi Pengadaan ATK</CardTitle>
              <CardDescription>
                {isAdmin
                  ? "Daftar permohonan pengadaan yang menunggu pemeriksaan atau keputusan."
                  : canDecide
                  ? "Daftar permohonan pengadaan yang menunggu keputusan akhir."
                  : "Daftar permohonan pengadaan yang menunggu pemeriksaan Operator."}
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" className="shrink-0" asChild>
              <Link to="/app/approval">
                Lihat semua
                <ArrowUpRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </CardHeader>

          <CardContent className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-0 pb-2">
            {approvalQueue.length > 0 ? (
              <div>
                {approvalQueue.map((request, index) => (
                  <div key={request.id}>
                    <Link
                      to={`/app/atk-requests/${request.id}`}
                      className="flex items-center justify-between gap-3 px-6 py-3 transition-colors hover:bg-muted/50"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                          <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <p className="truncate text-sm font-medium">
                            {request.document_number || `Pengadaan #${request.id}`}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {request.requester_name} · {request.item_count} item ·{" "}
                            {formatDate(request.created_at)}
                          </p>
                        </div>
                      </div>
                      <Badge variant={request.status === "verified" ? "info" : request.status === "pending" ? "warning" : "outline"}>
                        {request.status === "verified"
                          ? "Menunggu Keputusan Kasubbag"
                          : request.status === "pending"
                            ? "Menunggu Pemeriksaan Operator"
                            : request.status}
                      </Badge>
                    </Link>
                    {index < approvalQueue.length - 1 && <Separator />}
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center">
                <ShieldCheck className="mb-3 h-8 w-8 text-muted-foreground" />
                <p className="text-sm font-medium">Tidak ada permohonan</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Belum ada permohonan pengadaan yang menunggu proses.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
        </>
        )}
      </div>

      {/* Popup detail hanya untuk daftar permintaan milik role user */}
      <RequestDetailSheet
        requestId={selectedRequestId}
        onClose={() => setSelectedRequestId(null)}
      />
      <ATKRequestDetailSheet
        requestId={selectedATKRequestId}
        onClose={() => setSelectedATKRequestId(null)}
      />
    </div>
  );
}
