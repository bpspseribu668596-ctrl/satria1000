/* eslint-disable react-hooks/exhaustive-deps */
import { useState, useEffect } from "react";
import {
  db,
  type ATKRequest,
  type ATKRequestItem,
  type Settings,
} from "../lib/db";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import {
  FileText,
  Plus,
  Clock,
  CheckCircle,
  XCircle,
  MessageCircle,
  Trash2,
  ClipboardCheck,
  Edit,
} from "lucide-react";
import { useDialog } from "../hooks/useDialog";
import Dialog from "../components/Dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface RequestWithItems extends ATKRequest {
  items: ATKRequestItem[];
  requester_name: string;
}

export default function ATKRequests() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { dialogState, closeDialog, alert, confirm } = useDialog();
  const [requests, setRequests] = useState<RequestWithItems[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<
    "all" | "pending" | "verified" | "approved" | "rejected" | "revision"
  >("all");
  const [settings, setSettings] = useState<Settings | null>(null);

  const loadRequests = async () => {
    try {
      // Setiap user hanya melihat permohonan miliknya sendiri
      let requestData: ATKRequest[];

      if (user?.role?.includes("admin")) {
        // Admin tetap bisa melihat semua permohonan
        requestData = await db.atk_requests
          .orderBy("created_at")
          .reverse()
          .toArray();
      } else {
        // Semua role (user, operator, kasubbag) hanya melihat permohonan sendiri
        requestData = await db.atk_requests
          .where("requester_id")
          .equals(user?.id || 0)
          .toArray();
        requestData.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      }

      // Load items and requester name for each request
      const withDetails = await Promise.all(
        requestData.map(async (request: ATKRequest) => {
          const items = await db.atk_request_items
            .where("request_id")
            .equals(request.id!)
            .toArray();

          const requester = await db.users.get(request.requester_id);

          return {
            ...request,
            items,
            requester_name: requester?.name || "Unknown",
          };
        }),
      );

      setRequests(withDetails);
    } catch (err) {
      console.error("Gagal memuat permohonan pengadaan:", err);
    } finally {
      setLoading(false);
    }
  };

    useEffect(() => {
    loadRequests();
    db.settings.get(1).then((s: Settings | undefined) => setSettings(s || null));
  }, []);

  const filteredRequests = requests.filter((req) => {
    if (filter === "all") return true;
    return req.status === filter;
  });

  const sendWhatsAppReminder = async (e: React.MouseEvent, request: RequestWithItems) => {
    e.stopPropagation();
    if (!settings?.whatsapp_number) {
      await alert("Nomor WhatsApp admin belum diatur di Pengaturan");
      return;
    }

    const itemList = request.items
      .map((i) => `• ${i.item_name} - ${i.quantity} ${i.unit}`)
      .join("\n");

    const message = `📦 *REMINDER REQUEST ATK*

No. Dokumen: ${request.document_number}
Pemohon: ${request.requester_name}
Tanggal: ${new Date(request.created_at).toLocaleDateString("id-ID")}
Status: ${request.status.toUpperCase()}

*Daftar Item:*
${itemList}

*Alasan:*
${request.reason}

Mohon segera ditindaklanjuti. Terima kasih.`;

    const waNumber = settings.whatsapp_number.replace(/\D/g, "");
    const waUrl = `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;
    window.open(waUrl, "_blank");
  };

  const handleDelete = async (e: React.MouseEvent, request: RequestWithItems) => {
    e.stopPropagation();
    const ok = await confirm(`Yakin ingin menghapus request ${request.document_number}?`, { destructive: true, confirmLabel: "Ya, Hapus" });
    if (!ok) return;
    try {
      await db.atk_request_items.where("request_id").equals(request.id!).delete();
      await db.atk_requests.delete(request.id!);
      loadRequests();
    } catch (err) {
      await alert("Gagal menghapus: " + (err as Error).message);
    }
  };

  const getStatusBadge = (status: string) => {
    const map: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline"; icon: React.ElementType }> = {
      pending:  { label: "Menunggu Pemeriksaan", variant: "outline",     icon: Clock          },
      revision: { label: "Perlu Revisi",          variant: "outline",     icon: Edit           },
      verified: { label: "Menunggu Kasubbag",     variant: "secondary",   icon: ClipboardCheck },
      approved: { label: "Disetujui",              variant: "default",     icon: CheckCircle    },
      rejected: { label: "Ditolak",               variant: "destructive", icon: XCircle        },
    };
    const cfg = map[status];
    if (!cfg) return <Badge variant="outline">{status}</Badge>;
    const Icon = cfg.icon;
    return <Badge variant={cfg.variant} className="gap-1"><Icon className="h-3 w-3" />{cfg.label}</Badge>;
  };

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

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">
            {user?.role?.includes("admin") ? "Semua Permohonan Pengadaan ATK" : "Permohonan Pengadaan ATK Saya"}
          </h1>
          <p className="text-sm text-muted-foreground">Daftar permohonan pengadaan barang ATK baru.</p>
        </div>
        <Button onClick={() => navigate("/app/atk-requests/new")}>
          <Plus className="mr-2 h-4 w-4" /> Buat Permohonan
        </Button>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2 flex-wrap">
        {[
          { key: "all",      label: "Semua"                },
          { key: "pending",  label: "Menunggu Pemeriksaan" },
          { key: "revision", label: "Perlu Revisi"         },
          { key: "verified", label: "Menunggu Kasubbag"    },
          { key: "approved", label: "Disetujui"            },
          { key: "rejected", label: "Ditolak"              },
        ].map(({ key, label }) => {
          const count = key === "all" ? requests.length : requests.filter(r => r.status === key).length;
          return (
            <Button key={key} size="sm" variant={filter === key ? "default" : "outline"}
              onClick={() => setFilter(key as typeof filter)} className="gap-2">
              {label}
              <Badge variant={filter === key ? "secondary" : "outline"} className="text-[10px] px-1.5 py-0 h-4">{count}</Badge>
            </Button>
          );
        })}
      </div>

      {/* Table */}
      <Card>
        <CardHeader>
          <CardTitle>Daftar Permohonan</CardTitle>
          <CardDescription>{filteredRequests.length} permohonan ditampilkan</CardDescription>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {filteredRequests.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="mb-3 rounded-full bg-muted p-3">
                <FileText className="h-5 w-5 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium">Tidak ada permohonan</p>
              <p className="mt-1 text-xs text-muted-foreground">Klik "Buat Permohonan" untuk membuat permohonan baru.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>No Request</TableHead>
                  {user?.role?.includes("admin") && <TableHead>Pemohon</TableHead>}
                  <TableHead>Tanggal</TableHead>
                  <TableHead className="text-right">Item</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                  <TableHead className="w-[80px]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRequests.map((request) => (
                  <TableRow key={request.id} className="cursor-pointer" onClick={() => navigate(`/app/atk-requests/${request.id}`)}>
                    <TableCell className="font-medium">{request.document_number}</TableCell>
                    {user?.role?.includes("admin") && <TableCell className="text-muted-foreground">{request.requester_name}</TableCell>}
                    <TableCell className="text-muted-foreground text-sm">{new Date(request.created_at).toLocaleDateString("id-ID")}</TableCell>
                    <TableCell className="text-right text-muted-foreground">{request.items.length} item</TableCell>
                    <TableCell className="text-center">{getStatusBadge(request.status)}</TableCell>
                    <TableCell>
                      <div className="flex items-center justify-center gap-1">
                        <Button size="icon" variant="ghost" className="text-green-600 hover:text-green-700" onClick={(e) => sendWhatsAppReminder(e, request)} title="Kirim Reminder WA">
                          <MessageCircle className="h-4 w-4" />
                        </Button>
                        {(request.status === "pending" && (request.requester_id === user?.id || user?.role?.includes("admin"))) && (
                          <Button size="icon" variant="ghost" className="text-destructive hover:text-destructive" onClick={(e) => handleDelete(e, request)} title="Hapus">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
