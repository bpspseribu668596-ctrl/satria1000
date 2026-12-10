import { useEffect, useState, useRef } from "react";
import { db, type User, hashPassword } from "../lib/db";
import { BAGIAN_OPTIONS } from "../lib/workUnits";
import { useDialog } from "../hooks/useDialog";
import Dialog from "../components/Dialog";
import { Plus, Trash2, Edit, Upload, Download, Database } from "lucide-react";
import * as XLSX from "xlsx";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";

export default function Users() {
  const { dialogState, closeDialog, alert, confirm } = useDialog();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({
    nip: "", username: "", name: "", password: "",
    role: ["user"] as User["role"], bagian: "",
  });

  const roleLabels: Record<string, string> = {
    admin: "Administrator", operator: "Operator", user: "User", kasubbag: "Kasubbag",
  };

  const roleBadgeVariant: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
    admin: "default", operator: "secondary", kasubbag: "outline", user: "outline",
  };

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      const data = await db.users.toArray();
      setUsers(data);
    } catch (err) {
      console.error("Error loading users:", err);
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setForm({ nip: "", username: "", name: "", password: "", role: ["user"], bagian: "" });
    setEditingId(null);
  };

  const handleEdit = (user: User) => {
    setForm({ nip: user.nip, username: user.username, name: user.name, password: "", role: user.role, bagian: user.bagian });
    setEditingId(user.id!);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const userData: any = { nip: form.nip, username: form.username, name: form.name, role: form.role, bagian: form.bagian };
      if (form.password) userData.password_hash = await hashPassword(form.password);
      if (editingId) {
        await db.users.update(editingId, userData);
      } else {
        if (!form.password) throw new Error("Password wajib diisi untuk user baru");
        userData.created_at = new Date().toISOString();
        await db.users.add(userData as User);
      }
      setShowModal(false);
      resetForm();
      loadData();
    } catch (err) {
      await alert("Gagal: " + (err as Error).message);
    }
  };

  const toggleRole = async (role: string) => {
    const currentRoles = [...form.role];
    const index = currentRoles.indexOf(role as unknown as User["role"][number]);
    if (index > -1) {
      if (currentRoles.length > 1) currentRoles.splice(index, 1);
      else await alert("User harus memiliki minimal satu role");
    } else {
      currentRoles.push(role as unknown as User["role"][number]);
    }
    setForm({ ...form, role: currentRoles as User["role"] });
  };

  const handleDelete = async (id: number) => {
    const ok = await confirm("Yakin hapus user ini?", { destructive: true, confirmLabel: "Ya, Hapus" });
    if (!ok) return;
    await db.users.delete(id);
    loadData();
  };

  const [backingUp, setBackingUp] = useState(false);

  const excelInputRef = useRef<HTMLInputElement>(null);

  const handleBackupDb = async () => {
    setBackingUp(true);
    try {
      const session = JSON.parse(localStorage.getItem("atk_session") || "null");
      const token = session?.token || "";
      const apiBase = import.meta.env.DEV ? "http://localhost:5000/api" : "/api";

      const res = await fetch(`${apiBase}/admin/backup-db`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Gagal backup" }));
        await alert(err.error || "Gagal backup database");
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const timestamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-");
      a.href = url;
      a.download = `backup_si-ismed_${timestamp}.sql`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      await alert("Gagal backup: " + (err as Error).message);
    } finally {
      setBackingUp(false);
    }
  };



  const handleExport = () => {
    const data = users.map((u) => ({
      NIP: u.nip, NAMA: u.name, ROLE: u.role.join(", "), BAGIAN: u.bagian, USERNAME: u.username, PASSWORD: "",
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Users");
    XLSX.writeFile(wb, "Data_User_ATK.xlsx");
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data);
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const jsonData = XLSX.utils.sheet_to_json(worksheet) as any[];
      for (const row of jsonData) {
        const nip = String(row.NIP || "");
        const username = String(row.USERNAME || nip || "");
        if (!username) continue;
        const roles = String(row.ROLE || "user").split(",").map((r) => r.trim().toLowerCase())
          .map((r) => { if (r === "pegawai") return "user"; if (r === "verifikator") return "operator"; if (r === "penanggungjawab") return "kasubbag"; return r; })
          .filter((r) => ["admin", "operator", "user", "kasubbag"].includes(r)) as User["role"];
        const existing = await db.users.where("username").equals(username).first();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const userData: any = {
          nip: nip || (existing?.nip ?? ""),
          name: row.NAMA || existing?.name || "User Baru",
          role: roles.length > 0 ? roles : (existing?.role ?? ["user"]),
          bagian: row["BAGIAN"] || existing?.bagian || "",
        };
        if (row.PASSWORD) userData.password_hash = await hashPassword(String(row.PASSWORD));
        if (existing) {
          await db.users.update(existing.id!, userData);
        } else {
          if (!userData.password_hash) userData.password_hash = await hashPassword("123456");
          userData.username = username;
          userData.created_at = new Date().toISOString();
          await db.users.add(userData as User);
        }
      }
      await alert("Import selesai");
      loadData();
    } catch (err) {
      await alert("Gagal import: " + (err as Error).message);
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
          <h1 className="text-2xl font-bold tracking-tight">Kelola Pengguna</h1>
          <p className="text-sm text-muted-foreground">Manajemen akun pengguna sistem.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input type="file" ref={excelInputRef} onChange={handleImport} className="hidden" accept=".xlsx,.xls" />
          <Button variant="outline" onClick={() => excelInputRef.current?.click()}>
            <Upload className="mr-2 h-4 w-4" /> Import Excel
          </Button>
          <Button variant="outline" onClick={handleExport}>
            <Download className="mr-2 h-4 w-4" /> Export Excel
          </Button>
          <Button variant="outline" onClick={handleBackupDb} disabled={backingUp}>
            <Database className="mr-2 h-4 w-4" />
            {backingUp ? "Memproses..." : "Backup Database"}
          </Button>
          <Button onClick={() => setShowModal(true)}>
            <Plus className="mr-2 h-4 w-4" /> Tambah Pengguna
          </Button>
        </div>
      </div>

      {/* Table */}
      <Card>
        <CardHeader>
          <CardTitle>Daftar Pengguna</CardTitle>
          <CardDescription>{users.length} pengguna terdaftar</CardDescription>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <div className="overflow-auto max-h-[60vh]">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-background">
                <TableRow>
                  <TableHead>NIP</TableHead>
                  <TableHead>Nama</TableHead>
                  <TableHead>Username</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Bagian</TableHead>
                  <TableHead className="w-[80px]">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell className="font-mono text-sm">{user.nip}</TableCell>
                    <TableCell className="font-medium">{user.name}</TableCell>
                    <TableCell className="text-muted-foreground">{user.username}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {user.role.map((r) => (
                          <Badge key={r} variant={roleBadgeVariant[r] ?? "outline"} className="text-[10px]">
                            {roleLabels[r] ?? r}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{user.bagian || "-"}</TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button size="icon" variant="ghost" onClick={() => handleEdit(user)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => handleDelete(user.id!)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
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
          <Card className="w-full max-w-md max-h-[90vh] overflow-y-auto">
            <CardHeader>
              <CardTitle>{editingId ? "Edit Pengguna" : "Tambah Pengguna"}</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="nip">NIP</Label>
                    <Input id="nip" value={form.nip} onChange={(e) => setForm({ ...form, nip: e.target.value })} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="username">Username</Label>
                    <Input id="username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="name">Nama Lengkap</Label>
                  <Input id="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="password">Password {editingId && <span className="text-muted-foreground font-normal">(kosongkan jika tidak ganti)</span>}</Label>
                  <Input id="password" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required={!editingId} />
                </div>
                <div className="space-y-2">
                  <Label>Role <span className="text-muted-foreground font-normal">(bisa lebih dari 1)</span></Label>
                  <div className="grid grid-cols-2 gap-2">
                    {Object.entries(roleLabels).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-2 cursor-pointer p-2 rounded-lg border hover:bg-muted transition-colors">
                        <input type="checkbox" checked={form.role.includes(key as unknown as User["role"][number])} onChange={() => toggleRole(key)} className="w-4 h-4 rounded" />
                        <span className="text-sm">{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bagian">Bagian</Label>
                  <select id="bagian" value={form.bagian} onChange={(e) => setForm({ ...form, bagian: e.target.value })}
                    className="w-full px-3 py-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring">
                    <option value="">-- Pilih Bagian --</option>
                    {BAGIAN_OPTIONS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
                <Separator />
                <div className="flex gap-3">
                  <Button type="button" variant="outline" className="flex-1" onClick={() => { setShowModal(false); resetForm(); }}>Batal</Button>
                  <Button type="submit" className="flex-1">Simpan</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
