import { useState, useEffect } from "react";
import { db, type TransferMasuk, type TransferMasukItem } from "../lib/db";
import { useNavigate } from "react-router-dom";
import { useDialog } from "../hooks/useDialog";
import Dialog from "../components/Dialog";
import { Trash2, Plus, ArrowDownLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface TransferWithItems extends TransferMasuk { items: TransferMasukItem[]; }

function formatDate(val?: string | null) {
  if (!val) return "-";
  const d = new Date(val);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}

const formatCurrency = (num: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(num);

export default function TransferMasukPage() {
  const navigate = useNavigate();
  const { dialogState, closeDialog, alert, confirm } = useDialog();
  const [transfers, setTransfers] = useState<TransferWithItems[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadTransfers(); }, []);

  const loadTransfers = async () => {
    try {
      const data = await db.transfer_masuk.orderBy("created_at").reverse().toArray();
      const withItems = await Promise.all(data.map(async (t: TransferMasuk) => {
        const items = await db.transfer_masuk_items.where("transfer_id").equals(t.id!).toArray();
        return { ...t, items };
      }));
      setTransfers(withItems);
    } catch (err) {
      console.error("Error loading transfer masuk:", err);
      await alert("Gagal memuat data transfer masuk.");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const ok = await confirm("Yakin hapus data transfer masuk ini beserta semua item?", { destructive: true, confirmLabel: "Ya, Hapus" });
    if (!ok) return;
    await db.transfer_masuk_items.where("transfer_id").equals(id).delete();
    await db.transfer_masuk.delete(id);
    await loadTransfers();
  };

  if (loading) return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
    </div>
  );

  return (
    <div className="flex-1 space-y-4 p-4 md:p-5">
      <Dialog state={dialogState} onClose={closeDialog} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">Transfer Masuk</h1>
          <p className="text-sm text-muted-foreground">Data penerimaan barang dari satker lain.</p>
        </div>
        <Button onClick={() => navigate("/app/transfer-masuk/new")}>
          <Plus className="mr-2 h-4 w-4" /> Tambah Transfer Masuk
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Daftar Transfer Masuk</CardTitle>
          <CardDescription>{transfers.length} dokumen tercatat</CardDescription>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {transfers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="mb-3 rounded-full bg-muted p-3"><ArrowDownLeft className="h-5 w-5 text-muted-foreground" /></div>
              <p className="text-sm font-medium">Belum ada data transfer masuk</p>
              <p className="mt-1 text-xs text-muted-foreground">Klik "Tambah Transfer Masuk" untuk mencatat penerimaan barang.</p>
            </div>
          ) : (
            <div className="overflow-auto max-h-[60vh]">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-background">
                  <TableRow>
                    <TableHead>No BAST</TableHead>
                    <TableHead>Tanggal (Dok / Buku)</TableHead>
                    <TableHead>Asal Satker</TableHead>
                    <TableHead className="text-right">Item</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="w-[60px]" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transfers.map((t) => (
                    <TableRow key={t.id} className="cursor-pointer" onClick={() => navigate(`/app/transfer-masuk/${t.id}`)}>
                      <TableCell className="font-medium">{t.document_number}</TableCell>
                      <TableCell>
                        <div className="text-sm font-medium">{formatDate(t.document_date || t.transfer_date)}</div>
                        <div className="text-xs text-muted-foreground">Buku: {formatDate(t.book_date || t.transfer_date)}</div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{t.source_satker}</TableCell>
                      <TableCell className="text-right text-muted-foreground">{t.items.length} item</TableCell>
                      <TableCell className="text-right font-bold text-green-700">{formatCurrency(t.total_amount)}</TableCell>
                      <TableCell>
                        <Button size="icon" variant="ghost" className="text-destructive hover:text-destructive" onClick={(e) => handleDelete(t.id!, e)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
