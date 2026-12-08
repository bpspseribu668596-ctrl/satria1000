/* eslint-disable react-hooks/exhaustive-deps */
import { useState, useEffect } from "react";
import { db, type ATKItem, type InitialBalance } from "../lib/db";
import { Plus, Trash2, Save, Calendar, Download, FileSpreadsheet } from "lucide-react";
import * as XLSX from "xlsx";
import { UNIT_OPTIONS } from "../lib/units";
import { useDialog } from "../hooks/useDialog";
import Dialog from "../components/Dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function SaldoAwal() {
  const { dialogState, closeDialog, alert, confirm } = useDialog();
  const [year, setYear] = useState(new Date().getFullYear());
  const [balances, setBalances] = useState<InitialBalance[]>([]);
  const [atkItems, setAtkItems] = useState<ATKItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Form state for new item
  const [showAddForm, setShowAddForm] = useState(false);
  const [newItem, setNewItem] = useState({
    item_name: "",
    unit: "",
    quantity: 0,
    unit_price: 0,
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [items, allBalances] = await Promise.all([
        db.atk_items.toArray(),
        db.initial_balances.toArray(),
      ]);
      setAtkItems(items);
      // Filter data berdasarkan tahun yang dipilih
      setBalances(allBalances.filter((b: InitialBalance) => b.year === year));
    } catch (err) {
      console.error("Load error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [year]);

  const handleAddItem = async () => {
    if (!newItem.item_name.trim()) {
      await alert("Nama barang harus diisi");
      return;
    }

    const existing = balances.find(
      (b) => b.item_name.toLowerCase() === newItem.item_name.toLowerCase(),
    );
    if (existing) {
      await alert("Item sudah ada di saldo awal tahun ini");
      return;
    }

    const now = new Date().toISOString();
    await db.initial_balances.add({
      item_name: newItem.item_name,
      unit: newItem.unit,
      quantity: newItem.quantity,
      unit_price: newItem.unit_price,
      year,
      created_at: now,
      updated_at: now,
    });

    setNewItem({ item_name: "", unit: "", quantity: 0, unit_price: 0 });
    setShowAddForm(false);
    loadData();
  };

  const handleUpdateBalance = async (
    id: number,
    field: keyof InitialBalance,
    value: number | string,
  ) => {
    await db.initial_balances.update(id, {
      [field]: value,
      updated_at: new Date().toISOString(),
    });
    // Update local state for immediate feedback
    setBalances(prev => prev.map(b => b.id === id ? { ...b, [field]: value } : b));
  };

  const handleDelete = async (id: number) => {
    const ok = await confirm("Yakin ingin menghapus item ini?", { destructive: true, confirmLabel: "Ya, Hapus" });
    if (!ok) return;
    await db.initial_balances.delete(id);
    loadData();
  };

  const handleImportFromMaster = async () => {
    const ok = await confirm(`Import semua (${atkItems.length}) item dari Master ATK ke Saldo Awal Tahun ${year}?`);
    if (!ok) return;

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const existingNames = new Set(balances.map(b => b.item_name.toLowerCase()));
      
      const newBalances: any[] = atkItems
        .filter(item => !existingNames.has(item.name.toLowerCase()))
        .map(item => ({
          item_name: item.name,
          unit: item.unit,
          quantity: 0,
          unit_price: 0,
          year: year,
          created_at: now,
          updated_at: now
        }));

      if (newBalances.length > 0) {
        await db.initial_balances.bulkAdd(newBalances);
        await alert(`Berhasil menambahkan ${newBalances.length} item baru ke Saldo Awal.`);
      } else {
        await alert("Semua item Master sudah terdaftar di Saldo Awal tahun ini.");
      }
      
      loadData();
    } catch (err) {
      await alert("Gagal import: " + (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const downloadTemplate = () => {
    // Generate template dari item yang sudah ada di Saldo Awal tahun ini
    const rows = balances.length > 0
      ? balances.map(b => ({
          "Nama Barang": b.item_name,
          "Satuan": b.unit,
          "Jumlah": b.quantity,
          "Harga Satuan": b.unit_price,
        }))
      : [
          { "Nama Barang": "(contoh) KERTAS HVS A4 70GSM", "Satuan": "RIM", "Jumlah": 50, "Harga Satuan": 55000 },
          { "Nama Barang": "(contoh) PENSIL", "Satuan": "PCS", "Jumlah": 120, "Harga Satuan": 3500 },
        ];

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Saldo Awal");
    XLSX.writeFile(wb, `saldo_awal_${year}.xlsx`);
  };

  const formatCurrency = (num: number) => {
    return new Intl.NumberFormat("id-ID", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(num);
  };

  const totalValue = balances.reduce(
    (sum, b) => sum + (Number(b.quantity) || 0) * (Number(b.unit_price) || 0),
    0,
  );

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

      {/* Heading */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">Saldo Awal Persediaan</h1>
          <p className="text-sm text-muted-foreground">Input dan kelola saldo awal persediaan barang per tahun anggaran.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="flex items-center gap-2 rounded-md border bg-background px-3 py-2">
            <Calendar className="h-4 w-4 text-muted-foreground" />
            <select value={year} onChange={(e) => setYear(parseInt(e.target.value))}
              className="bg-transparent text-sm font-semibold focus:outline-none">
              {[2024, 2025, 2026, 2027, 2028].map((y) => <option key={y} value={y}>Tahun {y}</option>)}
            </select>
          </div>
          <Button variant="outline" onClick={downloadTemplate}>
            <Download className="mr-2 h-4 w-4" /> Unduh Data
          </Button>
          <Button variant="outline" onClick={handleImportFromMaster} disabled={saving}>
            Import dari Master
          </Button>
          <Button onClick={() => setShowAddForm(true)}>
            <Plus className="mr-2 h-4 w-4" /> Tambah Item
          </Button>
        </div>
      </div>

      {/* Stat */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Nilai Saldo Awal {year}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">Rp {formatCurrency(totalValue)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Jumlah Item Terdaftar</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">{balances.length} item</div>
          </CardContent>
        </Card>
      </div>

      {/* Table */}
      <Card>
        <CardHeader>
          <CardTitle>Data Saldo Awal {year}</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <div className="overflow-auto max-h-[60vh]">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-background">
                <TableRow>
                  <TableHead className="w-10">No</TableHead>
                  <TableHead>Nama Barang</TableHead>
                  <TableHead className="w-20">Satuan</TableHead>
                  <TableHead className="text-right w-28">Jumlah</TableHead>
                  <TableHead className="text-right w-36">Harga Satuan</TableHead>
                  <TableHead className="text-right w-40">Total Nilai</TableHead>
                  <TableHead className="w-16" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {balances.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-16 text-center">
                      <FileSpreadsheet className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
                      <p className="text-sm text-muted-foreground">Belum ada data saldo awal untuk tahun {year}.</p>
                    </TableCell>
                  </TableRow>
                ) : balances.map((balance, index) => (
                  <TableRow key={balance.id}>
                    <TableCell className="text-center text-muted-foreground">{index + 1}</TableCell>
                    <TableCell className="font-medium">{balance.item_name}</TableCell>
                    <TableCell className="text-muted-foreground">{balance.unit}</TableCell>
                    <TableCell className="text-right">
                      <Input type="number" min={0} value={balance.quantity}
                        onChange={(e) => handleUpdateBalance(balance.id!, "quantity", parseInt(e.target.value) || 0)}
                        className="w-full text-right h-8" />
                    </TableCell>
                    <TableCell className="text-right">
                      <Input type="number" min={0} value={balance.unit_price}
                        onChange={(e) => handleUpdateBalance(balance.id!, "unit_price", parseInt(e.target.value) || 0)}
                        className="w-full text-right h-8" />
                    </TableCell>
                    <TableCell className="text-right font-bold">Rp {formatCurrency(balance.quantity * balance.unit_price)}</TableCell>
                    <TableCell>
                      <Button size="icon" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => handleDelete(balance.id!)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Modal Tambah */}
      {showAddForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <Card className="w-full max-w-md">
            <CardHeader><CardTitle>Tambah Saldo Awal</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>Nama Barang <span className="text-destructive">*</span></Label>
                <select value={newItem.item_name}
                  onChange={(e) => {
                    const selected = atkItems.find(i => i.name === e.target.value);
                    setNewItem({ ...newItem, item_name: e.target.value, unit: selected?.unit || "" });
                  }}
                  className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring">
                  <option value="">-- Pilih Barang --</option>
                  {atkItems.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Satuan</Label>
                  <select value={newItem.unit} onChange={(e) => setNewItem({ ...newItem, unit: e.target.value })}
                    className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring">
                    <option value="">-- Pilih --</option>
                    {UNIT_OPTIONS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Jumlah</Label>
                  <Input type="number" min={0} value={newItem.quantity} onChange={(e) => setNewItem({ ...newItem, quantity: parseInt(e.target.value) || 0 })} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Harga Satuan</Label>
                <Input type="number" min={0} value={newItem.unit_price} onChange={(e) => setNewItem({ ...newItem, unit_price: parseInt(e.target.value) || 0 })} placeholder="0" />
              </div>
              <Separator />
              <div className="flex gap-3">
                <Button variant="outline" className="flex-1" onClick={() => setShowAddForm(false)}>Batal</Button>
                <Button className="flex-1 gap-2" onClick={handleAddItem}><Save className="h-4 w-4" />Simpan</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
