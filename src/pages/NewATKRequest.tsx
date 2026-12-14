import { useState } from "react";
import { createPortal } from "react-dom";
import { db } from "../lib/db";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import { UNIT_OPTIONS } from "../lib/units";
import { useDialog } from "../hooks/useDialog";
import Dialog from "../components/Dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Plus, Trash2, Save, CheckCircle } from "lucide-react";

interface ItemRow {
  item_name: string;
  unit: string;
  quantity: number;
}

export default function NewATKRequest() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { dialogState, closeDialog, alert } = useDialog();

  const [reason, setReason] = useState("");
  const [referenceLinks, setReferenceLinks] = useState<string[]>([""]);
  const [items, setItems] = useState<ItemRow[]>([
    { item_name: "", unit: "pcs", quantity: 1 },
  ]);
  const [saving, setSaving] = useState(false);
  const [savedDocNumber, setSavedDocNumber] = useState<string | null>(null);

  const addRow = () =>
    setItems([...items, { item_name: "", unit: "pcs", quantity: 1 }]);

  const removeRow = async (index: number) => {
    if (items.length === 1) {
      await alert("Minimal harus ada 1 item");
      return;
    }
    setItems(items.filter((_, i) => i !== index));
  };

  const updateItem = (index: number, field: keyof ItemRow, value: string | number) => {
    const updated = [...items];
    updated[index] = { ...updated[index], [field]: value };
    setItems(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const validItems = items.filter((item) => item.item_name.trim() && item.quantity > 0);
    if (validItems.length === 0) {
      await alert("Minimal harus ada 1 item dengan nama dan jumlah yang valid");
      return;
    }

    setSaving(true);
    try {
      const date = new Date();
      const dateStr = date.toISOString().split("T")[0].replace(/-/g, "");
      const random = Math.random().toString(36).substring(2, 6).toUpperCase();
      const docNumber = `REQ-${dateStr}-${random}`;

      const combinedLinks = referenceLinks
        .map((l) => l.trim())
        .filter((l) => l !== "")
        .join("\n");

      const requestId = await db.atk_requests.add({
        document_number: docNumber,
        requester_id: user.id!,
        reason: reason.trim() || "-",
        reference_link: combinedLinks || null,
        fungsi_bagian: null,
        status: "pending",
        operator_id: null,
        operator_notes: null,
        operator_checked_at: null,
        estimated_ready_date: null,
        revision_notes: null,
        reviewed_by: null,
        reviewed_at: null,
        review_notes: null,
        created_at: new Date().toISOString(),
      });

      for (const item of validItems) {
        await db.atk_request_items.add({
          request_id: requestId as number,
          item_name: item.item_name.trim(),
          category: "",
          unit: item.unit,
          quantity: item.quantity,
          is_new_item: true,
          final_item_name: null,
          atk_item_id: null,
        });
      }

      setSavedDocNumber(docNumber);
    } catch (err) {
      await alert("Gagal menyimpan: " + (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  // ── Form ────────────────────────────────────────────────────────────────────
  return (
    <div className="flex-1 space-y-4 p-4 md:p-5">
      <Dialog state={dialogState} onClose={closeDialog} />

      {/* ── Modal sukses ── */}
      {savedDocNumber && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="flex flex-col items-center gap-4 px-8 py-8 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
                <CheckCircle size={36} className="text-green-600" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-lg font-bold text-slate-800">Permohonan Berhasil Disimpan!</h2>
                <p className="text-sm text-slate-500">No. Dokumen</p>
                <p className="font-mono font-bold text-slate-800 bg-slate-100 rounded-lg px-3 py-1.5 text-sm">
                  {savedDocNumber}
                </p>
              </div>
              <Button
                className="w-full mt-2"
                onClick={() => navigate("/app/atk-requests")}
              >
                Kembali ke Daftar
              </Button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Buat Permohonan Pengadaan ATK</h1>
        <p className="text-sm text-muted-foreground">
          Isi nama item, satuan, dan jumlah yang dibutuhkan. Item akan direview oleh Operator sebelum disetujui Kasubbag.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">

        {/* Layout Daftar Item dan Ringkasan — disamakan dengan halaman Buat Permintaan ATK */}
        <div className="grid w-full min-w-0 grid-cols-1 items-stretch gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.8fr)]">

          {/* Kiri: Daftar Item */}
          <section className="w-full min-w-0 space-y-3 overflow-hidden rounded-2xl border-2 border-blue-200 bg-blue-50/40 px-2 py-2 sm:px-3 sm:py-3">
            <div className="flex min-w-0 w-full flex-col items-start gap-3">
              <div className="flex min-w-0 w-full items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
                  <Plus size={26} strokeWidth={2.2} />
                </div>
                <div className="min-w-0">
                  <h2 className="block text-lg font-extrabold text-slate-900">Daftar Item yang Dimohonkan</h2>
                  <p className="mt-0.5 text-sm text-slate-600">Isi nama barang, satuan, dan jumlah yang dibutuhkan.</p>
                </div>
              </div>
              <span className="inline-flex w-fit items-center rounded-full border border-blue-200 bg-white px-3 py-1.5 text-sm font-bold text-blue-800">
                {items.filter((item) => item.item_name.trim()).length} item diisi
              </span>
            </div>

            <div className="min-w-0 w-full space-y-3">
              {items.map((item, index) => (
                <div key={index} className="w-full min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm sm:p-3">
                  <div className="mb-3 flex min-w-0 items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-100 text-base font-extrabold text-blue-800">
                        {index + 1}
                      </span>
                      <span className="text-base font-bold text-slate-800">Item ke-{index + 1}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeRow(index)}
                      disabled={items.length === 1}
                      aria-label={`Hapus item ke-${index + 1}`}
                      className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <Trash2 size={18} />
                      <span>Hapus</span>
                    </button>
                  </div>

                  <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_6.5rem_5.5rem] sm:items-end">
                    <div className="min-w-0">
                      <label className="mb-1.5 block text-sm font-bold text-slate-700">Nama Barang</label>
                      <Input
                        value={item.item_name}
                        onChange={(e) => updateItem(index, "item_name", e.target.value)}
                        placeholder="Nama item ATK..."
                        className="h-11 min-w-0 w-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="mb-1.5 block text-sm font-bold text-slate-700">Satuan</label>
                      <select
                        value={item.unit}
                        onChange={(e) => updateItem(index, "unit", e.target.value)}
                        className="h-11 w-full min-w-0 rounded-md border border-input bg-transparent px-2 py-1 text-center text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                      >
                        {UNIT_OPTIONS.map((u) => (
                          <option key={u} value={u}>{u}</option>
                        ))}
                      </select>
                    </div>
                    <div className="min-w-0">
                      <label className="mb-1.5 block text-sm font-bold text-slate-700">Jumlah</label>
                      <Input
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(e) => updateItem(index, "quantity", parseInt(e.target.value) || 1)}
                        className="h-11 min-w-0 text-center"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={addRow}
              className="flex min-h-[54px] w-full min-w-0 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-blue-400 bg-white px-4 py-3 text-base font-extrabold text-blue-700 transition-colors hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200"
            >
              <Plus size={22} strokeWidth={2.5} />
              Tambah Item Lain
            </button>
          </section>

          {/* Kanan: Ringkasan Permohonan */}
          <aside className="flex h-full min-h-0 w-full min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-4 flex items-center gap-3 border-b border-slate-100 pb-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                <CheckCircle size={22} />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-slate-900">Ringkasan Permohonan</h3>
                <p className="text-xs text-slate-500">Periksa kembali item yang dimohonkan.</p>
              </div>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-blue-50 px-3 py-4">
                <p className="text-xs font-semibold text-blue-700">Jenis barang</p>
                <p className="mt-1 text-2xl font-extrabold text-blue-900">{items.filter((item) => item.item_name.trim()).length}</p>
              </div>
              <div className="rounded-xl bg-indigo-50 px-3 py-4">
                <p className="text-xs font-semibold text-indigo-700">Total jumlah</p>
                <p className="mt-1 text-2xl font-extrabold text-indigo-900">
                  {items.filter((item) => item.item_name.trim()).reduce((total, item) => total + (Number(item.quantity) || 0), 0)}
                </p>
              </div>
            </div>

            <div className="flex min-h-0 flex-1 flex-col space-y-2">
              <p className="text-sm font-bold text-slate-700">Item yang dimohonkan</p>
              {items.filter((item) => item.item_name.trim()).length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-6 text-center">
                  <p className="text-sm font-semibold text-slate-500">Belum ada item diisi</p>
                  <p className="mt-1 text-xs text-slate-400">Item yang diisi akan muncul di sini.</p>
                </div>
              ) : (
                <div className="flex min-h-[120px] min-w-0 flex-1 flex-col gap-2 overflow-y-auto pr-1">
                  {items.map((item, index) => item.item_name.trim() ? (
                    <div key={index} className="flex min-h-[76px] min-w-0 flex-1 items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-sm font-extrabold text-indigo-700">
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="break-words text-sm font-bold text-slate-800">{item.item_name}</p>
                          <p className="mt-1 text-xs text-slate-500">Jumlah: <span className="font-semibold text-slate-700">{item.quantity} {item.unit}</span></p>
                        </div>
                      </div>
                    </div>
                  ) : null)}
                </div>
              )}
            </div>
          </aside>
        </div>

        {/* Alasan & Link Referensi */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

          {/* Alasan */}
          <Card>
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-base">Alasan Permohonan</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={5}
                placeholder="Jelaskan alasan mengapa item ini dibutuhkan (opsional)..."
                className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring resize-none"
              />
            </CardContent>
          </Card>

          {/* Link Referensi */}
          <Card>
            <CardHeader className="pb-3 border-b flex-row items-center justify-between">
              <CardTitle className="text-base">Link Referensi</CardTitle>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-xs h-7 px-2"
                onClick={() => setReferenceLinks([...referenceLinks, ""])}
              >
                <Plus className="mr-1 h-3 w-3" />
                Tambah
              </Button>
            </CardHeader>
            <CardContent className="pt-4 space-y-2">
              {referenceLinks.map((link, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input
                    type="url"
                    value={link}
                    onChange={(e) => {
                      const updated = [...referenceLinks];
                      updated[idx] = e.target.value;
                      setReferenceLinks(updated);
                    }}
                    placeholder="https://contoh.com/referensi"
                  />
                  {referenceLinks.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setReferenceLinks(referenceLinks.filter((_, i) => i !== idx))}
                      className="text-muted-foreground hover:text-destructive transition-colors shrink-0"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))}
              <p className="text-xs text-muted-foreground">
                Opsional — link ke katalog atau referensi item ATK
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => navigate("/app/atk-requests")}
          >
            Batal
          </Button>
          <Button type="submit" disabled={saving}>
            {saving
              ? <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-background border-t-transparent" />
              : <Save className="mr-2 h-4 w-4" />
            }
            {saving ? "Menyimpan..." : "Simpan Permohonan"}
          </Button>
        </div>

      </form>
    </div>
  );
}
