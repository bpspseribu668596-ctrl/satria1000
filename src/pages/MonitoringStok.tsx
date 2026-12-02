import { useEffect, useState } from "react";
import { db } from "../lib/db";
import { useAuth } from "../context/AuthContext";
import { Package, TrendingUp, AlertTriangle, Banknote } from "lucide-react";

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

      const [
        initialBalances,
        purchaseItems,
        approvedRequests,
        transferMasukItems,
        transferKeluarItems,
      ] = await Promise.all([
        db.initial_balances.where("year").equals(currentYear).toArray(),
        db.purchase_items.toArray(),
        db.requests.where("status").equals("diserahkan").toArray(),
        db.transfer_masuk_items.toArray(),
        db.transfer_keluar_items.toArray(),
      ]);

      const stockMap = new Map<string, StockItem>();

      const getOrCreate = (name: string, unit: string, cat = "") => {
        const key = name.toLowerCase();
        if (!stockMap.has(key)) {
          stockMap.set(key, {
            item_name: name,
            category: cat,
            unit: unit || "",
            stock_in: 0,
            stock_out: 0,
            stock_balance: 0,
            unit_price: 0,
            total_value: 0,
          });
        }
        return stockMap.get(key)!;
      };

      for (const b of initialBalances) {
        const item = getOrCreate(b.item_name, b.unit);
        item.stock_in += Number(b.quantity) || 0;
        // Gunakan harga dari saldo awal sebagai fallback
        if (!item.unit_price && Number(b.unit_price) > 0) {
          item.unit_price = Number(b.unit_price);
        }
      }
      for (const p of purchaseItems) {
        const item = getOrCreate(p.item_name, p.unit);
        item.stock_in += Number(p.quantity) || 0;
        // Harga dari pembelian selalu menimpa (lebih akurat / terbaru)
        if (Number(p.unit_price) > 0) {
          item.unit_price = Number(p.unit_price);
        }
      }
      for (const t of transferMasukItems) {
        const item = getOrCreate(t.item_name, t.unit);
        item.stock_in += Number(t.quantity) || 0;
        if (!item.unit_price && Number(t.unit_price) > 0) {
          item.unit_price = Number(t.unit_price);
        }
      }
      for (const t of transferKeluarItems) {
        getOrCreate(t.item_name, t.unit).stock_out += Number(t.quantity) || 0;
      }
      for (const req of approvedRequests) {
        for (const ri of req.items || []) {
          getOrCreate(ri.name, ri.unit).stock_out += Number(ri.quantity) || 0;
        }
      }

      for (const m of masterItems) {
        const item = getOrCreate(m.name, m.unit, m.item_code || "");
        if (!item.category && m.item_code) item.category = m.item_code;
      }

      setStockItems(
        Array.from(stockMap.values()).map((i) => {
          const balance = i.stock_in - i.stock_out;
          return {
            ...i,
            stock_balance: balance,
            total_value: balance > 0 ? balance * i.unit_price : 0,
          };
        })
      );
    } catch (err) {
      console.error("Error calculating stock:", err);
    } finally {
      setStockLoading(false);
    }
  };

  useEffect(() => {
    calculateStock();
  }, []);

  const filteredStock = stockItems.filter((i) =>
    i.item_name.toLowerCase().includes(stockFilter.toLowerCase())
  );
  const totalStock = filteredStock.reduce((s, i) => s + i.stock_balance, 0);
  const lowStockCount = filteredStock.filter(
    (i) => i.stock_balance > 0 && i.stock_balance < 10
  ).length;
  const totalNilai = filteredStock.reduce((s, i) => s + i.total_value, 0);

  const formatNumber = (n: number) =>
    new Intl.NumberFormat("id-ID", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(n);

  const formatRupiah = (n: number) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(n);

  // Guard — halaman ini hanya untuk role yang sesuai
  const canView = user?.role?.some((r) =>
    ["admin", "operator", "kasubbag"].includes(r)
  );
  if (!canView) {
    return (
      <div className="flex items-center justify-center h-64 text-slate-500">
        Anda tidak memiliki akses ke halaman ini.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-bold text-slate-800">
          Monitoring Stok Persediaan
        </h1>
        {stockLoading && (
          <div className="animate-spin rounded-full h-5 w-5 border-2 border-blue-500 border-t-transparent" />
        )}
      </div>

      {/* Statistik */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-2xl p-5 text-white shadow-lg">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-white/20 rounded-xl">
              <Package size={24} />
            </div>
            <div>
              <div className="text-blue-100 text-sm">Total Item</div>
              <div className="text-2xl font-bold">
                {formatNumber(filteredStock.length)}
              </div>
            </div>
          </div>
        </div>
        <div className="bg-gradient-to-br from-green-500 to-green-600 rounded-2xl p-5 text-white shadow-lg">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-white/20 rounded-xl">
              <TrendingUp size={24} />
            </div>
            <div>
              <div className="text-green-100 text-sm">Total Stok</div>
              <div className="text-2xl font-bold">
                {formatNumber(totalStock)}
              </div>
            </div>
          </div>
        </div>
        <div className="bg-gradient-to-br from-yellow-500 to-yellow-600 rounded-2xl p-5 text-white shadow-lg">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-white/20 rounded-xl">
              <AlertTriangle size={24} />
            </div>
            <div>
              <div className="text-yellow-100 text-sm">Stok Menipis</div>
              <div className="text-2xl font-bold">
                {formatNumber(lowStockCount)}
              </div>
            </div>
          </div>
        </div>
        <div className="bg-gradient-to-br from-purple-500 to-purple-600 rounded-2xl p-5 text-white shadow-lg">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-white/20 rounded-xl">
              <Banknote size={24} />
            </div>
            <div>
              <div className="text-purple-100 text-sm">Total Nilai</div>
              <div className="text-lg font-bold leading-tight">
                {formatRupiah(totalNilai)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filter + Tabel */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="p-4 border-b border-slate-100">
          <input
            type="text"
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value)}
            placeholder="Cari nama barang..."
            className="w-full md:w-80 px-4 py-2.5 rounded-xl border-2 border-slate-200 focus:border-blue-500 focus:outline-none text-sm"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-bold text-slate-600 uppercase">
                  Nama Barang
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold text-slate-600 uppercase">
                  Kode Barang
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold text-slate-600 uppercase">
                  Satuan
                </th>
                <th className="px-4 py-3 text-right text-xs font-bold text-slate-600 uppercase">
                  Masuk
                </th>
                <th className="px-4 py-3 text-right text-xs font-bold text-slate-600 uppercase">
                  Keluar
                </th>
                <th className="px-4 py-3 text-right text-xs font-bold text-slate-600 uppercase">
                  Sisa
                </th>
                <th className="px-4 py-3 text-right text-xs font-bold text-slate-600 uppercase">
                  Harga Satuan
                </th>
                <th className="px-4 py-3 text-right text-xs font-bold text-slate-600 uppercase">
                  Total Nilai
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStock.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-slate-400"
                  >
                    {stockLoading ? "Memuat data stok..." : "Tidak ada data"}
                  </td>
                </tr>
              ) : (
                filteredStock.map((item, index) => (
                  <tr
                    key={index}
                    className="hover:bg-slate-50 transition-colors"
                  >
                    <td className="px-4 py-3 font-semibold text-slate-800 text-sm">
                      {item.item_name}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 font-mono">
                      {item.category || "-"}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {item.unit}
                    </td>
                    <td className="px-4 py-3 text-sm text-green-600 text-right font-bold">
                      {item.stock_in > 0
                        ? `+${formatNumber(item.stock_in)}`
                        : "0"}
                    </td>
                    <td className="px-4 py-3 text-sm text-red-600 text-right font-bold">
                      {item.stock_out > 0
                        ? `-${formatNumber(item.stock_out)}`
                        : "0"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`font-bold text-sm ${
                          item.stock_balance < 0
                            ? "text-red-700"
                            : item.stock_balance < 10
                            ? "text-amber-600"
                            : "text-slate-800"
                        }`}
                      >
                        {formatNumber(item.stock_balance)}
                        {item.stock_balance < 10 &&
                          item.stock_balance > 0 &&
                          " ⚠️"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600 text-right">
                      {item.unit_price > 0
                        ? formatRupiah(item.unit_price)
                        : <span className="text-slate-300">-</span>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className={`font-bold text-sm ${item.total_value > 0 ? "text-purple-700" : "text-slate-300"}`}>
                        {item.total_value > 0
                          ? formatRupiah(item.total_value)
                          : "-"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {filteredStock.length > 0 && (
              <tfoot className="bg-slate-50 border-t-2 border-slate-200">
                <tr>
                  <td colSpan={5} className="px-4 py-3 text-sm font-bold text-slate-600">
                    Total
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-slate-800">
                    {formatNumber(totalStock)}
                  </td>
                  <td className="px-4 py-3" />
                  <td className="px-4 py-3 text-right font-bold text-purple-700">
                    {formatRupiah(totalNilai)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
