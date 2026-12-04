import { useState } from "react";
import { db } from "../lib/db";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import { UNIT_OPTIONS } from "../lib/units";
import { useDialog } from "../hooks/useDialog";
import Dialog from "../components/Dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

  // ── Halaman sukses ──────────────────────────────────────────────────────────
  if (savedDocNumber) {
    return (
      <div className="flex-1 space-y-4 p-4 md:p-5">
        <div className="flex flex-col items-center justify-center py-16 text-center gap-5 max-w-md mx-auto">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
            <CheckCircle size={36} className="text-green-600" />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-bold tracking-tight">Permohonan Berhasil Disimpan!</h2>
            <p className="text-sm text-muted-foreground">
              No. Dokumen:{" "}
              <span className="font-mono font-bold text-foreground bg-muted px-2 py-0.5 rounded">
                {savedDocNumber}
              </span>
            </p>
          </div>
          <Button variant="outline" onClick={() => navigate("/app/atk-requests")}>
            Kembali ke Daftar
          </Button>
        </div>
      </div>
    );
  }

  // ── Form ────────────────────────────────────────────────────────────────────
  return (
    <div className="flex-1 space-y-4 p-4 md:p-5">
      <Dialog state={dialogState} onClose={closeDialog} />

      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Buat Permohonan Pengadaan ATK</h1>
        <p className="text-sm text-muted-foreground">
          Isi nama item, satuan, dan jumlah yang dibutuhkan. Item akan direview oleh Operator sebelum disetujui Kasubbag.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">

        {/* Daftar Item */}
        <Card>
          <CardHeader className="pb-3 border-b flex-row items-center justify-between">
            <CardTitle className="text-base">Daftar Item yang Dimohonkan</CardTitle>
            <Button type="button" size="sm" variant="outline" onClick={addRow}>
              <Plus className="mr-1.5 h-4 w-4" />
              Tambah Baris
            </Button>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="space-y-2">
              {/* Header kolom */}
              <div className="grid grid-cols-[2rem_1fr_8rem_6rem_2rem] gap-2 px-1">
                <span className="text-xs font-semibold text-muted-foreground text-center">No</span>
                <span className="text-xs font-semibold text-muted-foreground">Nama Barang</span>
                <span className="text-xs font-semibold text-muted-foreground text-center">Satuan</span>
                <span className="text-xs font-semibold text-muted-foreground text-center">Jumlah</span>
                <span />
              </div>

              {items.map((item, index) => (
                <div key={index} className="grid grid-cols-[2rem_1fr_8rem_6rem_2rem] gap-2 items-center">
                  <span className="text-xs text-muted-foreground text-center">{index + 1}</span>
                  <Input
                    value={item.item_name}
                    onChange={(e) => updateItem(index, "item_name", e.target.value)}
                    placeholder="Nama item ATK..."
                  />
                  <select
                    value={item.unit}
                    onChange={(e) => updateItem(index, "unit", e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring text-center"
                  >
                    {UNIT_OPTIONS.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                  <Input
                    type="number"
                    min="1"
                    value={item.quantity}
                    onChange={(e) => updateItem(index, "quantity", parseInt(e.target.value) || 1)}
                    className="text-center"
                  />
                  <button
                    type="button"
                    onClick={() => removeRow(index)}
                    disabled={items.length === 1}
                    className="text-muted-foreground hover:text-destructive disabled:opacity-30 transition-colors"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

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
