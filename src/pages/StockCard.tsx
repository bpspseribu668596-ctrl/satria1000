import { useState, useEffect, useRef } from "react";
import { db, type ATKItem, type InitialBalance, type User, type Purchase, type ATKRequestItem, type TransferMasuk, type TransferKeluar } from "../lib/db";
import { Printer, FileSpreadsheet, Search, X, Download, ChevronDown } from "lucide-react";
import { processFifoTransactions, type RawStockTx, type CalculatedStockTx as StockTransaction } from "../lib/stockCalculations";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import * as XLSX from "xlsx-js-style";

type RawStockTransaction = RawStockTx;

interface PrintBatchItem {
  item: ATKItem;
  transactions: StockTransaction[];
}

export default function StockCard() {
  const [atkItems, setAtkItems] = useState<ATKItem[]>([]);
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [transactions, setTransactions] = useState<StockTransaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedItem, setSelectedItem] = useState<ATKItem | null>(null);
  const [printBatch, setPrintBatch] = useState<PrintBatchItem[]>([]);
  const [isPrintingAll, setIsPrintingAll] = useState(false);
  
  // Export dropdown
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  
  // Search states for combobox
  const [searchQuery, setSearchQuery] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadATKItems().then((items: ATKItem[]) => {
      const params = new URLSearchParams(window.location.search);
      const urlItemId = params.get("item_id");
      if (urlItemId) {
        const idNum = Number(urlItemId);
        setSelectedItemId(idNum);
        const it = items.find((i: ATKItem) => i.id === idNum);
        if (it) {
          setSearchQuery(it.name);
        }
      }
    });
    const now = new Date();
    setDateFrom(`${now.getFullYear()}-01-01`);
    setDateTo(`${now.getFullYear()}-12-31`);
    
    // Close dropdown when clicking outside
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (selectedItemId) {
      loadStockCard();
    }
  }, [selectedItemId]);

  const loadATKItems = async () => {
    const items = await db.atk_items.toArray();
    setAtkItems(items);
    return items;
  };

  const loadStockCard = async () => {
    if (!selectedItemId) return;
    setLoading(true);
    setTransactions([]);

    try {
      const item = await db.atk_items.get(selectedItemId);
      setSelectedItem(item || null);

      if (!item) throw new Error("Barang tidak ditemukan");

      const year = dateFrom
        ? parseInt(dateFrom.split("-")[0])
        : new Date().getFullYear();

      const allBalances = await db.initial_balances.toArray();
      const initialBalance = allBalances.find(
        (b: InitialBalance) => b.item_name === item.name && b.year === year
      );

      const [
        purchases,
        pItems,
        aRequestsAtk,
        rItemsAtk,
        aRequestsNew,
        tMasukItems,
        tMasukHeaders,
        tKeluarItems,
        tKeluarHeaders,
        users
      ] = await Promise.all([
        db.purchases.toArray(),
        db.purchase_items.toArray(),
        db.atk_requests.where("status").equals("approved").toArray(),
        db.atk_request_items.toArray(),
        db.requests.where("status").anyOf(["approved","diserahkan"]).toArray(),
        db.transfer_masuk_items.toArray(),
        db.transfer_masuk.toArray(),
        db.transfer_keluar_items.toArray(),
        db.transfer_keluar.toArray(),
        db.users.toArray()
      ]);

      const allTx: RawStockTransaction[] = [];

      for (const pi of pItems) {
        if (pi.item_name.toLowerCase() === item.name.toLowerCase()) {
          const p = purchases.find((x: Purchase) => x.id === pi.purchase_id);
          if (p) {
            const bDate = (p.book_date || p.purchase_date || "").slice(0, 10);
            const dDate = (p.document_date || p.purchase_date || "").slice(0, 10);
            if ((!dateFrom || bDate >= dateFrom) && (!dateTo || bDate <= dateTo)) {
              allTx.push({
                date: bDate,
                docDate: dDate,
                noDoc: p.document_number,
                keterangan: "Pembelian",
                unit: Number(pi.quantity) || 0,
                harga: Number(pi.unit_price) || 0,
                jumlah: Number(pi.total) || 0,
                type: "masuk",
              });
            }
          }
        }
      }

      for (const req of aRequestsAtk) {
        const items = rItemsAtk.filter((ri: ATKRequestItem) => ri.request_id === req.id);
        for (const ri of items) {
          const finalName = ri.final_item_name || ri.item_name;
          if (finalName.toLowerCase() === item.name.toLowerCase()) {
            const txDate = (req.created_at || "").slice(0, 10);
            if ((!dateFrom || txDate >= dateFrom) && (!dateTo || txDate <= dateTo)) {
              const requester = users.find((u: User) => u.id === req.requester_id);
              allTx.push({
                date: txDate,
                docDate: txDate,
                noDoc: req.document_number,
                keterangan: requester?.bagian || "Request",
                unit: Number(ri.quantity) || 0,
                harga: 0,
                jumlah: 0,
                type: "keluar",
              });
            }
          }
        }
      }

      for (const req of aRequestsNew) {
        for (const reqItem of (req.items || [])) {
          if (reqItem.name.toLowerCase() === item.name.toLowerCase()) {
            const bDate = (req.book_date || req.submission_date || req.created_at || "").slice(0, 10);
            const dDate = (req.document_date || req.submission_date || req.created_at || "").slice(0, 10);
            if ((!dateFrom || bDate >= dateFrom) && (!dateTo || bDate <= dateTo)) {
              const requester = users.find((u: User) => u.id === req.requester_id);
              allTx.push({
                date: bDate,
                docDate: dDate,
                noDoc: req.document_number,
                keterangan: requester?.bagian || "Permintaan",
                unit: Number(reqItem.quantity) || 0,
                harga: 0,
                jumlah: 0,
                type: "keluar",
              });
            }
          }
        }
      }

      for (const tmi of tMasukItems) {
        if (tmi.item_name.toLowerCase() === item.name.toLowerCase()) {
          const h = tMasukHeaders.find((x: TransferMasuk) => x.id === tmi.transfer_id);
          if (h) {
            const bDate = (h.book_date || h.transfer_date || "").slice(0, 10);
            const dDate = (h.document_date || h.transfer_date || "").slice(0, 10);
            if ((!dateFrom || bDate >= dateFrom) && (!dateTo || bDate <= dateTo)) {
              allTx.push({
                date: bDate,
                docDate: dDate,
                noDoc: h.document_number,
                keterangan: `Transfer Masuk (${h.source_satker})`,
                unit: Number(tmi.quantity) || 0,
                harga: Number(tmi.unit_price) || 0,
                jumlah: Number(tmi.total) || 0,
                type: "masuk",
              });
            }
          }
        }
      }

      for (const tki of tKeluarItems) {
        if (tki.item_name.toLowerCase() === item.name.toLowerCase()) {
          const h = tKeluarHeaders.find((x: TransferKeluar) => x.id === tki.transfer_id);
          if (h) {
            const bDate = (h.book_date || h.transfer_date || "").slice(0, 10);
            const dDate = (h.document_date || h.transfer_date || "").slice(0, 10);
            if ((!dateFrom || bDate >= dateFrom) && (!dateTo || bDate <= dateTo)) {
              allTx.push({
                date: bDate,
                docDate: dDate,
                noDoc: h.document_number,
                keterangan: `Transfer Keluar (${h.destination_satker})`,
                unit: Number(tki.quantity) || 0,
                harga: 0,
                jumlah: 0,
                type: "keluar",
              });
            }
          }
        }
      }

      const txList = processFifoTransactions(allTx, initialBalance, dateFrom);
      setTransactions(txList);
    } catch (err) {
      console.error("Error loading stock card:", err);
      alert("Gagal memuat kartu stok: " + (err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handlePrintAll = async () => {
    setLoading(true);
    setPrintBatch([]);
    setIsPrintingAll(true);

    try {
      const [
        atkItemsAll,
        purchases,
        pItems,
        aRequestsAtk,
        rItemsAtk,
        aRequestsNew,
        tMasukItems,
        tMasukHeaders,
        tKeluarItems,
        tKeluarHeaders,
        users,
        allBalances
      ] = await Promise.all([
        db.atk_items.toArray(),
        db.purchases.toArray(),
        db.purchase_items.toArray(),
        db.atk_requests.where("status").equals("approved").toArray(),
        db.atk_request_items.toArray(),
        db.requests.where("status").anyOf(["approved","diserahkan"]).toArray(),
        db.transfer_masuk_items.toArray(),
        db.transfer_masuk.toArray(),
        db.transfer_keluar_items.toArray(),
        db.transfer_keluar.toArray(),
        db.users.toArray(),
        db.initial_balances.toArray()
      ]);

      const batchesToPrint: PrintBatchItem[] = [];
      const year = dateFrom
        ? parseInt(dateFrom.split("-")[0])
        : new Date().getFullYear();

      for (const item of atkItemsAll) {
        // Collect transactions for this item
        const allTx: RawStockTransaction[] = [];

        // 1. Purchase Items
        for (const pi of pItems) {
          if (pi.item_name.toLowerCase() === item.name.toLowerCase()) {
            const p = purchases.find((x: Purchase) => x.id === pi.purchase_id);
            if (p) {
              const bDate = p.book_date || p.purchase_date;
              const dDate = p.document_date || p.purchase_date;
              if ((!dateFrom || bDate >= dateFrom) && (!dateTo || bDate <= dateTo)) {
                allTx.push({
                  date: bDate,
                  docDate: dDate,
                  noDoc: p.document_number,
                  keterangan: "Pembelian",
                  unit: Number(pi.quantity) || 0,
                  harga: Number(pi.unit_price) || 0,
                  jumlah: Number(pi.total) || 0,
                  type: "masuk",
                });
              }
            }
          }
        }

        // 2. ATK Requests
        for (const req of aRequestsAtk) {
          const items = rItemsAtk.filter((ri: ATKRequestItem) => ri.request_id === req.id);
          for (const ri of items) {
            const finalName = ri.final_item_name || ri.item_name;
            if (finalName.toLowerCase() === item.name.toLowerCase()) {
              const txDate = req.created_at.split("T")[0];
              if ((!dateFrom || txDate >= dateFrom) && (!dateTo || txDate <= dateTo)) {
                const requester = users.find((u: User) => u.id === req.requester_id);
                allTx.push({
                  date: txDate,
                  docDate: txDate,
                  noDoc: req.document_number,
                  keterangan: requester?.bagian || "Request",
                  unit: Number(ri.quantity) || 0,
                  harga: 0,
                  jumlah: 0,
                  type: "keluar",
                });
              }
            }
          }
        }

        // 3. New requests
        for (const req of aRequestsNew) {
          for (const reqItem of (req.items || [])) {
            if (reqItem.name.toLowerCase() === item.name.toLowerCase()) {
              const bDate = req.book_date || req.submission_date || req.created_at.split("T")[0];
              const dDate = req.document_date || req.submission_date || req.created_at.split("T")[0];
              if ((!dateFrom || bDate >= dateFrom) && (!dateTo || bDate <= dateTo)) {
                const requester = users.find((u: User) => u.id === req.requester_id);
                allTx.push({
                  date: bDate,
                  docDate: dDate,
                  noDoc: req.document_number,
                  keterangan: requester?.bagian || "Permintaan",
                  unit: Number(reqItem.quantity) || 0,
                  harga: 0,
                  jumlah: 0,
                  type: "keluar",
                });
              }
            }
          }
        }

        // 4. Transfer Masuk Items
        for (const tmi of tMasukItems) {
          if (tmi.item_name.toLowerCase() === item.name.toLowerCase()) {
            const h = tMasukHeaders.find((x: TransferMasuk) => x.id === tmi.transfer_id);
            if (h) {
              const bDate = h.book_date || h.transfer_date;
              const dDate = h.document_date || h.transfer_date;
              if ((!dateFrom || bDate >= dateFrom) && (!dateTo || bDate <= dateTo)) {
                allTx.push({
                  date: bDate,
                  docDate: dDate,
                  noDoc: h.document_number,
                  keterangan: `Transfer Masuk (${h.source_satker})`,
                  unit: Number(tmi.quantity) || 0,
                  harga: Number(tmi.unit_price) || 0,
                  jumlah: Number(tmi.total) || 0,
                  type: "masuk",
                });
              }
            }
          }
        }

        // 5. Transfer Keluar Items
        for (const tki of tKeluarItems) {
          if (tki.item_name.toLowerCase() === item.name.toLowerCase()) {
            const h = tKeluarHeaders.find((x: TransferKeluar) => x.id === tki.transfer_id);
            if (h) {
              const bDate = h.book_date || h.transfer_date;
              const dDate = h.document_date || h.transfer_date;
              if ((!dateFrom || bDate >= dateFrom) && (!dateTo || bDate <= dateTo)) {
                allTx.push({
                  date: bDate,
                  docDate: dDate,
                  noDoc: h.document_number,
                  keterangan: `Transfer Keluar (${h.destination_satker})`,
                  unit: Number(tki.quantity) || 0,
                  harga: 0,
                  jumlah: 0,
                  type: "keluar",
                });
              }
            }
          }
        }

        // ONLY print if there are actual transactions in the period!
        if (allTx.length === 0) {
          continue;
        }

        const initialBalance = allBalances.find(
          (b: InitialBalance) => b.item_name === item.name && b.year === year
        );

        const txList = processFifoTransactions(allTx, initialBalance, dateFrom);
        batchesToPrint.push({ item, transactions: txList });
      }

      if (batchesToPrint.length === 0) {
        alert("Tidak ada barang yang memiliki transaksi pada periode ini.");
        setIsPrintingAll(false);
        return;
      }

      setPrintBatch(batchesToPrint);

      // Trigger standard print in React callback timing
      setTimeout(() => {
        window.print();
        // Reset states after print dialog closes
        setIsPrintingAll(false);
        setPrintBatch([]);
      }, 500);

    } catch (err) {
      console.error("Error generating batch stock cards:", err);
      alert("Gagal memuat cetakan semua kartu stok: " + (err as Error).message);
      setIsPrintingAll(false);
    } finally {
      setLoading(false);
    }
  };

  const filteredItems = searchQuery.trim() === "" 
    ? atkItems.slice(0, 50) 
    : atkItems.filter(item => 
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.item_code && item.item_code.toLowerCase().includes(searchQuery.toLowerCase()))
      ).slice(0, 100);

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat("id-ID", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    }).format(num);
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "";
    return new Date(dateStr).toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  };

  // Membuat worksheet Excel dengan struktur dan proporsi yang mengikuti kartu PDF A4 landscape.
  const createStockCardWorksheet = (item: ATKItem, allRows: StockTransaction[]) => {
    const txRows = allRows.filter((tx) => !tx.isSaldoRow);
    const halfLength = Math.max(14, Math.ceil(txRows.length / 2));
    const left = txRows.slice(0, halfLength);
    const right = txRows.slice(halfLength, halfLength * 2);
    const pad = (list: StockTransaction[]) => [...list, ...Array.from({ length: Math.max(0, halfLength - list.length) }, () => null)];
    const leftRows = pad(left);
    const rightRows = pad(right);
    const year = dateFrom ? dateFrom.slice(0, 4) : String(new Date().getFullYear());
    const data: (string | number | null)[][] = [
      ["BADAN PUSAT STATISTIK KABUPATEN KEPULAUAN SERIBU", null, null, null, null, null, null, null, null, null, null, null, null, null, null],
      ["KARTU PERSEDIAAN BARANG PAKAI (ATK)", null, null, null, null, null, null, null, null, null, null, null, null, null, null],
      ["Nama Barang", item.name, null, null, null, null, null, null, "Kode Barang", item.item_code || "-", null, null, "Halaman", 1, null],
      ["Satuan Barang", item.unit, null, null, null, null, null, null, "Proyek/Rutin", "Proyek", null, null, "Tahun", year, null],
      ["LEDGER TRANSAKSI", null, null, null, null, null, null, null, "LEDGER TRANSAKSI (LANJUTAN)", null, null, null, null, null, null],
      ["No.", "No. Bon/Faktur", "Tgl M/K", "Uraian Pemasukan / Pengeluaran", "Masuk (M)", "Keluar (K)", "Sisa Barang", "", "No.", "No. Bon/Faktur", "Tgl M/K", "Uraian Pemasukan / Pengeluaran", "Masuk (M)", "Keluar (K)", "Sisa Barang"],
      ["(1)", "(2)", "(3)", "(4)", "(5)", "(6)", "(7)", "", "(1)", "(2)", "(3)", "(4)", "(5)", "(6)", "(7)"],
    ];
    for (let i = 0; i < halfLength; i++) {
      const make = (tx: StockTransaction | null, offset: number) => tx ? [tx.no || offset + i + 1, tx.noDoc || "", formatDate(tx.date), tx.keterangan || "", tx.masukUnit || 0, tx.keluarUnit || 0, tx.saldoUnit ?? 0] : ["", "", "", "", "", "", ""];
      data.push([...make(leftRows[i], 0), "", ...make(rightRows[i], halfLength)]);
    }
    data.push(["JUMLAH (dipindahkan)", null, null, null, null, null, null, null, "JUMLAH (dipindahkan)", null, null, null, null, null, null]);

    const ws = XLSX.utils.aoa_to_sheet(data);
    ws["!cols"] = [
      { wch: 5 }, { wch: 17 }, { wch: 11 }, { wch: 29 }, { wch: 9 }, { wch: 9 }, { wch: 10 }, { wch: 2 },
      { wch: 5 }, { wch: 17 }, { wch: 11 }, { wch: 29 }, { wch: 9 }, { wch: 9 }, { wch: 10 },
    ];
    ws["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 14 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 14 } },
      { s: { r: 2, c: 1 }, e: { r: 2, c: 6 } }, { s: { r: 2, c: 9 }, e: { r: 2, c: 11 } },
      { s: { r: 3, c: 1 }, e: { r: 3, c: 6 } }, { s: { r: 3, c: 9 }, e: { r: 3, c: 11 } },
      { s: { r: 4, c: 0 }, e: { r: 4, c: 6 } }, { s: { r: 4, c: 8 }, e: { r: 4, c: 14 } },
      { s: { r: 7 + halfLength, c: 0 }, e: { r: 7 + halfLength, c: 3 } },
      { s: { r: 7 + halfLength, c: 7 }, e: { r: 7 + halfLength, c: 10 } },
    ];
    ws["!rows"] = data.map((_, i) => ({ hpt: i < 2 ? 22 : i < 4 ? 19 : i < 7 ? 22 : 21 }));
    ws["!pageSetup"] = { paperSize: 9, orientation: "landscape", fitToWidth: 1, fitToHeight: 1 };
    ws["!fitToPage"] = true;
    ws["!margins"] = { left: 0.25, right: 0.25, top: 0.35, bottom: 0.35, header: 0.1, footer: 0.1 };
    ws["!print"] = { area: `A1:O${data.length}` };

    const border = { top: { style: "thin", color: { rgb: "555555" } }, bottom: { style: "thin", color: { rgb: "555555" } }, left: { style: "thin", color: { rgb: "555555" } }, right: { style: "thin", color: { rgb: "555555" } } };
    const setStyle = (r: number, c: number, style: any) => {
      const cell = XLSX.utils.encode_cell({ r, c });
      if (ws[cell]) ws[cell].s = style;
    };
    const centered = { alignment: { horizontal: "center", vertical: "center", wrapText: true }, border, font: { name: "Arial", sz: 8 } };
    for (let r = 0; r < data.length; r++) for (let c = 0; c < 15; c++) setStyle(r, c, { ...centered, alignment: { ...centered.alignment, horizontal: c === 3 || c === 11 ? "left" : "center" } });
    for (let c = 0; c < 15; c++) {
      setStyle(0, c, { font: { name: "Arial", sz: 9, bold: true }, alignment: { horizontal: "center", vertical: "center" } });
      setStyle(1, c, { font: { name: "Arial", sz: 12, bold: true }, alignment: { horizontal: "center", vertical: "center" } });
      setStyle(4, c, { fill: { fgColor: { rgb: "DCE6F1" } }, font: { name: "Arial", sz: 8, bold: true }, alignment: { horizontal: "center", vertical: "center" }, border });
      setStyle(5, c, { fill: { fgColor: { rgb: "EAF0F6" } }, font: { name: "Arial", sz: 8, bold: true }, alignment: { horizontal: "center", vertical: "center", wrapText: true }, border });
      setStyle(6, c, { fill: { fgColor: { rgb: "F3F4F6" } }, font: { name: "Arial", sz: 7, italic: true }, alignment: { horizontal: "center", vertical: "center" }, border });
    }
    for (let r = 7; r < data.length; r++) for (let c = 0; c < 15; c++) {
      if ([4, 5, 6, 12, 13, 14].includes(c)) setStyle(r, c, { ...centered, alignment: { horizontal: "right", vertical: "center" }, numFmt: "#,##0.##" });
    }
    for (let c = 0; c < 15; c++) setStyle(data.length - 1, c, { ...centered, font: { name: "Arial", sz: 8, bold: true }, fill: { fgColor: { rgb: "E5E7EB" } } });
    return ws;
  };

  const exportToExcel = () => {
    if (!selectedItem || transactions.length === 0) return;
    const year = dateFrom ? dateFrom.slice(0, 4) : String(new Date().getFullYear());
    const wb = XLSX.utils.book_new();
    const ws = createStockCardWorksheet(selectedItem, transactions);
    XLSX.utils.book_append_sheet(wb, ws, "Kartu Persediaan");
    XLSX.writeFile(wb, `Kartu_Persediaan_${selectedItem.name.replace(/[\/\\:*?"<>|]/g, "_")}_${year}.xlsx`);
    setShowExportMenu(false);
  };

  const exportAllToExcel = async () => {
    setLoading(true);
    setShowExportMenu(false);
    try {
      const [
        atkItemsAll,
        purchases,
        pItems,
        aRequestsAtk,
        rItemsAtk,
        aRequestsNew,
        tMasukItems,
        tMasukHeaders,
        tKeluarItems,
        tKeluarHeaders,
        users,
        allBalances,
      ] = await Promise.all([
        db.atk_items.toArray(),
        db.purchases.toArray(),
        db.purchase_items.toArray(),
        db.atk_requests.where("status").equals("approved").toArray(),
        db.atk_request_items.toArray(),
        db.requests.where("status").anyOf(["approved", "diserahkan"]).toArray(),
        db.transfer_masuk_items.toArray(),
        db.transfer_masuk.toArray(),
        db.transfer_keluar_items.toArray(),
        db.transfer_keluar.toArray(),
        db.users.toArray(),
        db.initial_balances.toArray(),
      ]);

      const year = dateFrom ? parseInt(dateFrom.slice(0, 4)) : new Date().getFullYear();
      const wb = XLSX.utils.book_new();

      // Sheet ringkasan semua barang
      const summaryRows: (string | number)[][] = [
        ["REKAP KARTU KENDALI PERSEDIAAN ATK"],
        [`Periode: ${dateFrom || "-"} s/d ${dateTo || "-"}  |  Tahun: ${year}`],
        [],
        ["No.", "Nama Barang", "Satuan", "Saldo Awal", "Total Masuk", "Total Keluar", "Saldo Akhir"],
      ];
      let rowNum = 1;

      for (const item of atkItemsAll) {
        const allTx: RawStockTx[] = [];

        for (const pi of pItems) {
          if (pi.item_name.toLowerCase() === item.name.toLowerCase()) {
            const p = purchases.find((x: Purchase) => x.id === pi.purchase_id);
            if (p) {
              const bDate = (p.book_date || p.purchase_date || "").slice(0, 10);
              if ((!dateFrom || bDate >= dateFrom) && (!dateTo || bDate <= dateTo)) {
                allTx.push({ date: bDate, docDate: (p.document_date || p.purchase_date || "").slice(0, 10), noDoc: p.document_number, keterangan: "Pembelian", unit: Number(pi.quantity) || 0, harga: Number(pi.unit_price) || 0, jumlah: Number(pi.total) || 0, type: "masuk" });
              }
            }
          }
        }
        for (const req of aRequestsAtk) {
          for (const ri of rItemsAtk.filter((r: ATKRequestItem) => r.request_id === req.id)) {
            if ((ri.final_item_name || ri.item_name).toLowerCase() === item.name.toLowerCase()) {
              const txDate = (req.created_at || "").slice(0, 10);
              if ((!dateFrom || txDate >= dateFrom) && (!dateTo || txDate <= dateTo)) {
                const requester = users.find((u: User) => u.id === req.requester_id);
                allTx.push({ date: txDate, docDate: txDate, noDoc: req.document_number, keterangan: requester?.bagian || "Request", unit: Number(ri.quantity) || 0, harga: 0, jumlah: 0, type: "keluar" });
              }
            }
          }
        }
        for (const req of aRequestsNew) {
          for (const reqItem of (req.items || [])) {
            if (reqItem.name.toLowerCase() === item.name.toLowerCase()) {
              const bDate = (req.book_date || req.submission_date || req.created_at || "").slice(0, 10);
              if ((!dateFrom || bDate >= dateFrom) && (!dateTo || bDate <= dateTo)) {
                const requester = users.find((u: User) => u.id === req.requester_id);
                allTx.push({ date: bDate, docDate: (req.document_date || req.submission_date || req.created_at || "").slice(0, 10), noDoc: req.document_number, keterangan: requester?.bagian || "Permintaan", unit: Number(reqItem.quantity) || 0, harga: 0, jumlah: 0, type: "keluar" });
              }
            }
          }
        }
        for (const tmi of tMasukItems) {
          if (tmi.item_name.toLowerCase() === item.name.toLowerCase()) {
            const h = tMasukHeaders.find((x: TransferMasuk) => x.id === tmi.transfer_id);
            if (h) {
              const bDate = (h.book_date || h.transfer_date || "").slice(0, 10);
              if ((!dateFrom || bDate >= dateFrom) && (!dateTo || bDate <= dateTo)) {
                allTx.push({ date: bDate, docDate: (h.document_date || h.transfer_date || "").slice(0, 10), noDoc: h.document_number, keterangan: `Transfer Masuk (${h.source_satker})`, unit: Number(tmi.quantity) || 0, harga: Number(tmi.unit_price) || 0, jumlah: Number(tmi.total) || 0, type: "masuk" });
              }
            }
          }
        }
        for (const tki of tKeluarItems) {
          if (tki.item_name.toLowerCase() === item.name.toLowerCase()) {
            const h = tKeluarHeaders.find((x: TransferKeluar) => x.id === tki.transfer_id);
            if (h) {
              const bDate = (h.book_date || h.transfer_date || "").slice(0, 10);
              if ((!dateFrom || bDate >= dateFrom) && (!dateTo || bDate <= dateTo)) {
                allTx.push({ date: bDate, docDate: (h.document_date || h.transfer_date || "").slice(0, 10), noDoc: h.document_number, keterangan: `Transfer Keluar (${h.destination_satker})`, unit: Number(tki.quantity) || 0, harga: 0, jumlah: 0, type: "keluar" });
              }
            }
          }
        }

        if (allTx.length === 0) continue;

        const initialBalance = allBalances.find((b: InitialBalance) => b.item_name === item.name && b.year === year);
        const txList = processFifoTransactions(allTx, initialBalance, dateFrom);
        const rows = txList.filter((tx) => !tx.isSaldoRow);
        const saldoAwal = txList.find((tx) => tx.isSaldoRow)?.saldoUnit ?? 0;
        const totalMasuk = rows.reduce((s, tx) => s + (Number(tx.masukUnit) || 0), 0);
        const totalKeluar = rows.reduce((s, tx) => s + (Number(tx.keluarUnit) || 0), 0);
        const saldoAkhir = rows.length ? (rows[rows.length - 1].saldoUnit ?? 0) : saldoAwal;

        summaryRows.push([rowNum++, item.name, item.unit, saldoAwal, totalMasuk, totalKeluar, saldoAkhir]);

        // Sheet per barang menggunakan layout yang sama dengan kartu PDF.
        const ws = createStockCardWorksheet(item, txList);
        const baseSheetName = item.name.replace(/[\/\\:*?\[\]]/g, "_").slice(0, 25) || "Barang";
        let sheetName = baseSheetName;
        let suffix = 1;
        while (wb.SheetNames.includes(sheetName)) {
          sheetName = `${baseSheetName.slice(0, 27)}_${suffix++}`.slice(0, 31);
        }
        XLSX.utils.book_append_sheet(wb, ws, sheetName);
      }

      if (wb.SheetNames.length === 0) {
        alert("Tidak ada barang yang memiliki transaksi pada periode ini.");
        return;
      }

      // Tambahkan sheet ringkasan di posisi pertama
      const wsSum = XLSX.utils.aoa_to_sheet(summaryRows);
      wsSum["!cols"] = [{ wch: 5 }, { wch: 36 }, { wch: 10 }, { wch: 12 }, { wch: 13 }, { wch: 13 }, { wch: 12 }];
      XLSX.utils.book_append_sheet(wb, wsSum, "Rekap Semua Barang");
      // Pindahkan rekap ke posisi pertama
      wb.SheetNames = ["Rekap Semua Barang", ...wb.SheetNames.filter((s) => s !== "Rekap Semua Barang")];

      XLSX.writeFile(wb, `Kartu_Kendali_Semua_${year}.xlsx`);
    } catch (err) {
      alert("Gagal export Excel: " + (err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => {
    setShowExportMenu(false);
    window.print();
  };

  const renderStockCardForm = (item: ATKItem, rows: StockTransaction[], pageNumber: number) => {
    const monthTotals = Array.from({ length: 12 }, (_, monthIndex) =>
      rows.reduce((total, tx) => {
        if (tx.isSaldoRow || !tx.date) return total;
        const txDate = new Date(`${tx.date}T00:00:00`);
        return txDate.getMonth() === monthIndex ? total + (Number(tx.keluarUnit) || 0) : total;
      }, 0)
    );
    const totalOut = monthTotals.reduce((sum, value) => sum + value, 0);
    const openingStock = rows.find((tx) => tx.isSaldoRow)?.saldoUnit ?? 0;
    const endingStock = rows.length ? rows[rows.length - 1].saldoUnit : openingStock;
    const transactionRows = rows.filter((tx) => !tx.isSaldoRow);
    const halfLength = Math.max(14, Math.ceil(transactionRows.length / 2));
    const leftRows = transactionRows.slice(0, halfLength);
    const rightRows = transactionRows.slice(halfLength, halfLength * 2);
    const padded = (list: StockTransaction[]) => [
      ...list,
      ...Array.from({ length: Math.max(0, halfLength - list.length) }, () => null),
    ];

    const renderLedger = (list: (StockTransaction | null)[], offset: number) => (
      <table className="stock-ledger">
        <colgroup>
          <col className="col-no" /><col className="col-doc" /><col className="col-date" />
          <col className="col-description" /><col className="col-qty" /><col className="col-qty" /><col className="col-balance" />
        </colgroup>
        <thead>
          <tr>
            <th>No.</th><th>No. Bon/Faktur</th><th>Tgl M/K</th>
            <th>Uraian Pemasukan / Pengeluaran</th><th>Masuk<br />(M)</th><th>Keluar<br />(K)</th><th>Sisa<br />Barang</th>
          </tr>
          <tr className="number-row"><th>(1)</th><th>(2)</th><th>(3)</th><th>(4)</th><th>(5)</th><th>(6)</th><th>(7)</th></tr>
        </thead>
        <tbody>
          {list.map((tx, index) => (
            <tr key={tx ? `${tx.no}-${tx.date}-${tx.noDoc}-${offset + index}` : `blank-${offset + index}`}>
              <td className="center">{tx ? (tx.no || offset + index + 1) : ''}</td>
              <td>{tx?.noDoc || ''}</td>
              <td className="center">{tx ? formatDate(tx.date) : ''}</td>
              <td>{tx?.keterangan || ''}</td>
              <td className="number">{tx && tx.masukUnit ? formatNumber(tx.masukUnit) : ''}</td>
              <td className="number">{tx && tx.keluarUnit ? formatNumber(tx.keluarUnit) : ''}</td>
              <td className="number">{tx ? formatNumber(tx.saldoUnit) : ''}</td>
            </tr>
          ))}
        </tbody>
        <tfoot><tr><td colSpan={4} className="total-label">JUMLAH (dipindahkan)</td><td></td><td></td><td></td></tr></tfoot>
      </table>
    );

    return (
      <section className="stock-card-page" key={`${item.id}-${pageNumber}`}>
        <header className="stock-card-header">
          <div className="bps-brand">
            <img src="/bpslogo.svg" alt="Logo BPS" className="bps-logo" />
            <div><strong>BADAN PUSAT STATISTIK</strong><br /><strong>KABUPATEN KEPULAUAN SERIBU</strong></div>
          </div>
          <div className="stock-card-title">KARTU PERSEDIAAN BARANG PAKAI (ATK)</div>
          <div className="stock-meta">
            <div className="meta-left">
              <div><span>Nama Barang</span><b>{item.name}</b></div>
              <div><span>Kode Barang</span><b>{item.item_code || '-'}</b></div>
              <div><span>Satuan Barang</span><b>{item.unit}</b></div>
            </div>
            <div className="meta-right">
              <div><span>Halaman</span><b>{pageNumber}</b></div>
              <div><span>Proyek/Rutin</span><b>Proyek</b></div>
              <div><span>Tahun</span><b>{dateFrom ? dateFrom.slice(0, 4) : new Date().getFullYear()}</b></div>
            </div>
          </div>
        </header>

        <table className="monthly-summary">
          <thead>
            <tr><th colSpan={12}>Banyaknya Pengeluaran Tiap-tiap Bulan</th><th rowSpan={2}>Jumlah<br />Pengeluaran</th><th rowSpan={2}>Stock Awal<br />Tahun Lalu</th><th rowSpan={2}>Stock Akhir</th></tr>
            <tr>{['Jan...', 'Feb...', 'Mar...', 'Apr...', 'Mei...', 'Jun...', 'Jul...', 'Agst...', 'Sept...', 'Okt...', 'Nov...', 'Des...'].map((month) => <th key={month}>{month}</th>)}</tr>
          </thead>
          <tbody><tr>{monthTotals.map((value, index) => <td key={index}>{value || ''}</td>)}<td>{totalOut}</td><td>{formatNumber(openingStock)}</td><td>{formatNumber(endingStock)}</td></tr></tbody>
        </table>

        <div className="ledger-columns">
          {renderLedger(padded(leftRows), 0)}
          {renderLedger(padded(rightRows), halfLength)}
        </div>
      </section>
    );
  };

  return (
    <div className="flex-1 space-y-4 p-4 md:p-5">
      <Card className="print:hidden">
        <CardHeader><CardTitle className="flex items-center gap-2"><FileSpreadsheet className="h-5 w-5 text-primary" />Kartu Persediaan Barang Pakai (ATK)</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-2 relative" ref={dropdownRef}>
              <Label className="mb-1.5 block">Cari Nama Barang</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input type="text" placeholder={selectedItemId ? atkItems.find(i => i.id === selectedItemId)?.name : "Ketik minimal 3 huruf..."} value={searchQuery}
                  onFocus={() => setIsDropdownOpen(true)} onChange={(e) => { setSearchQuery(e.target.value); setIsDropdownOpen(true); }} className="pl-9 pr-9" />
                {(searchQuery || selectedItemId) && <button onClick={() => { setSelectedItemId(null); setSearchQuery(''); }} className="absolute inset-y-0 right-0 pr-3 flex items-center text-muted-foreground hover:text-destructive"><X className="h-4 w-4" /></button>}
              </div>
              {isDropdownOpen && <div className="absolute z-50 w-full mt-1 bg-background border rounded-xl shadow-xl max-h-60 overflow-y-auto">
                {filteredItems.length === 0 ? <div className="p-4 text-center text-muted-foreground italic text-sm">Barang tidak ditemukan</div> : filteredItems.map((item) =>
                  <div key={item.id} onClick={() => { setSelectedItemId(item.id!); setSearchQuery(''); setIsDropdownOpen(false); }} className={`px-4 py-2.5 cursor-pointer hover:bg-muted flex flex-col ${selectedItemId === item.id ? 'bg-muted' : ''}`}>
                    <span className="font-semibold text-sm">{item.name}</span><span className="text-xs text-muted-foreground">{item.item_code || 'Tanpa Kode'} • {item.unit}</span>
                  </div>)}
              </div>}
            </div>
            <div><Label className="mb-1.5 block">Dari Tanggal</Label><Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} /></div>
            <div><Label className="mb-1.5 block">Sampai Tanggal</Label><Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} /></div>
          </div>
          <div className="flex gap-3 flex-wrap items-center">
            <Button onClick={loadStockCard} disabled={!selectedItemId || loading}>
              {loading ? 'Memuat...' : <><FileSpreadsheet className="mr-2 h-4 w-4" />Tampilkan</>}
            </Button>

            {/* Tombol Export dengan dropdown PDF / Excel */}
            <div className="relative" ref={exportMenuRef}>
              <Button
                variant="outline"
                onClick={() => setShowExportMenu((v) => !v)}
                disabled={loading}
                className="gap-1.5"
              >
                <Download className="h-4 w-4" />
                Export
                <ChevronDown className="h-3.5 w-3.5" />
              </Button>

              {showExportMenu && (
                <div className="absolute left-0 top-full mt-1 z-50 w-56 rounded-xl border bg-white shadow-lg py-1 text-sm">
                  {/* ── Bagian: Barang Dipilih ── */}
                  <div className="px-3 py-1.5 text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                    Barang Dipilih
                  </div>
                  <button
                    disabled={!selectedItem || transactions.length === 0}
                    onClick={() => { setShowExportMenu(false); handlePrint(); }}
                    className="flex w-full items-center gap-2.5 px-3 py-2 hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <Printer className="h-4 w-4 text-slate-500 shrink-0" />
                    <div className="text-left">
                      <div className="font-medium">Cetak / PDF</div>
                      <div className="text-[11px] text-muted-foreground">Via dialog cetak browser</div>
                    </div>
                  </button>
                  <button
                    disabled={!selectedItem || transactions.length === 0}
                    onClick={exportToExcel}
                    className="flex w-full items-center gap-2.5 px-3 py-2 hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-green-600 shrink-0" />
                    <div className="text-left">
                      <div className="font-medium">Excel (.xlsx)</div>
                      <div className="text-[11px] text-muted-foreground">Detail transaksi kartu persediaan</div>
                    </div>
                  </button>

                  <div className="my-1 border-t" />

                  {/* ── Bagian: Semua Barang ── */}
                  <div className="px-3 py-1.5 text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                    Semua Barang
                  </div>
                  <button
                    onClick={() => { setShowExportMenu(false); handlePrintAll(); }}
                    disabled={loading}
                    className="flex w-full items-center gap-2.5 px-3 py-2 hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <Printer className="h-4 w-4 text-slate-500 shrink-0" />
                    <div className="text-left">
                      <div className="font-medium">Cetak Semua / PDF</div>
                      <div className="text-[11px] text-muted-foreground">Semua kartu yang ada transaksi</div>
                    </div>
                  </button>
                  <button
                    onClick={exportAllToExcel}
                    disabled={loading}
                    className="flex w-full items-center gap-2.5 px-3 py-2 hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-green-600 shrink-0" />
                    <div className="text-left">
                      <div className="font-medium">Excel Semua (.xlsx)</div>
                      <div className="text-[11px] text-muted-foreground">Rekap + sheet per barang</div>
                    </div>
                  </button>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {transactions.length > 0 && selectedItem && !isPrintingAll && renderStockCardForm(selectedItem, transactions, 1)}
      {printBatch.length > 0 && <div className="print-batch hidden print:block">{printBatch.map((batch, index) => renderStockCardForm(batch.item, batch.transactions, index + 1))}</div>}
      {transactions.length === 0 && !loading && <Card className="print:hidden"><CardContent className="flex flex-col items-center justify-center py-16 text-center"><FileSpreadsheet className="mb-3 h-12 w-12 text-muted-foreground/40" /><p className="text-muted-foreground">Pilih barang dan klik "Tampilkan" untuk melihat kartu persediaan</p></CardContent></Card>}

      <style>{`
        .stock-card-page { background:#fff; color:#111; width:100%; max-width:1100px; margin:0 auto; padding:24px; border:1px solid #d1d5db; font-family:Arial,sans-serif; }
        .stock-card-header { position:relative; margin-bottom:18px; }
        .bps-brand { display:flex; align-items:center; gap:9px; font-size:10px; line-height:1.55; font-style:italic; }
        .bps-logo { width:48px; height:42px; object-fit:contain; flex:0 0 auto; }
        .stock-card-title { position:absolute; top:4px; left:36%; width:64%; text-align:center; font-weight:700; font-size:14px; }
        .stock-meta { display:grid; grid-template-columns:1fr 1fr; gap:22px; margin:10px 0 16px 29%; font-size:11px; }
        .stock-meta > div { display:grid; gap:4px; }
        .stock-meta > div > div { display:grid; grid-template-columns:105px 1fr; gap:8px; }
        .stock-meta span { white-space:nowrap; }
        .stock-meta b { font-weight:500; border-bottom:1px dotted #333; min-height:15px; padding-left:4px; }
        .monthly-summary,.stock-ledger { border-collapse:collapse; width:100%; table-layout:fixed; }
        .monthly-summary { margin-bottom:26px; font-size:10px; }
        .monthly-summary th,.monthly-summary td,.stock-ledger th,.stock-ledger td { border:1px solid #555; padding:5px 3px; }
        .monthly-summary thead th { text-align:center; font-weight:500; }
        .monthly-summary tbody td { height:30px; text-align:center; }
        .ledger-columns { display:grid; grid-template-columns:1fr 1fr; gap:0; }
        .stock-ledger { font-size:9px; }
        .stock-ledger + .stock-ledger { border-left:2px solid #333; }
        .stock-ledger th { text-align:center; vertical-align:middle; font-weight:700; height:34px; }
        .stock-ledger .number-row th { height:18px; font-weight:400; font-size:8px; }
        .stock-ledger td { height:23px; overflow:hidden; text-overflow:clip; white-space:nowrap; }
        .stock-ledger th { white-space:nowrap; }
        .stock-ledger td:nth-child(2), .stock-ledger td:nth-child(3) { white-space:nowrap; }
        .stock-ledger .center { text-align:center; }
        .stock-ledger .number { text-align:right; }
        .stock-ledger td:nth-child(5),.stock-ledger td:nth-child(6),.stock-ledger td:nth-child(7) { text-align:center; }
        .stock-ledger .col-no { width:5%; }.stock-ledger .col-doc { width:22%; }.stock-ledger .col-date { width:12%; }
        .stock-ledger .col-description { width:37%; }.stock-ledger .col-qty,.stock-ledger .col-balance { width:8%; }
        .stock-ledger tfoot td { height:38px; font-weight:700; text-align:center; }
        .stock-ledger .total-label { text-align:center; }
        @page { size:A4 landscape; margin:8mm; }
        @media print {
          body { background:#fff !important; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
          .print\\:hidden { display:none !important; }
          .stock-card-page { width:100%; max-width:none; margin:0; padding:0; border:0; break-after:page; page-break-after:always; }
          .stock-card-page:last-child { break-after:auto; page-break-after:auto; }
          .stock-card-title { font-size:12px; }
          .bps-brand { font-size:8px; }
          .bps-logo { width:42px; height:36px; }
          .stock-meta { font-size:9px; margin-top:7px; margin-bottom:12px; }
          .monthly-summary { font-size:8px; margin-bottom:18px; }
          .monthly-summary th,.monthly-summary td { padding:4px 1px; }
          .monthly-summary tbody td { height:25px; }
          .stock-ledger { font-size:7px; }
          .stock-ledger th { height:30px; padding:3px 1px; font-size:6.8px; }
          .stock-ledger td:nth-child(2), .stock-ledger td:nth-child(3) { font-size:inherit; letter-spacing:normal; }
          .stock-ledger .number-row th { height:15px; }
          .stock-ledger td { height:20px; padding:2px 1px; }
          .stock-ledger tfoot td { height:30px; }
        }
      `}</style>
    </div>
  );
}
