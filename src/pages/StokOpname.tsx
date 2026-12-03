/* eslint-disable react-hooks/exhaustive-deps */
import { useState, useEffect } from "react";
import { db, type StockOpname, type Settings } from "../lib/db";
import { useAuth } from "../context/AuthContext";
import { useDialog } from "../hooks/useDialog";
import Dialog from "../components/Dialog";
import { Save, Calendar, ClipboardCheck, History, Printer, FileSpreadsheet, X } from "lucide-react";
import * as XLSX from "xlsx";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface StockItem {
  item_code?: string;
  item_name: string;
  unit: string;
  system_quantity: number;
  actual_quantity: number;
  difference: number;
  notes: string;
}

export default function StokOpnamePage() {
  const { user } = useAuth();
  const { dialogState, closeDialog, alert } = useDialog();
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [year, setYear] = useState(new Date().getFullYear());
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [existingOpname, setExistingOpname] = useState<StockOpname[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [opnameHistory, setOpnameHistory] = useState<StockOpname[]>([]);

  // SAKTI Bahan Opname states
  const [settings, setSettings] = useState<Settings | null>(null);
  const [showExportModal, setShowExportModal] = useState(false);
  const [filterMode, setFilterMode] = useState<"all" | "active">("all");
  const [docNumber, setDocNumber] = useState("");
  const [opnameDate, setOpnameDate] = useState("");
  const [includeActual, setIncludeActual] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    loadData();
  }, [month, year]);

  const loadData = async () => {
    setLoading(true);

    // Get all ATK items from master
    const masterItems = await db.atk_items.toArray();

    // Get initial balances for this year
    const initialBalances = await db.initial_balances
      .where("year")
      .equals(year)
      .toArray();

    // Get all purchase items
    const purchaseItems = await db.purchase_items.toArray();

    // Get all approved requests from ATK Request system
    const approvedRequests = await db.atk_requests
      .where("status")
      .equals("approved")
      .toArray();
    const requestItemsPromises = approvedRequests.map((req: { id?: number }) =>
      db.atk_request_items.where("request_id").equals(req.id!).toArray(),
    );
    const requestItemsArrays = await Promise.all(requestItemsPromises);
    const requestItems = requestItemsArrays.flat();

    // Get all approved requests from Verifikator/Supervisor workflow
    const approvedRequestsNew = await db.requests
 .where("status")
 .equals("approved")
      .toArray();

    // Get all transfer items
    const [tMasukItems, tKeluarItems] = await Promise.all([
      db.transfer_masuk_items.toArray(),
      db.transfer_keluar_items.toArray(),
    ]);

    // Get existing opname for this month/year
    const allOpnames = await db.stock_opnames.toArray();
    const existing = allOpnames.filter(
      (o: StockOpname) => o.month === month && o.year === year,
    );
    setExistingOpname(existing);

    // Get opname history
    const history = allOpnames.sort((a: StockOpname, b: StockOpname) =>
      b.created_at.localeCompare(a.created_at),
    );
    setOpnameHistory(history);

    // Calculate current system stock for each item
    const stockMap = new Map<string, { unit: string; quantity: number }>();

    // Add initial balances
    for (const balance of initialBalances) {
      const key = balance.item_name.toLowerCase();
      stockMap.set(key, {
        unit: balance.unit,
        quantity: Number(balance.quantity) || 0,
      });
    }

    // Add purchase items (stock IN)
    for (const purchase of purchaseItems) {
      const key = purchase.item_name.toLowerCase();
      const qty = Number(purchase.quantity) || 0;
      if (stockMap.has(key)) {
        stockMap.get(key)!.quantity += qty;
      } else {
        stockMap.set(key, {
          unit: purchase.unit,
          quantity: qty,
        });
      }
    }

    // Subtract ATK request items (stock OUT)
    for (const request of requestItems) {
      const finalName = request.final_item_name || request.item_name;
      const key = finalName.toLowerCase();
      const qty = Number(request.quantity) || 0;
      if (stockMap.has(key)) {
        stockMap.get(key)!.quantity -= qty;
      }
    }

    // Add transfer masuk items (stock IN)
    for (const t of tMasukItems) {
      const key = t.item_name.toLowerCase();
      const qty = Number(t.quantity) || 0;
      if (stockMap.has(key)) {
        stockMap.get(key)!.quantity += qty;
      } else {
        stockMap.set(key, {
          unit: t.unit,
          quantity: qty,
        });
      }
    }

    // Subtract transfer keluar items (stock OUT)
    for (const t of tKeluarItems) {
      const key = t.item_name.toLowerCase();
      const qty = Number(t.quantity) || 0;
      if (stockMap.has(key)) {
        stockMap.get(key)!.quantity -= qty;
      }
    }

    // Subtract verifikator/supervisor requests (stock OUT)
    for (const req of approvedRequestsNew) {
      for (const reqItem of (req.items || [])) {
        const key = reqItem.name.toLowerCase();
        const qty = Number(reqItem.quantity) || 0;
        if (stockMap.has(key)) {
          stockMap.get(key)!.quantity -= qty;
        }
      }
    }

    // Build stock items list
    const items: StockItem[] = [];

    // Include all master items
    for (const master of masterItems) {
      const key = master.name.toLowerCase();
      const stock = stockMap.get(key);
      const existingItem = existing.find(
        (e: StockOpname) => e.item_name.toLowerCase() === key,
      );

      items.push({
        item_code: master.item_code || "",
        item_name: master.name,
        unit: stock?.unit || master.unit,
        system_quantity: stock?.quantity || 0,
        actual_quantity:
          existingItem?.actual_quantity ?? (stock?.quantity || 0),
        difference: existingItem?.difference ?? 0,
        notes: existingItem?.notes || "",
      });
    }

    // Add items from stockMap that are not in master
    for (const [key, value] of stockMap) {
      const existsInMaster = masterItems.some(
        (m: { name: string }) => m.name.toLowerCase() === key,
      );
      if (!existsInMaster) {
        const existingItem = existing.find(
          (e: StockOpname) => e.item_name.toLowerCase() === key,
        );
        items.push({
          item_code: "",
          item_name: key.charAt(0).toUpperCase() + key.slice(1),
          unit: value.unit,
          system_quantity: value.quantity,
          actual_quantity: existingItem?.actual_quantity ?? value.quantity,
          difference: existingItem?.difference ?? 0,
          notes: existingItem?.notes || "",
        });
      }
    }

    // Sort by item_code ascending (matching SAKTI), fallback to item_name
    items.sort((a, b) => {
      if (a.item_code && b.item_code) {
        return a.item_code.localeCompare(b.item_code, undefined, { numeric: true });
      }
      if (a.item_code) return -1;
      if (b.item_code) return 1;
      return a.item_name.localeCompare(b.item_name);
    });

    const sett = await db.settings.get(1);
    setSettings(sett || null);

    const lastDay = new Date(year, month, 0).getDate();
    setOpnameDate(`${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`);

    setStockItems(items);
    setLoading(false);
  };

  const updateActualQuantity = (index: number, value: number) => {
    const updated = [...stockItems];
    updated[index].actual_quantity = value;
    updated[index].difference = value - updated[index].system_quantity;
    setStockItems(updated);
  };

  const updateNotes = (index: number, value: string) => {
    const updated = [...stockItems];
    updated[index].notes = value;
    setStockItems(updated);
  };

  const handleSaveOpname = async () => {
    if (!user) return;

    setSaving(true);
    const now = new Date().toISOString();

    try {
      // Delete existing opname for this month/year first
      for (const existing of existingOpname) {
        await db.stock_opnames.delete(existing.id!);
      }

      // Save new opname data
      for (const item of stockItems) {
        await db.stock_opnames.add({
          item_name: item.item_name,
          unit: item.unit,
          system_quantity: item.system_quantity,
          actual_quantity: item.actual_quantity,
          difference: item.actual_quantity - item.system_quantity,
          month,
          year,
          notes: item.notes || null,
          created_by: user.id!,
          created_at: now,
          updated_at: now,
        });
      }

      await alert("Stok opname berhasil disimpan!");
      loadData();
    } catch (err) {
      await alert("Gagal menyimpan: " + (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const getMonthName = (m: number) => {
    const months = [
      "Januari",
      "Februari",
      "Maret",
      "April",
      "Mei",
      "Juni",
      "Juli",
      "Agustus",
      "September",
      "Oktober",
      "November",
      "Desember",
    ];
    return months[m - 1];
  };

  const getFilteredBahanOpnameItems = () => {
    let list = [...stockItems];
    if (filterMode === "active") {
      list = list.filter(
        (i) => i.system_quantity > 0 || (i.actual_quantity > 0 && i.difference !== 0)
      );
    }
    return list;
  };

  const handlePrintPDF = async () => {
    const list = getFilteredBahanOpnameItems();
    if (list.length === 0) {
      await alert("Tidak ada barang yang sesuai filter untuk dicetak.");
      return;
    }
    setIsPrinting(true);
    setTimeout(() => {
      window.print();
      setIsPrinting(false);
    }, 400);
  };

  const handleExportExcel = async () => {
    const list = getFilteredBahanOpnameItems();
    if (list.length === 0) {
      await alert("Tidak ada barang yang sesuai filter untuk diekspor.");
      return;
    }

    const wb = XLSX.utils.book_new();
    const now = new Date();
    const printDate =
      now.toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }) +
      " " +
      now.toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

    const formattedOpnameDate = opnameDate
      ? new Date(opnameDate).toLocaleDateString("id-ID", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        })
      : ".......................................";

    const data: (string | number)[][] = [
      ["BAHAN OPNAME"],
      [`NO : ${docNumber.trim() || "..................................................."}`],
      [""],
      [
        "KODE UAKPB : 054.01.0100.539164.000.KD",
        "",
        "",
        "",
        `Tanggal Cetak : ${printDate}`,
      ],
      [
        `UAKPB : ${settings?.org_name || "BADAN PUSAT STATISTIK KEPULAUAN SERIBU"}`,
        "",
        "",
        "",
        `Tanggal Opnam : ${formattedOpnameDate}`,
      ],
      [""],
      [
        "No.",
        "Kode Barang",
        "Nama Barang",
        "Satuan",
        "Saldo di Sistem",
        "Hasil Opsik",
      ],
    ];

    list.forEach((item, idx) => {
      data.push([
        idx + 1,
        item.item_code || "-",
        item.item_name,
        item.unit || "-",
        item.system_quantity,
        includeActual ? item.actual_quantity : "",
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(data);

    ws["!cols"] = [
      { wch: 6 },
      { wch: 22 },
      { wch: 45 },
      { wch: 12 },
      { wch: 16 },
      { wch: 16 },
    ];

    XLSX.utils.book_append_sheet(wb, ws, "Bahan Opname");
    const filename = `Bahan_Opname_Fisik_UC_PER014_${year}_${String(month).padStart(2, "0")}.xlsx`;
    XLSX.writeFile(wb, filename);
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  const totalDifference = stockItems.reduce((sum, i) => sum + i.difference, 0);
  const itemsWithDifference = stockItems.filter(
    (i) => i.difference !== 0,
  ).length;

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8">
      <Dialog state={dialogState} onClose={closeDialog} />
      <div className="print:hidden space-y-6">
        {/* Heading */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight">Stok Opname</h1>
            <p className="text-sm text-muted-foreground">Catat stok aktual dan bandingkan dengan stok sistem.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="flex items-center gap-2 rounded-md border bg-background px-3 py-2">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <select value={month} onChange={(e) => setMonth(parseInt(e.target.value))}
                className="bg-transparent text-sm font-semibold focus:outline-none">
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>{getMonthName(i + 1)}</option>
                ))}
              </select>
              <select value={year} onChange={(e) => setYear(parseInt(e.target.value))}
                className="bg-transparent text-sm font-semibold focus:outline-none">
                {[2024, 2025, 2026, 2027, 2028].map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
            <Button variant="outline" onClick={() => setShowHistory(!showHistory)}>
              <History className="mr-2 h-4 w-4" /> Histori
            </Button>
            <Button variant="outline" onClick={() => setShowExportModal(true)}>
              <Printer className="mr-2 h-4 w-4" /> Bahan Opname (SAKTI)
            </Button>
            <Button onClick={handleSaveOpname} disabled={saving}>
              <Save className="mr-2 h-4 w-4" />
              {saving ? "Menyimpan..." : "Simpan Opname"}
            </Button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Periode Opname</CardTitle>
              <ClipboardCheck className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{getMonthName(month)} {year}</div>
              {existingOpname.length > 0 && (
                <p className="text-xs text-green-600 mt-1">✓ Sudah dilakukan</p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Item</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tabular-nums">{stockItems.length}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Item dengan Selisih</CardDescription>
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold tabular-nums ${itemsWithDifference > 0 ? "text-destructive" : ""}`}>
                {itemsWithDifference}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Opname Table */}
        <Card>
          <CardHeader>
            <CardTitle>Data Stok Opname — {getMonthName(month)} {year}</CardTitle>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">No</TableHead>
                  <TableHead>Nama Barang</TableHead>
                  <TableHead className="w-20">Satuan</TableHead>
                  <TableHead className="text-right w-28">Stok Sistem</TableHead>
                  <TableHead className="text-right w-32">Stok Aktual</TableHead>
                  <TableHead className="text-right w-24">Selisih</TableHead>
                  <TableHead className="w-48">Catatan</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stockItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-16 text-center text-muted-foreground">Tidak ada data stok</TableCell>
                  </TableRow>
                ) : stockItems.map((item, index) => (
                  <TableRow key={index}>
                    <TableCell className="text-center text-muted-foreground">{index + 1}</TableCell>
                    <TableCell className="font-medium">{item.item_name}</TableCell>
                    <TableCell className="text-muted-foreground">{item.unit}</TableCell>
                    <TableCell className="text-right text-muted-foreground">
                      {Number(item.system_quantity || 0).toLocaleString("id-ID")}
                    </TableCell>
                    <TableCell>
                      <Input type="number" min={0} value={item.actual_quantity}
                        onChange={(e) => updateActualQuantity(index, parseInt(e.target.value) || 0)}
                        className="w-full text-right h-8" />
                    </TableCell>
                    <TableCell className="text-right">
                      <span className={`font-semibold ${item.difference > 0 ? "text-green-600" : item.difference < 0 ? "text-destructive" : "text-muted-foreground"}`}>
                        {item.difference > 0 && "+"}{item.difference}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Input type="text" value={item.notes} onChange={(e) => updateNotes(index, e.target.value)}
                        className="w-full h-8 text-sm" placeholder="Catatan..." />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* History Section */}
        {showHistory && (
          <Card>
            <CardHeader><CardTitle>Histori Stok Opname</CardTitle></CardHeader>
            <CardContent className="px-0 pb-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Periode</TableHead>
                    <TableHead>Nama Barang</TableHead>
                    <TableHead className="text-right">Stok Sistem</TableHead>
                    <TableHead className="text-right">Stok Aktual</TableHead>
                    <TableHead className="text-right">Selisih</TableHead>
                    <TableHead>Catatan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {opnameHistory.slice(0, 50).map((opname) => (
                    <TableRow key={opname.id}>
                      <TableCell className="text-muted-foreground">{getMonthName(opname.month)} {opname.year}</TableCell>
                      <TableCell className="font-medium">{opname.item_name}</TableCell>
                      <TableCell className="text-right text-muted-foreground">{opname.system_quantity}</TableCell>
                      <TableCell className="text-right text-muted-foreground">{opname.actual_quantity}</TableCell>
                      <TableCell className="text-right">
                        <span className={`font-semibold ${opname.difference > 0 ? "text-green-600" : opname.difference < 0 ? "text-destructive" : "text-muted-foreground"}`}>
                          {opname.difference > 0 && "+"}{opname.difference}
                        </span>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{opname.notes || "-"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </div>

      {/* MODAL CETAK / EKSPOR BAHAN OPNAME (SAKTI) */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 animate-in fade-in zoom-in duration-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
                  <Printer size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-base">Cetak / Ekspor Bahan Opname Fisik</h3>
                  <p className="text-xs text-slate-500">Format Resmi SAKTI (UC_PER014)</p>
                </div>
              </div>
              <button
                onClick={() => setShowExportModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 py-4">
              {/* Opsi Pilihan Barang */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Pilihan Barang:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFilterMode("all")}
                    className={`py-2 px-3 text-xs rounded-xl font-medium border text-left transition-colors ${
                      filterMode === "all"
                        ? "bg-emerald-50 border-emerald-300 text-emerald-800 font-semibold"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Semua Barang ({stockItems.length} item)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode("active")}
                    className={`py-2 px-3 text-xs rounded-xl font-medium border text-left transition-colors ${
                      filterMode === "active"
                        ? "bg-emerald-50 border-emerald-300 text-emerald-800 font-semibold"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Hanya Ada Saldo ({stockItems.filter((i) => i.system_quantity > 0).length} item)
                  </button>
                </div>
              </div>

              {/* Nomor Dokumen */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nomor Dokumen (Opsional):
                </label>
                <input
                  type="text"
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value)}
                  placeholder="NO : ..................................................."
                  className="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              {/* Tanggal Opname */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tanggal Pelaksanaan Opname:
                </label>
                <input
                  type="date"
                  value={opnameDate}
                  onChange={(e) => setOpnameDate(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              {/* Ceklist Hasil Opsik Langsung */}
              <div className="pt-1">
                <label className="flex items-center gap-2.5 cursor-pointer text-xs text-slate-700 select-none">
                  <input
                    type="checkbox"
                    checked={includeActual}
                    onChange={(e) => setIncludeActual(e.target.checked)}
                    className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                  />
                  <span>Tampilkan Hasil Opsik yang sudah diinput sistem</span>
                </label>
                <p className="text-[11px] text-slate-400 mt-1 pl-6">
                  {includeActual
                    ? "Kolom Hasil Opsik akan terisi angka kuantitas aktual dari sistem."
                    : "Kolom Hasil Opsik dikosongkan untuk dicatat manual/tulis tangan saat cek fisik."}
                </p>
              </div>
            </div>

            {/* Tombol Aksi */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors"
              >
                <FileSpreadsheet size={16} />
                Ekspor Excel
              </button>
              <button
                type="button"
                onClick={handlePrintPDF}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 rounded-xl shadow-xs transition-colors"
              >
                <Printer size={16} />
                Cetak PDF (SAKTI)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SAKTI PRINT VIEW (UC_PER014 BAHAN OPNAME) */}
      <div className={`${isPrinting ? "block" : "hidden"} print:block font-sans text-black bg-white w-full`}>
        <style
          dangerouslySetInnerHTML={{
            __html: `
          @media print {
            @page {
              size: portrait;
              margin: 10mm 8mm 10mm 8mm;
            }
            body {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              font-family: Arial, Helvetica, sans-serif !important;
            }
            .print\\:hidden {
              display: none !important;
            }
            thead {
              display: table-header-group !important;
            }
            tr {
              page-break-inside: avoid !important;
            }
          }
        `,
          }}
        />

        {/* Kop Tengah SAKTI */}
        <div className="text-center mb-2">
          <h1 className="text-sm font-bold tracking-wide uppercase">BAHAN OPNAME</h1>
          <p className="text-[10px] font-mono mt-0.5">
            NO : {docNumber.trim() || "..................................................."}
          </p>
        </div>

        {/* Informasi UAKPB & Tanggal (2 Kolom Kiri & Kanan) */}
        <div className="flex justify-between items-start text-[8.5pt] mb-2 leading-relaxed border-b border-black pb-1.5">
          <div>
            <div>
              <span className="font-semibold">KODE UAKPB : </span>054.01.0100.539164.000.KD
            </div>
            <div>
              <span className="font-semibold">UAKPB : </span>
              {settings?.org_name || "BADAN PUSAT STATISTIK KEPULAUAN SERIBU"}
            </div>
          </div>
          <div className="text-right">
            <div>
              <span className="font-semibold">Tanggal Cetak : </span>
              {new Date().toLocaleDateString("id-ID", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
              })}{" "}
              {new Date().toLocaleTimeString("id-ID", {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })}
            </div>
            <div>
              <span className="font-semibold">Tanggal Opnam : </span>
              {opnameDate
                ? new Date(opnameDate).toLocaleDateString("id-ID", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                  })
                : "......................................."}
            </div>
          </div>
        </div>

        {/* Tabel SAKTI 6 Kolom */}
        <table className="w-full border-collapse border border-black text-[8pt]">
          <thead>
            <tr className="bg-slate-50 border-b border-black font-bold">
              <th className="border border-black py-1 px-1 text-center w-7">No.</th>
              <th className="border border-black py-1 px-1.5 text-center w-36">Kode Barang</th>
              <th className="border border-black py-1 px-2 text-left">Nama Barang</th>
              <th className="border border-black py-1 px-1.5 text-center w-16">Satuan</th>
              <th className="border border-black py-1 px-2 text-right w-24">Saldo di Sistem</th>
              <th className="border border-black py-1 px-2 text-right w-24">Hasil Opsik</th>
            </tr>
          </thead>
          <tbody>
            {getFilteredBahanOpnameItems().map((item, idx) => (
              <tr key={idx} className="border-b border-black">
                <td className="border border-black py-0.5 px-1 text-center">{idx + 1}</td>
                <td className="border border-black py-0.5 px-1.5 text-center font-mono">
                  {item.item_code || "-"}
                </td>
                <td className="border border-black py-0.5 px-2 font-medium">{item.item_name}</td>
                <td className="border border-black py-0.5 px-1.5 text-center">{item.unit || "-"}</td>
                <td className="border border-black py-0.5 px-2 text-right font-mono">
                  {item.system_quantity}
                </td>
                <td className="border border-black py-0.5 px-2 text-right font-mono">
                  {includeActual ? item.actual_quantity : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
