import { useEffect, useState, useRef } from "react";
import { db, type TransferKeluarItem, type ATKItem } from "../lib/db";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import * as XLSX from "xlsx";
import { Upload, Download, Trash2, Plus, Save, ArrowLeft, FileText, FileSpreadsheet, Home, Search, X, PackagePlus, CheckCircle } from "lucide-react";
import { useDialog } from "../hooks/useDialog";
import Dialog from "../components/Dialog";
import { Card, CardContent } from "@/components/ui/card";


type ItemRow = Omit<TransferKeluarItem, "id" | "transfer_id">;

export default function NewTransferKeluar() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { dialogState, closeDialog, alert } = useDialog();

  // Header form
  const [documentNumber, setDocumentNumber] = useState("");
  const [documentDate, setDocumentDate] = useState(new Date().toISOString().split("T")[0]);
  const [bookDate, setBookDate] = useState(new Date().toISOString().split("T")[0]);
  const [destinationSatker, setDestinationSatker] = useState("");
  const [notes, setNotes] = useState("");

  // Items
  const [items, setItems] = useState<ItemRow[]>([
    { item_name: "", quantity: 1, unit: "pcs", unit_price: 0, total: 0 },
  ]);

  // BAST File
  const [bastFile, setBastFile] = useState<File | null>(null);
  const bastInputRef = useRef<HTMLInputElement>(null);
  const excelInputRef = useRef<HTMLInputElement>(null);

  const [saving, setSaving] = useState(false);
  const [masterItems, setMasterItems] = useState<(ATKItem & { stock: number })[]>([]);
  const [showItemModal, setShowItemModal] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    loadMasterItems();
  }, []);

  async function loadMasterItems() {
    try {
      const [mItems, pItems, aReqs, aReqItems, rNew, initBals, tMasukItems, tKeluarItems] = await Promise.all([
        db.atk_items.toArray(),
        db.purchase_items.toArray(),
        db.atk_requests.where("status").equals("approved").toArray(),
        db.atk_request_items.toArray(),
        db.requests.where("status").anyOf(["approved","diserahkan"]).toArray(),
        db.initial_balances.where("year").equals(new Date().getFullYear()).toArray(),
        db.transfer_masuk_items.toArray(),
        db.transfer_keluar_items.toArray(),
      ]);

      const stockMap = new Map<string, number>();
      const add = (name: string, qty: any) => {
        if (!name) return;
        const key = name.trim().toLowerCase();
        stockMap.set(key, (stockMap.get(key) || 0) + (Number(qty) || 0));
      };
      const sub = (name: string, qty: any) => {
        if (!name) return;
        const key = name.trim().toLowerCase();
        stockMap.set(key, (stockMap.get(key) || 0) - (Number(qty) || 0));
      };

      initBals.forEach((b: any) => add(b.item_name, b.quantity));
      pItems.forEach((pi: any) => add(pi.item_name, pi.quantity));
      tMasukItems.forEach((ti: any) => add(ti.item_name, ti.quantity));
      tKeluarItems.forEach((ti: any) => sub(ti.item_name, ti.quantity));

      const appIds = new Set(aReqs.map((r: any) => r.id));
      aReqItems.forEach((ri: any) => {
        if (appIds.has(ri.request_id)) sub(ri.final_item_name || ri.item_name, ri.quantity);
      });
      rNew.forEach((r: any) => (r.items || []).forEach((ri: any) => sub(ri.name, ri.quantity)));

      // Gabungkan seluruh katalog item dari Master ATK, Transfer Masuk, Pembelian, dan Saldo Awal
      const itemCatalog = new Map<string, { id?: number; item_code?: string; name: string; unit: string }>();

      mItems.forEach((m: any) => {
        if (m && m.name) {
          itemCatalog.set(m.name.trim().toLowerCase(), {
            id: m.id,
            item_code: m.item_code || "",
            name: m.name.trim(),
            unit: m.unit || "pcs",
          });
        }
      });

      tMasukItems.forEach((ti: any) => {
        if (ti && ti.item_name) {
          const key = ti.item_name.trim().toLowerCase();
          if (!itemCatalog.has(key)) {
            itemCatalog.set(key, {
              id: -(itemCatalog.size + 1),
              item_code: "TM",
              name: ti.item_name.trim(),
              unit: ti.unit || "pcs",
            });
          }
        }
      });

      pItems.forEach((pi: any) => {
        if (pi && pi.item_name) {
          const key = pi.item_name.trim().toLowerCase();
          if (!itemCatalog.has(key)) {
            itemCatalog.set(key, {
              id: -(itemCatalog.size + 1),
              item_code: "BELI",
              name: pi.item_name.trim(),
              unit: pi.unit || "pcs",
            });
          }
        }
      });

      initBals.forEach((bi: any) => {
        if (bi && bi.item_name) {
          const key = bi.item_name.trim().toLowerCase();
          if (!itemCatalog.has(key)) {
            itemCatalog.set(key, {
              id: -(itemCatalog.size + 1),
              item_code: "SA",
              name: bi.item_name.trim(),
              unit: bi.unit || "pcs",
            });
          }
        }
      });

      // Filter HANYA barang yang memiliki stok > 0
      const withStock = Array.from(itemCatalog.values()).map((item: any) => ({
        ...item,
        stock: stockMap.get(item.name.toLowerCase()) || 0,
      })).filter((m: any) => m.stock > 0);

      setMasterItems(withStock);
    } catch (err) {
      console.error("Error loading master items with stock:", err);
    }
  }

  const addRow = () => {
    setItems([...items, { item_name: "", quantity: 1, unit: "pcs", unit_price: 0, total: 0 }]);
  };

  const removeRow = async (index: number) => {
    if (items.length === 1) {
      await alert("Minimal harus ada 1 barang");
      return;
    }
    setItems(items.filter((_, i) => i !== index));
  };

  const updateItem = (index: number, field: keyof ItemRow, value: string | number) => {
    const updated = [...items];
    updated[index] = { ...updated[index], [field]: value };
    if (field === "quantity" || field === "unit_price") {
      updated[index].total = Number(updated[index].quantity) * Number(updated[index].unit_price);
    }
    setItems(updated);
  };

  const openItemSelector = (index: number) => {
    setSelectedIndex(index);
    setSearchQuery("");
    setShowItemModal(true);
  };

  const selectItem = (atk: ATKItem) => {
    const updated = [...items];
    updated[selectedIndex] = {
      ...updated[selectedIndex],
      item_name: atk.name,
      unit: atk.unit,
    };
    setItems(updated);
    setShowItemModal(false);
  };

  const handleExcelImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data);
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const jsonData = XLSX.utils.sheet_to_json(worksheet) as Array<{
        "Nama Barang": string;
        Jumlah: number;
        Satuan: string;
        "Harga Satuan": number;
      }>;

      const importedItems: ItemRow[] = jsonData.map((row) => ({
        item_name: String(row["Nama Barang"] || ""),
        quantity: Number(row["Jumlah"] || 0),
        unit: String(row["Satuan"] || "pcs"),
        unit_price: Number(row["Harga Satuan"] || 0),
        total: Number(row["Jumlah"] || 0) * Number(row["Harga Satuan"] || 0),
      }));

      if (importedItems.length > 0) {
        setItems(importedItems);
        await alert(`Berhasil import ${importedItems.length} item`);
      }
    } catch (err) {
      await alert("Gagal import Excel: " + (err as Error).message);
    } finally {
      if (excelInputRef.current) excelInputRef.current.value = "";
    }
  };

  const downloadTemplate = () => {
    const template = [
      { "Nama Barang": "Kertas HVS A4", Jumlah: 10, Satuan: "rim", "Harga Satuan": 45000 },
      { "Nama Barang": "Pulpen Biru", Jumlah: 50, Satuan: "pcs", "Harga Satuan": 2500 },
    ];
    const ws = XLSX.utils.json_to_sheet(template);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template");
    XLSX.writeFile(wb, "Template_Import_Transfer_Keluar.xlsx");
  };

  const handleFileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!documentNumber.trim()) { await alert("Nomor BAST harus diisi"); return; }
    if (!destinationSatker.trim()) { await alert("Satker penerima harus diisi"); return; }
    if (!bastFile) { await alert("File BAST wajib diunggah"); return; }

    const validItems = items.filter((item) => item.item_name.trim() && item.quantity > 0);
    if (validItems.length === 0) { await alert("Minimal harus ada 1 barang valid"); return; }

    setSaving(true);
    try {
      let bastBase64 = await handleFileToBase64(bastFile);
      let bastFilename = bastFile.name;
      const totalAmount = validItems.reduce((sum, item) => sum + item.total, 0);

      const transferId = await db.transfer_keluar.add({
        document_number: documentNumber,
        transfer_date: bookDate, // legacy fallback
        document_date: documentDate,
        book_date: bookDate,
        destination_satker: destinationSatker,
        total_amount: totalAmount,
        bast_file: bastBase64,
        bast_filename: bastFilename,
        notes: notes || null,
        created_by: user.id!,
        created_at: new Date().toISOString(),
      });

      for (const item of validItems) {
        await db.transfer_keluar_items.add({
          transfer_id: transferId as number,
          item_name: item.item_name,
          quantity: Number(item.quantity),
          unit: item.unit,
          unit_price: Number(item.unit_price),
          total: Number(item.total),
        });
      }

      await alert("Transfer Keluar berhasil disimpan!");
      navigate("/app/transfer-keluar");
    } catch (err) {
      await alert("Gagal menyimpan: " + (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const formatCurrency = (num: number) => {
    return new Intl.NumberFormat("id-ID", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(num);
  };

  const selectedItems = items.filter((item) => item.item_name.trim() && Number(item.quantity) > 0);
  const totalQuantity = selectedItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const totalAmount = selectedItems.reduce((sum, item) => sum + (Number(item.total) || 0), 0);

  return (
    <div className="min-w-0 w-full max-w-full flex-1 space-y-4 overflow-x-hidden p-4 md:p-5">
      <Dialog state={dialogState} onClose={closeDialog} />

      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => navigate("/app/transfer-keluar")} className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800">
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Input Transfer Keluar</h1>
        </div>
        <p className="pl-11 text-sm text-muted-foreground">Isi detail dokumen, rincian barang keluar, dan unggah dokumen BAST.</p>
      </div>

      <Card className="min-w-0 w-full max-w-full overflow-hidden">
        <CardContent className="min-w-0 max-w-full overflow-hidden pt-6">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Detail Dokumen */}
            <section className="min-w-0 space-y-4">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700"><FileText size={21} /></div>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">Detail Dokumen BAST & Tanggal SAKTI</h2>
                  <p className="text-xs text-slate-500">Lengkapi identitas dokumen transfer keluar.</p>
                </div>
              </div>
              <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Nomor BAST <span className="text-red-500">*</span></label>
                  <input type="text" value={documentNumber} onChange={(e) => setDocumentNumber(e.target.value)} placeholder="BAST-TK-001" required className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Satker Penerima <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <Home className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input type="text" value={destinationSatker} onChange={(e) => setDestinationSatker(e.target.value)} placeholder="Contoh: BPS Kabupaten X" required className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm font-medium text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
                  </div>
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Tanggal Dokumen (BAST) <span className="text-red-500">*</span></label>
                  <input type="date" value={documentDate} onChange={(e) => setDocumentDate(e.target.value)} required className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
                </div>
                <div className="min-w-0">
                  <label className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-600"><span>Tanggal Buku (SAKTI)</span><span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">SAKTI</span></label>
                  <input type="date" value={bookDate} onChange={(e) => setBookDate(e.target.value)} required className="h-10 w-full rounded-xl border border-indigo-200 px-3 text-sm font-medium text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" />
                </div>
              </div>
            </section>

            {/* Import Excel */}
            <section className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-green-100 text-green-700"><FileSpreadsheet size={21} /></div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-slate-800">Import Data Excel</h2>
                  <p className="text-xs text-slate-500">Unggah rincian barang dari file Excel atau unduh template.</p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button type="button" onClick={() => excelInputRef.current?.click()} className="inline-flex h-9 items-center gap-2 rounded-lg bg-green-600 px-3 text-xs font-bold text-white transition-colors hover:bg-green-700"><Upload size={15} />Import Excel</button>
                <button type="button" onClick={downloadTemplate} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100"><Download size={15} />Template</button>
                <input ref={excelInputRef} type="file" accept=".xlsx,.xls" onChange={handleExcelImport} className="hidden" />
              </div>
            </section>

            {/* Rincian Barang dan Ringkasan */}
            <div className="grid w-full min-w-0 grid-cols-1 items-stretch gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.8fr)]">
              <section className="w-full min-w-0 space-y-3 overflow-hidden rounded-2xl border-2 border-blue-200 bg-blue-50/40 px-2 py-2 sm:px-3 sm:py-3">
                <div className="flex min-w-0 w-full flex-col items-start gap-3">
                  <div className="flex min-w-0 w-full items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm"><PackagePlus size={26} strokeWidth={2.2} /></div>
                    <div className="min-w-0">
                      <h2 className="text-lg font-extrabold text-slate-900">Daftar Rincian Barang Keluar</h2>
                      <p className="mt-0.5 text-sm text-slate-600">Pilih barang yang akan dikeluarkan, tentukan jumlah, dan masukkan estimasi harga.</p>
                    </div>
                  </div>
                  <span className="inline-flex w-fit items-center rounded-full border border-blue-200 bg-white px-3 py-1.5 text-sm font-bold text-blue-800">{selectedItems.length} barang diinput</span>
                </div>

                <div className="min-w-0 w-full space-y-3">
                  {items.map((item, index) => (
                    <div key={index} className="w-full min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
                      <div className="mb-2 flex min-w-0 items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-100 text-sm font-extrabold text-blue-800">{index + 1}</span>
                          <span className="text-sm font-bold text-slate-800">Barang ke-{index + 1}</span>
                        </div>
                        <button type="button" onClick={() => removeRow(index)} disabled={items.length === 1} aria-label={`Hapus barang ke-${index + 1}`} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-30"><Trash2 size={17} /><span>Hapus</span></button>
                      </div>

                      <div className="grid min-w-0 grid-cols-1 gap-2.5 lg:grid-cols-[minmax(0,3fr)_minmax(180px,1fr)] lg:items-stretch">
                        <div className="grid min-w-0 grid-cols-2 grid-rows-[auto_auto] items-end gap-x-2.5 gap-y-2">
                          <button type="button" onClick={() => openItemSelector(index)} className={`col-span-2 flex min-h-[48px] w-full min-w-0 items-center gap-2.5 rounded-lg border-2 px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-200 ${item.item_name ? "border-green-300 bg-green-50 hover:bg-green-100" : "border-blue-300 bg-blue-50 hover:border-blue-500 hover:bg-blue-100"}`}>
                            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${item.item_name ? "bg-green-600 text-white" : "bg-blue-600 text-white"}`}>{item.item_name ? <CheckCircle size={18} /> : <Search size={18} />}</span>
                            <span className="min-w-0 flex-1"><span className="block text-[10px] font-bold uppercase leading-3 tracking-wide text-slate-600">{item.item_name ? "Barang terpilih" : "Pilih nama barang"}</span><span className={`mt-0.5 block break-words text-xs font-bold leading-tight ${item.item_name ? "text-green-900" : "text-blue-800"}`}>{item.item_name || "Tekan di sini untuk memilih barang"}</span></span>
                            <span className="shrink-0 text-[10px] font-bold text-blue-700">{item.item_name ? "Ubah" : "Pilih"} ›</span>
                          </button>
                          <div className="min-w-0"><label className="mb-0 block text-[10px] font-bold leading-3 text-slate-700">Jumlah</label><input type="number" min="1" value={item.quantity} onChange={(e) => updateItem(index, "quantity", parseInt(e.target.value) || 0)} className="h-9 w-full rounded-lg border-2 border-slate-300 px-2 text-center text-xs font-bold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" /></div>
                          <div className="min-w-0"><label className="mb-0 block text-[10px] font-bold leading-3 text-slate-700">Satuan</label><div className="flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-700">{item.unit || "—"}</div></div>
                        </div>
                        <div className="grid min-w-0 grid-cols-1 grid-rows-2 gap-2">
                          <div className="min-w-0"><label className="mb-0 block text-[10px] font-bold leading-3 text-slate-700">Estimasi Harga Satuan (Rp)</label><input type="number" min="0" value={item.unit_price} onChange={(e) => updateItem(index, "unit_price", parseInt(e.target.value) || 0)} className="h-9 w-full min-w-0 rounded-lg border-2 border-slate-300 px-2.5 text-right text-xs font-bold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" /></div>
                          <div className="min-w-0"><label className="mb-0 block text-[10px] font-bold leading-3 text-slate-700">Subtotal</label><div className="flex h-9 min-w-0 items-center justify-end rounded-lg border border-slate-100 bg-slate-50 px-2.5"><span className="min-w-0 break-words text-right text-[11px] font-extrabold leading-tight text-slate-900">Rp {formatCurrency(item.total)}</span></div></div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <button type="button" onClick={addRow} className="flex min-h-[50px] w-full min-w-0 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-blue-400 bg-white px-4 py-3 text-sm font-extrabold text-blue-700 transition-colors hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200"><Plus size={20} strokeWidth={2.5} />Tambah Barang Lain</button>
              </section>

              <aside className="flex h-full min-h-0 w-full min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="mb-4 flex items-center gap-3 border-b border-slate-100 pb-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700"><FileText size={22} /></div>
                  <div className="min-w-0"><h3 className="text-base font-extrabold text-slate-900">Ringkasan Transfer Keluar</h3><p className="text-xs text-slate-500">Periksa kembali rincian barang yang akan ditransfer keluar.</p></div>
                </div>
                <div className="mb-4 grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-blue-50 px-3 py-4"><p className="text-xs font-semibold text-blue-700">Jenis barang</p><p className="mt-1 text-2xl font-extrabold text-blue-900">{selectedItems.length}</p></div>
                  <div className="rounded-xl bg-indigo-50 px-3 py-4"><p className="text-xs font-semibold text-indigo-700">Total jumlah</p><p className="mt-1 text-2xl font-extrabold text-indigo-900">{formatCurrency(totalQuantity)}</p></div>
                </div>
                <div className="flex min-h-0 flex-1 flex-col space-y-2">
                  <p className="text-sm font-bold text-slate-700">Barang yang dikeluarkan</p>
                  {selectedItems.length === 0 ? (
                    <div className="flex min-h-[112px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-5 text-center"><span className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-blue-600"><PackagePlus size={18} /></span><p className="text-sm font-semibold text-slate-600">Belum ada barang dipilih</p><p className="mt-1 text-xs text-slate-400">Pilih barang yang akan dikeluarkan untuk melihat rincian di sini.</p></div>
                  ) : (
                    <div className="flex min-h-[120px] min-w-0 flex-1 flex-col gap-2 overflow-y-auto pr-1">
                      {items.map((item, index) => item.item_name.trim() && item.quantity > 0 ? (
                        <div key={`${item.item_name}-${index}`} className="flex min-h-[68px] min-w-0 items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                          <div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-sm font-extrabold text-indigo-700">{index + 1}</span><div className="min-w-0"><p className="break-words text-sm font-bold text-slate-800">{item.item_name}</p><p className="mt-1 text-xs text-slate-500">{formatCurrency(item.quantity)} {item.unit} × Rp {formatCurrency(item.unit_price)}</p></div></div>
                          <span className="shrink-0 text-right text-xs font-extrabold text-slate-800">Rp {formatCurrency(item.total)}</span>
                        </div>
                      ) : null)}
                    </div>
                  )}
                </div>
                <div className="mt-4 rounded-xl bg-blue-50 p-3"><p className="text-xs font-semibold text-blue-700">Total Transfer Keluar</p><p className="mt-1 break-words text-xl font-extrabold text-blue-900">Rp {formatCurrency(totalAmount)}</p></div>
              </aside>
            </div>

            {/* Dokumen BAST dan Catatan */}
            <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
              <section className="min-w-0 space-y-3">
                <label className="block text-sm font-bold text-slate-700">Upload Dokumen BAST <span className="text-red-500">*</span></label>
                <button type="button" onClick={() => bastInputRef.current?.click()} className="flex min-h-[150px] w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-5 text-center transition-colors hover:border-blue-400 hover:bg-blue-50">
                  <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100 text-blue-700"><Upload size={24} /></span>
                  <span className="break-all text-sm font-bold text-slate-700">{bastFile ? bastFile.name : "Pilih file dokumen BAST"}</span>
                  <span className="mt-1 text-xs text-slate-500">PDF, JPG, JPEG, PNG</span>
                </button>
                <input ref={bastInputRef} type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setBastFile(e.target.files?.[0] || null)} className="hidden" required />
              </section>
              <section className="min-w-0 space-y-3">
                <label className="block text-sm font-bold text-slate-700">Catatan Tambahan</label>
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={5} placeholder="Tambahkan catatan jika diperlukan..." className="min-h-[150px] w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
              </section>
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => navigate("/app/transfer-keluar")} className="min-h-11 rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-bold text-slate-600 transition-colors hover:bg-slate-50">Batal</button>
              <button type="submit" disabled={saving} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-7 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
                {saving ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Save size={18} />}
                {saving ? "Menyimpan..." : "Simpan Transfer Keluar"}
              </button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Modal Pilih Master ATK */}
      {showItemModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700"><Search size={21} /></div><div><h3 className="text-lg font-bold text-slate-800">Pilih Master ATK</h3><p className="text-xs text-slate-500">Pilih barang untuk Transfer Keluar.</p></div></div>
              <button type="button" onClick={() => setShowItemModal(false)} className="rounded-full p-2 text-slate-400 transition-colors hover:bg-slate-100"><X size={22} /></button>
            </div>
            <div className="border-b border-slate-100 p-4"><div className="relative"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={19} /><input autoFocus type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Cari nama barang atau kode barang..." className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-11 pr-4 text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div></div>
            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {masterItems.filter(i => i.name.toLowerCase().includes(searchQuery.toLowerCase()) || (i.item_code && i.item_code.toLowerCase().includes(searchQuery.toLowerCase()))).map((atk) => (
                <button key={atk.id} type="button" onClick={() => selectItem(atk)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition-colors hover:border-blue-300 hover:bg-blue-50">
                  <div className="min-w-0"><p className="break-words text-sm font-bold text-slate-800">{atk.name}</p><p className="mt-1 text-xs text-slate-500">{atk.item_code || "TANPA KODE"} · Satuan: {atk.unit} · Stok tersedia: {new Intl.NumberFormat("id-ID").format(atk.stock)} {atk.unit}</p></div>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-700"><Plus size={19} /></span>
                </button>
              ))}
              {masterItems.filter(i => i.name.toLowerCase().includes(searchQuery.toLowerCase()) || (i.item_code && i.item_code.toLowerCase().includes(searchQuery.toLowerCase()))).length === 0 && (
                <div className="py-10 text-center"><div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400"><Search size={26} /></div><p className="text-sm font-bold text-slate-600">Barang tidak ditemukan atau stok kosong</p><p className="mt-1 text-xs text-slate-400">Hanya barang dengan sisa stok lebih dari 0 yang dapat ditransfer keluar.</p></div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
