import { useEffect, useState, useRef } from "react";
import { db, type ATKItem } from "../lib/db";
import { useAuth } from "../context/AuthContext";
import { Plus, Trash2, Upload, Download, FileSpreadsheet, Pencil, Search } from "lucide-react";
import * as XLSX from "xlsx";
import { UNIT_OPTIONS } from "../lib/units";
import { useDialog } from "../hooks/useDialog";
import Dialog from "../components/Dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";

export default function ATKItems() {
  const { user } = useAuth();
  const { dialogState, closeDialog, alert, confirm } = useDialog();
  const [items, setItems] = useState<ATKItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ item_code: "", name: "", unit: "pcs" });
  const [editItem, setEditItem] = useState<ATKItem | null>(null);
  const [importing, setImporting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isAdmin = user?.role?.includes("admin") || user?.role?.includes("operator");

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    const data = await db.atk_items.toArray();
    setItems(data);
    setLoading(false);
  };

  const filteredItems = items.filter(
    (item) =>
      item.item_code?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.unit.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) { await alert("Hanya Admin/Operator yang bisa mengubah Master ATK"); return; }
    try {
      if (editItem) {
        await db.atk_items.update(editItem.id!, { item_code: form.item_code, name: form.name, unit: form.unit });
      } else {
        await db.atk_items.add({ item_code: form.item_code, name: form.name, unit: form.unit, created_at: new Date().toISOString() });
      }
      closeModal();
      loadData();
    } catch (err) {
      await alert("Gagal: " + (err as Error).message);
    }
  };

  const handleEdit = (item: ATKItem) => {
    setForm({ item_code: item.item_code || "", name: item.name, unit: item.unit });
    setEditItem(item);
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditItem(null);
    setForm({ item_code: "", name: "", unit: "pcs" });
  };

  const handleDelete = async (id: number) => {
    if (!isAdmin) { await alert("Hanya Admin/Operator yang bisa menghapus Master ATK"); return; }
    const ok = await confirm("Yakin hapus item ini?", { destructive: true, confirmLabel: "Ya, Hapus" });
    if (!ok) return;
    await db.atk_items.delete(id);
    loadData();
  };

  const downloadTemplate = () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ["Kode Barang", "Nama Barang", "Satuan"],
      ["1.01.03.02.001.000321", "KERTAS HVS A4 70GSM", "RIM"],
      ["1.01.03.01.001.000226", "MAP BPS JAKSEL", "PAK"],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template");
    XLSX.writeFile(wb, "template_master_atk.xlsx");
  };

  const handleExcelImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isAdmin) { await alert("Hanya Admin yang bisa import"); return; }
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer);
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const data = XLSX.utils.sheet_to_json<{ "Kode Barang": string; "Nama Barang": string; Satuan: string }>(sheet);
      let imported = 0;
      for (const row of data) {
        if (row["Kode Barang"] && row["Nama Barang"]) {
          await db.atk_items.add({ item_code: String(row["Kode Barang"]), name: row["Nama Barang"], unit: row["Satuan"] || "pcs", created_at: new Date().toISOString() });
          imported++;
        }
      }
      await alert(`Berhasil import ${imported} item!`);
      loadData();
    } catch (err) {
      await alert("Gagal import: " + (err as Error).message);
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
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
          <h1 className="text-2xl font-bold tracking-tight">Master Data ATK</h1>
          <p className="text-sm text-muted-foreground">Katalog seluruh barang ATK yang dikelola.</p>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={downloadTemplate}>
              <Download className="mr-2 h-4 w-4" /> Template Excel
            </Button>
            <Button variant="outline" onClick={() => fileInputRef.current?.click()} disabled={importing}>
              <Upload className="mr-2 h-4 w-4" />
              {importing ? "Mengimpor..." : "Import Excel"}
              <input ref={fileInputRef} type="file" accept=".xlsx,.xls" onChange={handleExcelImport} className="hidden" disabled={importing} />
            </Button>
            <Button onClick={() => setShowModal(true)}>
              <Plus className="mr-2 h-4 w-4" /> Tambah Item
            </Button>
          </div>
        )}
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Total Item",     value: items.length },
          { label: "Jenis Satuan",   value: new Set(items.map((i) => i.unit)).size },
          { label: "Dengan Kode",    value: items.filter((i) => i.item_code).length },
        ].map(({ label, value }) => (
          <Card key={label}>
            <CardHeader className="pb-2">
              <CardDescription>{label}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tabular-nums">{value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Search */}
      <Card>
        <CardContent className="pt-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari kode barang, nama barang, atau satuan..."
              className="pl-9"
            />
          </div>
          {searchTerm && (
            <p className="mt-2 text-xs text-muted-foreground">
              Menampilkan {filteredItems.length} dari {items.length} item
            </p>
          )}
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardHeader>
          <CardTitle>Daftar Item ATK</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <div className="overflow-auto max-h-[60vh]">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-background">
                <TableRow>
                  <TableHead>Kode Barang</TableHead>
                  <TableHead>Nama Barang</TableHead>
                  <TableHead>Satuan</TableHead>
                  {isAdmin && <TableHead className="w-[80px]">Aksi</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="py-16 text-center">
                      <FileSpreadsheet className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
                      <p className="text-sm text-muted-foreground">
                        {searchTerm ? "Tidak ada item yang cocok dengan pencarian." : "Belum ada data item ATK."}
                      </p>
                    </TableCell>
                  </TableRow>
                ) : filteredItems.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-mono text-sm text-muted-foreground">{item.item_code || "-"}</TableCell>
                    <TableCell className="font-medium">{item.name}</TableCell>
                    <TableCell className="text-muted-foreground">{item.unit}</TableCell>
                    {isAdmin && (
                      <TableCell>
                        <div className="flex gap-1">
                          <Button size="icon" variant="ghost" onClick={() => handleEdit(item)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => handleDelete(item.id!)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle>{editItem ? "Edit Item ATK" : "Tambah Item ATK"}</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="item_code">Kode Barang</Label>
                  <Input id="item_code" value={form.item_code} onChange={(e) => setForm({ ...form, item_code: e.target.value })} className="font-mono" placeholder="1.01.03.02.001.000321" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="item_name">Nama Barang <span className="text-destructive">*</span></Label>
                  <Input id="item_name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="unit">Satuan</Label>
                  <select id="unit" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring">
                    {UNIT_OPTIONS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
                <Separator />
                <div className="flex gap-3">
                  <Button type="button" variant="outline" className="flex-1" onClick={closeModal}>Batal</Button>
                  <Button type="submit" className="flex-1">{editItem ? "Update" : "Simpan"}</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
