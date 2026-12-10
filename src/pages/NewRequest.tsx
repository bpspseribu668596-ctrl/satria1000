import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import SignatureCanvas from "react-signature-canvas";
import { useAuth } from "../context/AuthContext";
import { db, type ATKItem, type Settings } from "../lib/db";
import { Plus, Trash2, X, Search, PackagePlus, AlertCircle, CheckCircle, Save } from "lucide-react";
import { BAGIAN_OPTIONS } from "../lib/workUnits";
import { UNIT_OPTIONS } from "../lib/units";
import { useDialog } from "../hooks/useDialog";
import Dialog from "../components/Dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface RequestItem {
  itemId: number;
  name: string;
  quantity: number;
  unit: string;
}

export default function NewRequest() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { dialogState, closeDialog, alert } = useDialog();
  const signatureRef = useRef<SignatureCanvas>(null);

  const [settings, setSettings] = useState<Settings | null>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [itemsWithStock, setItemsWithStock] = useState<(ATKItem & { stock: number })[]>([]);
  const [items, setItems] = useState<RequestItem[]>([{ itemId: 0, name: "", quantity: 1, unit: "" }]);
  const [location] = useState("Kepulauan Seribu");
  const [documentDate, setDocumentDate] = useState(new Date().toISOString().split("T")[0]);
  const [bookDate, setBookDate] = useState(new Date().toISOString().split("T")[0]);
  const [fungsiBagian, setFungsiBagian] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedRequesterId, setSelectedRequesterId] = useState<number>(0);
  const [requesterName, setRequesterName] = useState("");
  const [requesterNIP, setRequesterNIP] = useState("");
  const [showItemModal, setShowItemModal] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [searchQuery, setSearchQuery] = useState("");

  // --- State: Modal Permohonan Barang Baru ---
  const [showNewItemRequestModal, setShowNewItemRequestModal] = useState(false);
  const [newItemRows, setNewItemRows] = useState<{ item_name: string; unit: string; quantity: number }[]>([{ item_name: "", unit: "pcs", quantity: 1 }]);
  const [newItemReason, setNewItemReason] = useState("");
  const [savingNewItemRequest, setSavingNewItemRequest] = useState(false);
  const [newItemRequestSaved, setNewItemRequestSaved] = useState(false);

  useEffect(() => {
    loadData();
    if (user) {
      setSelectedRequesterId(user.id);
      setRequesterName(user.name || "");
      setRequesterNIP(user.nip || "");
      if (user.bagian) setFungsiBagian(user.bagian);
    }
  }, [user]);

  const loadData = async () => {
    try {
      const [masterItems, sett, usrs, pItems, requestsNew, initialBalances, tMasukItems, tKeluarItems] = await Promise.all([
        db.atk_items.toArray(),
        db.settings.get(1),
        db.users.toArray(),
        db.purchase_items.toArray(),
        db.requests.where("status").anyOf(["approved","diserahkan"]).toArray(),
        db.initial_balances.where("year").equals(new Date().getFullYear()).toArray(),
        db.transfer_masuk_items.toArray(),
        db.transfer_keluar_items.toArray(),
      ]);

      setSettings(sett || null);
      setUsers(usrs || []);

      const stockMap = new Map<string, number>();
      const add = (name: string, qty: any) => {
        const key = name.toLowerCase();
        stockMap.set(key, (stockMap.get(key) || 0) + (Number(qty) || 0));
      };
      const sub = (name: string, qty: any) => {
        const key = name.toLowerCase();
        stockMap.set(key, (stockMap.get(key) || 0) - (Number(qty) || 0));
      };

      initialBalances.forEach((b: any) => add(b.item_name, b.quantity));
      pItems.forEach((pi: any) => add(pi.item_name, pi.quantity));
      tMasukItems.forEach((ti: any) => add(ti.item_name, ti.quantity));
      tKeluarItems.forEach((ti: any) => sub(ti.item_name, ti.quantity));

      requestsNew.forEach((r: any) => (r.items || []).forEach((ri: any) => sub(ri.name, ri.quantity)));

      // Gabungkan seluruh katalog item dari Master ATK, Transfer Masuk, Pembelian, dan Saldo Awal
      const itemCatalog = new Map<string, { id?: number; item_code?: string; name: string; unit: string; created_at?: string }>();

      masterItems.forEach((m: any) => {
        if (m && m.name) {
          itemCatalog.set(m.name.trim().toLowerCase(), {
            id: m.id,
            item_code: m.item_code || "",
            name: m.name.trim(),
            unit: m.unit || "pcs",
            created_at: m.created_at || new Date().toISOString(),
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
              created_at: new Date().toISOString(),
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
              created_at: new Date().toISOString(),
            });
          }
        }
      });

      initialBalances.forEach((bi: any) => {
        if (bi && bi.item_name) {
          const key = bi.item_name.trim().toLowerCase();
          if (!itemCatalog.has(key)) {
            itemCatalog.set(key, {
              id: -(itemCatalog.size + 1),
              item_code: "SA",
              name: bi.item_name.trim(),
              unit: bi.unit || "pcs",
              created_at: new Date().toISOString(),
            });
          }
        }
      });

      const withStock = Array.from(itemCatalog.values()).map((item: any) => ({
        ...item,
        stock: stockMap.get(item.name.toLowerCase()) || 0
      })).filter((m: any) => m.stock > 0);

      setItemsWithStock(withStock);
    } catch (err) {
      console.error("Load failed:", err);
    }
  };

  const canSelectRequester = user?.role?.some(r => ["admin"].includes(r)) ?? false;
  const addItem = () => setItems([...items, { itemId: 0, name: "", quantity: 1, unit: "" }]);
  const removeItem = (i: number) => items.length > 1 && setItems(items.filter((_, idx) => idx !== i));
  const openItemSelector = (i: number) => { setSelectedIndex(i); setSearchQuery(""); setShowItemModal(true); };

  const selectItem = (atk: ATKItem & { stock: number }) => {
    const newItems = [...items];
    newItems[selectedIndex] = { itemId: atk.id!, name: atk.name, quantity: 1, unit: atk.unit };
    setItems(newItems);
    setShowItemModal(false);
  };

  const handleRequesterChange = (userId: number) => {
    setSelectedRequesterId(userId);
    const sel = users.find(u => u.id === userId);
    if (sel) {
      setRequesterName(sel.name);
      setRequesterNIP(sel.nip || "");
      if (sel.bagian) setFungsiBagian(sel.bagian);
    }
  };

  const formatNumber = (num: number) => new Intl.NumberFormat("id-ID", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(num);

  const filteredItems = itemsWithStock.filter(i => 
    i.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    (i.item_code && i.item_code.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  // Buka modal permohonan barang baru, teruskan nama yang dicari sebagai baris pertama
  const openNewItemRequestModal = () => {
    setNewItemRows([{ item_name: searchQuery.trim(), unit: "pcs", quantity: 1 }]);
    setNewItemReason("");
    setNewItemRequestSaved(false);
    setShowNewItemRequestModal(true);
  };

  const handleSubmitNewItemRequest = async () => {
    if (!user) return;
    const validRows = newItemRows.filter(r => r.item_name.trim() && r.quantity > 0);
    if (!validRows.length) { await alert("Isi minimal 1 nama barang"); return; }
    setSavingNewItemRequest(true);
    try {
      const date = new Date();
      const dateStr = date.toISOString().split("T")[0].replace(/-/g, "");
      const random = Math.random().toString(36).substring(2, 6).toUpperCase();
      const docNumber = `REQ-${dateStr}-${random}`;

      const requestId = await db.atk_requests.add({
        document_number: docNumber,
        requester_id: user.id!,
        reason: newItemReason.trim() || "-",
        reference_link: null,
        fungsi_bagian: fungsiBagian || user.bagian || null,
        status: "pending",
        reviewed_by: null,
        reviewed_at: null,
        review_notes: null,
        created_at: new Date().toISOString(),
      });

      for (const row of validRows) {
        await db.atk_request_items.add({
          request_id: requestId as number,
          item_name: row.item_name.trim(),
          category: "",
          unit: row.unit,
          quantity: row.quantity,
          is_new_item: true,
          final_item_name: null,
          atk_item_id: null,
        });
      }

      setNewItemRequestSaved(true);
    } catch (err) {
      await alert("Gagal menyimpan: " + (err as Error).message);
    } finally {
      setSavingNewItemRequest(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = items.filter(i => i.itemId && i.quantity > 0);
    if (!valid.length) { await alert("Pilih minimal 1 barang"); return; }
    setLoading(true);
    try {
      const count = await db.requests.count();
      const now = new Date();
      const docD = new Date(documentDate);
      await db.requests.add({
        document_number: `${String(count + 1).padStart(4, "0")}/ATK/${docD.getMonth()+1}/${docD.getFullYear()}`,
        requester_id: selectedRequesterId || user!.id,
        items: valid.map((v: any) => ({ name: v.name, quantity: v.quantity, unit: v.unit })),
        status: "pending_verification",
        submission_date: documentDate,
        document_date: documentDate,
        book_date: bookDate,
        submission_location: location,
        fungsi_bagian: fungsiBagian,
        requester_signature: signatureRef.current?.toDataURL() || null,
        requester_notes: `${requesterName}${requesterNIP ? " ("+requesterNIP+")" : ""}`,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      });
      navigate("/app/all-requests");
    } catch (err) { await alert("Error: " + (err as Error).message); } finally { setLoading(false); }
  };

  return (
    <div className="min-w-0 w-full max-w-full flex-1 space-y-4 overflow-x-hidden p-4 md:p-5">
      <Dialog state={dialogState} onClose={closeDialog} />
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Buat Permintaan ATK</h1>
        <p className="text-sm text-muted-foreground">Isi formulir di bawah untuk mengajukan permintaan barang ATK.</p>
      </div>

      <Card className="min-w-0 w-full max-w-full overflow-hidden">
        <CardHeader className="flex-row items-center gap-4 pb-4 border-b">
          {settings?.logo_url && <img src={settings.logo_url} className="h-12 w-12 object-contain" alt="Logo" />}
          <div>
            <CardTitle className="uppercase">Formulir Permintaan ATK</CardTitle>
            <p className="text-sm text-muted-foreground">{settings?.org_name || "BPS Kepulauan Seribu"}</p>
          </div>
        </CardHeader>
        <CardContent className="min-w-0 max-w-full overflow-hidden pt-6">
          <form onSubmit={handleSubmit} className="space-y-8">
          <div className="grid md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <label className="block text-sm font-bold text-slate-700">Detail Tanggal & Lokasi (SAKTI)</label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Tgl Dokumen</label>
                  <input type="date" value={documentDate} onChange={e => setDocumentDate(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 outline-none text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-purple-700 mb-1">Tgl Buku (SAKTI)</label>
                  <input type="date" value={bookDate} onChange={e => setBookDate(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-purple-300 focus:ring-2 focus:ring-purple-500 outline-none text-sm" required />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Lokasi Pengajuan</label>
                <div className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-600">
                  Kepulauan Seribu
                </div>
                <input type="hidden" value={location} />
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="block text-sm font-bold text-slate-700">Data Pemohon</label>
              </div>

              {canSelectRequester && users.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Pilih dari Database User</label>
                  <select
                    value={selectedRequesterId}
                    onChange={e => handleRequesterChange(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl border border-blue-300 bg-blue-50/40 text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    {users.map(u => (
                      <option key={u.id} value={u.id}>
                        {u.name} - {u.bagian || "Pegawai"} ({u.nip})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Nama Pemohon</label>
                  <input type="text" placeholder="Nama Pemohon" value={requesterName}
                    onChange={e => canSelectRequester && setRequesterName(e.target.value)}
                    readOnly={!canSelectRequester}
                    className={`w-full px-3 py-2.5 rounded-xl border border-slate-200 outline-none text-sm font-medium ${!canSelectRequester ? "bg-slate-100 text-slate-500 cursor-not-allowed" : "bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500"}`}
                    required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">NIP</label>
                  <input type="text" placeholder="NIP" value={requesterNIP}
                    onChange={e => canSelectRequester && setRequesterNIP(e.target.value)}
                    readOnly={!canSelectRequester}
                    className={`w-full px-3 py-2.5 rounded-xl border border-slate-200 outline-none text-sm font-medium ${!canSelectRequester ? "bg-slate-100 text-slate-500 cursor-not-allowed" : "bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500"}`} />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Fungsi / Bagian (Unit Kerja)</label>
                {canSelectRequester ? (
                  <select
                    value={fungsiBagian}
                    onChange={e => setFungsiBagian(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 outline-none text-sm focus:ring-2 focus:ring-blue-500"
                    required
                  >
                    <option value="">-- Pilih Fungsi/Bagian --</option>
                    {BAGIAN_OPTIONS.map(u => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={fungsiBagian}
                    readOnly
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 outline-none text-sm bg-slate-100 text-slate-500 cursor-not-allowed"
                    required
                  />
                )}
              </div>
            </div>
          </div>

          <div className="grid w-full min-w-0 grid-cols-1 items-stretch gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.8fr)]">
          <section className="w-full min-w-0 space-y-3 overflow-hidden rounded-2xl border-2 border-blue-200 bg-blue-50/40 px-2 py-2 sm:px-3 sm:py-3">
            <div className="flex min-w-0 w-full flex-col items-start gap-3">
              <div className="flex min-w-0 w-full items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
                  <PackagePlus size={26} strokeWidth={2.2} />
                </div>
                <div>
                  <label className="block text-lg font-extrabold text-slate-900">Daftar Barang</label>
                  <p className="mt-0.5 text-sm text-slate-600">Pilih nama barang, lalu tentukan jumlah yang dibutuhkan.</p>
                </div>
              </div>
              <span className="inline-flex w-fit items-center rounded-full border border-blue-200 bg-white px-3 py-1.5 text-sm font-bold text-blue-800">
                {items.filter(item => item.itemId).length} barang dipilih
              </span>
            </div>

            <div className="min-w-0 w-full space-y-3">
              {items.map((item, i) => (
                <div key={i} className="w-full min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm sm:p-3">
                  <div className="mb-3 flex min-w-0 items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-100 text-base font-extrabold text-blue-800">
                        {i + 1}
                      </span>
                      <span className="text-base font-bold text-slate-800">Barang ke-{i + 1}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(i)}
                      disabled={items.length === 1}
                      aria-label={`Hapus barang ke-${i + 1}`}
                      className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <Trash2 size={18} />
                      <span>Hapus</span>
                    </button>
                  </div>

                  <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-stretch">
                    <button
                      type="button"
                      onClick={() => openItemSelector(i)}
                      aria-label={item.name ? `Ubah barang ${item.name}` : `Pilih barang ke-${i + 1}`}
                      className={`flex min-h-[68px] w-full min-w-0 flex-1 items-center gap-2 rounded-xl border-2 px-3 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 ${
                        item.name
                          ? "border-green-300 bg-green-50 hover:bg-green-100"
                          : "border-blue-300 bg-blue-50 hover:border-blue-500 hover:bg-blue-100"
                      }`}
                    >
                      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${item.name ? "bg-green-600 text-white" : "bg-blue-600 text-white"}`}>
                        {item.name ? <CheckCircle size={24} /> : <Search size={24} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                          {item.name ? "Barang terpilih" : "Pilih nama barang"}
                        </span>
                        <span className={`mt-1 block break-words text-base font-bold ${item.name ? "text-green-900" : "text-blue-800"}`}>
                          {item.name || "Tekan di sini untuk memilih barang"}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs font-bold text-blue-700">{item.name ? "Ubah" : "Pilih"} ›</span>
                    </button>

                    <div className="grid w-full shrink-0 grid-cols-[minmax(0,1fr)_minmax(68px,84px)] items-end gap-2 sm:w-[220px]">
                      <div className="min-w-0">
                        <label htmlFor={`request-quantity-${i}`} className="mb-1.5 block text-sm font-bold text-slate-700">Jumlah barang</label>
                        <input
                          id={`request-quantity-${i}`}
                          type="number"
                          min={1}
                          value={item.quantity}
                          onChange={e => {
                            const n = [...items];
                            n[i].quantity = Math.max(1, Number(e.target.value));
                            setItems(n);
                          }}
                          className="h-12 w-full rounded-xl border-2 border-slate-300 px-3 text-center text-lg font-bold text-slate-900 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                        />
                      </div>
                      <div className="flex h-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-base font-bold text-slate-700">
                        {item.unit || "Satuan"}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={addItem}
              className="flex min-h-[54px] w-full min-w-0 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-blue-400 bg-white px-4 py-3 text-base font-extrabold text-blue-700 transition-colors hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200"
            >
              <Plus size={22} strokeWidth={2.5} />
              Tambah Barang Lain
            </button>
          </section>

          <aside className="flex h-full min-h-0 w-full min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-4 flex items-center gap-3 border-b border-slate-100 pb-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                <PackagePlus size={22} />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-slate-900">Ringkasan Permintaan</h3>
                <p className="text-xs text-slate-500">Periksa kembali barang yang dipilih.</p>
              </div>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-blue-50 px-3 py-4">
                <p className="text-xs font-semibold text-blue-700">Jenis barang</p>
                <p className="mt-1 text-2xl font-extrabold text-blue-900">{items.filter(item => item.itemId).length}</p>
              </div>
              <div className="rounded-xl bg-indigo-50 px-3 py-4">
                <p className="text-xs font-semibold text-indigo-700">Total jumlah</p>
                <p className="mt-1 text-2xl font-extrabold text-indigo-900">{formatNumber(items.filter(item => item.itemId).reduce((total, item) => total + (Number(item.quantity) || 0), 0))}</p>
              </div>
            </div>

            <div className="flex min-h-0 flex-1 flex-col space-y-2">
              <p className="text-sm font-bold text-slate-700">Barang yang dipilih</p>
              {items.filter(item => item.itemId).length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-6 text-center">
                  <p className="text-sm font-semibold text-slate-500">Belum ada barang dipilih</p>
                  <p className="mt-1 text-xs text-slate-400">Barang yang dipilih akan muncul di sini.</p>
                </div>
              ) : (
                <div className="flex min-h-[120px] min-w-0 flex-1 flex-col gap-2 overflow-y-auto pr-1">
                  {items.map((item, i) => item.itemId ? (
                    <div key={`${item.itemId}-${i}`} className="flex min-h-[76px] min-w-0 flex-1 items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-sm font-extrabold text-indigo-700">
                          {i + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="break-words text-sm font-bold text-slate-800">{item.name}</p>
                          <p className="mt-1 text-xs text-slate-500">Jumlah: <span className="font-semibold text-slate-700">{formatNumber(item.quantity)} {item.unit}</span></p>
                        </div>
                      </div>
                      <button type="button" onClick={() => removeItem(i)} disabled={items.length === 1} aria-label={`Hapus ${item.name}`} className="shrink-0 rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-30">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ) : null)}
                </div>
              )}
            </div>
            <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">Pastikan nama barang dan jumlah sudah sesuai sebelum mengirim permintaan.</p>
          </aside>
          </div>

          <div className="space-y-3">
            <label className="block text-sm font-bold text-slate-700">Tanda Tangan digital</label>
            <div className="border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50 p-2 overflow-hidden">
              <SignatureCanvas ref={signatureRef} penColor="#1e293b" canvasProps={{ className: "w-full h-40 bg-white rounded-xl shadow-inner" }} />
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => signatureRef.current?.clear()} className="text-xs text-red-500 font-bold hover:underline">Hapus Tanda Tangan</button>
            </div>
          </div>

          <button type="submit" disabled={loading} className="w-full py-4 bg-blue-600 text-white rounded-2xl font-bold text-lg hover:bg-blue-700 shadow-xl shadow-blue-200 transition-all disabled:opacity-50">
            {loading ? "Menyimpan..." : "Kirim Permintaan Sekarang"}
          </button>
        </form>
      </CardContent>
      </Card>

      {showItemModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl w-full max-w-md max-h-[85vh] flex flex-col shadow-2xl overflow-hidden transform transition-all">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-800 text-xl text-center flex-1">Cari ATK</h3>
              <button onClick={() => setShowItemModal(false)} className="p-2 hover:bg-slate-100 rounded-full text-slate-400"> <X size={24} /> </button>
            </div>
            <div className="p-6">
              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Ketik nama benda..." className="w-full pl-12 pr-4 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none" autoFocus />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {filteredItems.length === 0 ? (
                <div className="text-center py-8 space-y-4">
                  <div className="w-14 h-14 bg-amber-100 rounded-full flex items-center justify-center mx-auto">
                    <AlertCircle size={28} className="text-amber-500" />
                  </div>
                  <div>
                    <p className="font-bold text-slate-700">Barang tidak ditemukan</p>
                    {searchQuery.trim() && (
                      <p className="text-sm text-slate-400 mt-1">
                        "<span className="font-semibold text-slate-600">{searchQuery}</span>" belum ada di katalog ATK
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={openNewItemRequestModal}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-xl font-bold text-sm hover:bg-blue-700 transition-all shadow-md shadow-blue-100"
                  >
                    <PackagePlus size={18} />
                    Ajukan Permohonan Barang Baru
                  </button>
                  <p className="text-xs text-slate-400">Permohonan akan diperiksa Operator dan disetujui Kasubbag</p>
                </div>
              ) :
                filteredItems.map((item: any) => (
                  <button key={item.id} onClick={() => selectItem(item)} className="w-full p-4 hover:bg-blue-50 rounded-2xl transition-all text-left flex items-center justify-between group">
                    <div>
                      <div className="font-bold text-slate-800 group-hover:text-blue-700">{item.name}</div>
                      <div className="text-xs text-slate-400 font-mono mt-1">{item.item_code}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-black text-green-600">{formatNumber(item.stock)} <span className="text-[10px] uppercase">{item.unit}</span></div>
                      <div className="text-[10px] text-slate-300 font-bold uppercase tracking-wider">Tersedia</div>
                    </div>
                  </button>
                ))
              }
            </div>
          </div>
        </div>
      )}

      {/* Modal: Permohonan Barang Baru */}
      {showNewItemRequestModal && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center z-[60] p-4">
          <div className="bg-white rounded-3xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Header */}
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-blue-50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center">
                  <PackagePlus size={20} className="text-white" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-lg">Permohonan Barang Baru</h3>
                  <p className="text-xs text-slate-500">Barang akan diproses Operator & disetujui Kasubbag</p>
                </div>
              </div>
              {!newItemRequestSaved && (
                <button onClick={() => setShowNewItemRequestModal(false)} className="p-2 hover:bg-white rounded-full text-slate-400">
                  <X size={22} />
                </button>
              )}
            </div>

            {newItemRequestSaved ? (
              /* Sukses */
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center gap-5">
                <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
                  <CheckCircle size={36} className="text-green-600" />
                </div>
                <div>
                  <h4 className="text-xl font-black text-slate-800 mb-1">Permohonan Terkirim!</h4>
                  <p className="text-sm text-slate-500">Permohonan barang baru sudah masuk dan menunggu review Operator.</p>
                </div>
                <button
                  onClick={() => { setShowNewItemRequestModal(false); setShowItemModal(false); }}
                  className="w-full py-3 bg-slate-100 text-slate-700 rounded-xl font-bold text-sm hover:bg-slate-200 transition-all"
                >
                  Lanjut Isi Permintaan
                </button>
              </div>
            ) : (
              /* Form */
              <div className="flex-1 overflow-y-auto p-6 space-y-5">
                {/* Daftar Barang */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <label className="text-sm font-bold text-slate-700">Daftar Barang yang Dimohonkan</label>
                    <button
                      type="button"
                      onClick={() => setNewItemRows([...newItemRows, { item_name: "", unit: "pcs", quantity: 1 }])}
                      className="text-xs text-blue-600 font-bold flex items-center gap-1 hover:underline"
                    >
                      <Plus size={14} /> Tambah Baris
                    </button>
                  </div>
                  <div className="space-y-2">
                    {newItemRows.map((row, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={row.item_name}
                          onChange={e => {
                            const updated = [...newItemRows];
                            updated[idx].item_name = e.target.value;
                            setNewItemRows(updated);
                          }}
                          placeholder="Nama barang..."
                          className="flex-1 px-3 py-2.5 bg-slate-50 border border-slate-200 focus:border-blue-500 focus:outline-none rounded-xl text-sm font-medium"
                          autoFocus={idx === 0}
                        />
                        <select
                          value={row.unit}
                          onChange={e => {
                            const updated = [...newItemRows];
                            updated[idx].unit = e.target.value;
                            setNewItemRows(updated);
                          }}
                          className="w-20 px-2 py-2.5 bg-slate-50 border border-slate-200 focus:border-blue-500 focus:outline-none rounded-xl text-sm text-center"
                        >
                          {UNIT_OPTIONS.map(u => <option key={u} value={u}>{u}</option>)}
                        </select>
                        <input
                          type="number"
                          min={1}
                          value={row.quantity}
                          onChange={e => {
                            const updated = [...newItemRows];
                            updated[idx].quantity = Number(e.target.value) || 1;
                            setNewItemRows(updated);
                          }}
                          className="w-16 px-2 py-2.5 bg-slate-50 border border-slate-200 focus:border-blue-500 focus:outline-none rounded-xl text-sm text-center font-bold"
                        />
                        <button
                          type="button"
                          disabled={newItemRows.length === 1}
                          onClick={() => setNewItemRows(newItemRows.filter((_, i) => i !== idx))}
                          className="p-2 text-slate-300 hover:text-red-500 disabled:opacity-30 transition-colors"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-slate-400 mt-2">Kolom: Nama Barang · Satuan · Jumlah</p>
                </div>

                {/* Alasan */}
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">
                    Alasan / Keterangan <span className="text-slate-400 font-normal">(opsional)</span>
                  </label>
                  <textarea
                    value={newItemReason}
                    onChange={e => setNewItemReason(e.target.value)}
                    rows={3}
                    placeholder="Jelaskan kebutuhan barang ini..."
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 focus:border-blue-500 focus:outline-none rounded-xl text-sm resize-none"
                  />
                </div>

                {/* Info */}
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2">
                  <AlertCircle size={16} className="text-amber-500 mt-0.5 shrink-0" />
                  <p className="text-xs text-amber-700">
                    Barang yang diajukan <strong>tidak langsung</strong> ditambahkan ke katalog. Perlu review Operator dan persetujuan Kasubbag terlebih dahulu.
                  </p>
                </div>
              </div>
            )}

            {/* Footer */}
            {!newItemRequestSaved && (
              <div className="p-5 border-t border-slate-100 flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowNewItemRequestModal(false)}
                  className="flex-1 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold text-sm hover:bg-slate-200 transition-all"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSubmitNewItemRequest}
                  disabled={savingNewItemRequest}
                  className="flex-1 py-3 bg-blue-600 text-white rounded-xl font-bold text-sm hover:bg-blue-700 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {savingNewItemRequest
                    ? <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
                    : <Save size={16} />
                  }
                  {savingNewItemRequest ? "Menyimpan..." : "Kirim Permohonan"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
