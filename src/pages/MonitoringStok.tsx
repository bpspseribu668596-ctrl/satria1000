import { useEffect, useState } from "react";
import { db } from "../lib/db";
import { useAuth } from "../context/AuthContext";
import { Package, TrendingUp, AlertTriangle, Banknote, Search } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface StockItem {
  item_name: string;
  category: string;
  unit: string;
  stock_in: number;
  stock_out: number;
  stock_balance: number;
  unit_price: number;
  total_value: number;
}

export default function MonitoringStok() {
  const { user } = useAuth();
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [stockFilter, setStockFilter] = useState("");
  const [stockLoading, setStockLoading] = useState(false);

  const calculateStock = async () => {
    setStockLoading(true);
    try {
      const masterItems = await db.atk_items.toArray();
      const currentYear = new Date().getFullYear();
      const [initialBalances, purchaseItems, approvedRequests, transferMasukItems, transferKeluarItems] = await Promise.all([
        db.initial_balances.where("year").equals(currentYear).toArray(),
        db.purchase_items.toArray(),
        db.requests.where("status").anyOf(["approved","diserahkan"]).toArray(),
        db.transfer_masuk_items.toArray(),
        db.transfer_keluar_items.toArray(),
      ]);

      const stockMap = new Map<string, StockItem>();
      const getOrCreate = (name: string, unit: string, cat = "") => {
        const key = name.toLowerCase();
        if (!stockMap.has(key)) stockMap.set(key, { item_name: name, category: cat, unit: unit || "", stock_in: 0, stock_out: 0, stock_balance: 0, unit_price: 0, total_value: 0 });
        return stockMap.get(key)!;
      };

      for (const b of initialBalances) {
        const item = getOrCreate(b.item_name, b.unit);
        item.stock_in += Number(b.quantity) || 0;
        if (!item.unit_price && Number(b.unit_price) > 0) item.unit_price = Number(b.unit_price);
      }
      for (const p of purchaseItems) {
        const item = getOrCreate(p.item_name, p.unit);
        item.stock_in += Number(p.quantity) || 0;
        if (Number(p.unit_price) > 0) item.unit_price = Number(p.unit_price);
      }
      for (const t of transferMasukItems) {
        const item = getOrCreate(t.item_name, t.unit);
        item.stock_in += Number(t.quantity) || 0;
        if (!item.unit_price && Number(t.unit_price) > 0) item.unit_price = Number(t.unit_price);
      }
      for (const t of transferKeluarItems) getOrCreate(t.item_name, t.unit).stock_out += Number(t.quantity) || 0;
      for (const req of approvedRequests) for (const ri of req.items || []) getOrCreate(ri.name, ri.unit).stock_out += Number(ri.quantity) || 0;
      for (const m of masterItems) { const item = getOrCreate(m.name, m.unit, m.item_code || ""); if (!item.category && m.item_code) item.category = m.item_code; }

      setStockItems(Array.from(stockMap.values()).map((i) => {
        const balance = i.stock_in - i.stock_out;
        return { ...i, stock_balance: balance, total_value: balance > 0 ? balance * i.unit_price : 0 };
      }));
    } catch (err) {
      console.error("Error calculating stock:", err);
    } finally {
      setStockLoading(false);
    }
  };

  useEffect(() => { calculateStock(); }, []);

  const filteredStock = stockItems.filter((i) => i.item_name.toLowerCase().includes(stockFilter.toLowerCase()));
  const totalStock = filteredStock.reduce((s, i) => s + i.stock_balance, 0);
  const lowStockCount = filteredStock.filter((i) => i.stock_balance > 0 && i.stock_balance < 10).length;
  const totalNilai = filteredStock.reduce((s, i) => s + i.total_value, 0);

  const formatNumber = (n: number) => new Intl.NumberFormat("id-ID", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n);
  const formatRupiah = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n);

  const canView = user?.role?.some((r) => ["admin", "operator", "kasubbag"].includes(r));
  if (!canView) return <div className="flex min-h-[60vh] items-center justify-center text-muted-foreground">Anda tidak memiliki akses ke halaman ini.</div>;

  return (
    <div className="flex-1 space-y-4 p-4 md:p-5">
      {/* Heading */}
      <div className="flex items-center gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">Monitoring Stok Persediaan</h1>
          <p className="text-sm text-muted-foreground">Rekapitulasi stok masuk, keluar, dan saldo seluruh barang.</p>
        </div>
        {stockLoading && <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />}
      </div>

      {/* Stats */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {[
          { title: "Total Item",   value: formatNumber(filteredStock.length), desc: "jenis barang",         icon: Package,       },
          { title: "Total Stok",   value: formatNumber(totalStock),           desc: "unit keseluruhan",     icon: TrendingUp,    },
          { title: "Stok Menipis", value: formatNumber(lowStockCount),        desc: "barang < 10 unit",     icon: AlertTriangle, },
          { title: "Total Nilai",  value: formatRupiah(totalNilai),           desc: "estimasi nilai stok",  icon: Banknote,      },
        ].map(({ title, value, desc, icon: Icon }) => (
          <Card key={title}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{title}</CardTitle>
              <Icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold tabular-nums">{value}</div>
              <p className="mt-1 text-xs text-muted-foreground">{desc}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Search + Table */}
      <Card>
        <CardHeader>
          <CardTitle>Data Stok Persediaan</CardTitle>
          <CardDescription>
            <div className="relative mt-1 w-full md:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input value={stockFilter} onChange={(e) => setStockFilter(e.target.value)} placeholder="Cari nama barang..." className="pl-9" />
            </div>
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <div className="overflow-auto max-h-[60vh]">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-background">
                <TableRow>
                  <TableHead>Nama Barang</TableHead>
                  <TableHead>Kode Barang</TableHead>
                  <TableHead>Satuan</TableHead>
                  <TableHead className="text-right">Masuk</TableHead>
                  <TableHead className="text-right">Keluar</TableHead>
                  <TableHead className="text-right">Sisa</TableHead>
                  <TableHead className="text-right">Harga Satuan</TableHead>
                  <TableHead className="text-right">Total Nilai</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredStock.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="py-16 text-center text-muted-foreground">
                      {stockLoading ? "Memuat data stok..." : "Tidak ada data stok yang cocok."}
                    </TableCell>
                  </TableRow>
                ) : filteredStock.map((item, index) => (
                  <TableRow key={index}>
                    <TableCell className="font-medium">{item.item_name}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{item.category || "-"}</TableCell>
                    <TableCell className="text-muted-foreground">{item.unit}</TableCell>
                    <TableCell className="text-right font-medium text-green-700">{item.stock_in > 0 ? `+${formatNumber(item.stock_in)}` : "0"}</TableCell>
                    <TableCell className="text-right font-medium text-red-600">{item.stock_out > 0 ? `-${formatNumber(item.stock_out)}` : "0"}</TableCell>
                    <TableCell className="text-right">
                      <span className={`font-bold ${item.stock_balance < 0 ? "text-destructive" : item.stock_balance < 10 ? "text-amber-600" : ""}`}>
                        {formatNumber(item.stock_balance)}{item.stock_balance < 10 && item.stock_balance > 0 && " ⚠️"}
                      </span>
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground">{item.unit_price > 0 ? formatRupiah(item.unit_price) : "-"}</TableCell>
                    <TableCell className="text-right font-bold">{item.total_value > 0 ? formatRupiah(item.total_value) : "-"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
              {filteredStock.length > 0 && (
                <tfoot>
                  <TableRow className="bg-muted/50 font-bold">
                    <TableCell colSpan={5} className="text-right text-sm">Total</TableCell>
                    <TableCell className="text-right">{formatNumber(totalStock)}</TableCell>
                    <TableCell />
                    <TableCell className="text-right text-primary">{formatRupiah(totalNilai)}</TableCell>
                  </TableRow>
                </tfoot>
              )}
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
