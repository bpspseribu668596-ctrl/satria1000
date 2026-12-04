/* eslint-disable react-hooks/set-state-in-effect */

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { db, type Request } from "../lib/db";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  FileCheck2,
  FileText,
  Plus,
  ShieldCheck,
  XCircle,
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

const statusConfig: Record<
  string,
  { label: string; variant: StatusVariant }
> = {
  pending_verification: { label: "Menunggu Verifikasi", variant: "warning"  },
  verified:             { label: "Terverifikasi",        variant: "info"     },
  approved:             { label: "Disetujui",            variant: "success"  },
  rejected:             { label: "Ditolak",              variant: "danger"   },
  revision_requested:   { label: "Perlu Revisi",         variant: "warning"  },
  diserahkan:           { label: "Diserahkan",           variant: "success"  },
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
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    try {
      const all = await db.requests.orderBy("created_at").reverse().toArray();
      setRequests(all || []);
    } catch (err) {
      console.error("Dashboard loadData error:", err);
      setRequests([]);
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
  const isPrivilegedRole = isAdmin || isOperator || isKasubbag;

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
    pendingVerify: requests.filter(
      (request) => request.status === "pending_verification",
    ).length,
    pendingApprove: requests.filter(
      (request) => request.status === "verified",
    ).length,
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
      <div className="grid items-stretch gap-4 lg:grid-cols-7">
        {/* Recent requests */}
        <Card className="flex h-full flex-col lg:col-span-4">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div className="space-y-1">
              <CardTitle>Permintaan Terbaru</CardTitle>
              <CardDescription>
                Daftar permintaan barang yang terakhir dibuat.
              </CardDescription>
            </div>

            <Button
              variant="ghost"
              size="sm"
              className="shrink-0"
              asChild
            >
              <Link to="/app/requests">
                Lihat semua
                <ArrowUpRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </CardHeader>

          <CardContent className="flex-1 px-0 pb-2">
            {myRequests.length > 0 ? (
              <div>
                {myRequests.slice(0, 6).map((request, index) => {
                  const config = statusConfig[request.status];

                  return (
                    <div key={request.id}>
                      <Link
                        to={`/app/request/${request.id}`}
                        className="flex items-center justify-between gap-3 px-6 py-3 transition-colors hover:bg-muted/50"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                            <FileText className="h-4 w-4 text-muted-foreground" />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <p className="truncate text-sm font-medium">
                              {request.document_number ||
                                `Permintaan #${request.id}`}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {request.items?.length ?? 0} item ·{" "}
                              {formatDate(
                                request.submission_date || request.created_at,
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <Badge variant={config?.variant ?? "outline"}>
                            {config?.label ?? request.status}
                          </Badge>
                          <ArrowUpRight className="hidden h-4 w-4 text-muted-foreground sm:block" />
                        </div>
                      </Link>
                      {index < Math.min(myRequests.length, 6) - 1 && (
                        <Separator />
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                <div className="mb-3 rounded-full bg-muted p-3">
                  <FileText className="h-5 w-5 text-muted-foreground" />
                </div>
                <p className="text-sm font-medium">Belum ada permintaan</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Permintaan barang akan ditampilkan di sini.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Role-based tasks */}
        <div className="flex h-full flex-col gap-4 lg:col-span-3">
          {(isOperator || isAdmin) && (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-muted p-2">
                    <FileCheck2 className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div className="space-y-1">
                    <CardTitle className="text-base">
                      Menunggu Verifikasi
                    </CardTitle>
                    <CardDescription>Tugas Operator</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="text-3xl font-bold tabular-nums">
                      {stats.pendingVerify}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Permintaan perlu diverifikasi
                    </p>
                  </div>
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/app/verification">
                      Buka
                      <ArrowUpRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {(isKasubbag || isAdmin) && (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-muted p-2">
                    <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div className="space-y-1">
                    <CardTitle className="text-base">
                      Menunggu Persetujuan
                    </CardTitle>
                    <CardDescription>Tugas Kasubbag</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="text-3xl font-bold tabular-nums">
                      {stats.pendingApprove}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Permintaan perlu disetujui
                    </p>
                  </div>
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/app/approval">
                      Buka
                      <ArrowUpRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

        </div>
      </div>
    </div>
  );
}
