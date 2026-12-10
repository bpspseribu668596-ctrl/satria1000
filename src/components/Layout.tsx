import { useState } from "react";
import { NavLink, Outlet, useNavigate, useLocation, Link, useMatch, useResolvedPath } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  LayoutDashboard,
  BarChart2,
  ListChecks,
  ShieldCheck,
  Users as UsersIcon,
  Package,
  LogOut,
  ShoppingCart,
  PlusCircle,
  ClipboardList,
  CircleDollarSign,
  ClipboardCheck,
  ArrowDownLeft,
  ArrowUpRight,
  Inbox,
  Database,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";

// --- Tipe data nav ---
type NavItem =
  | { type: "section"; label: string; roles: string[] }
  | {
      type: "link";
      to: string;
      icon: React.ElementType;
      label: string;
      roles: string[];
      childPaths?: string[];
    };

const navItems: NavItem[] = [
  { type: "section", label: "Beranda", roles: ["user", "operator", "kasubbag", "admin"] },
  { type: "link", to: "/app", icon: LayoutDashboard, label: "Dashboard", roles: ["user", "operator", "kasubbag", "admin"] },
  { type: "link", to: "/app/monitoring-stok", icon: BarChart2, label: "Monitoring Stok", roles: ["admin", "operator", "kasubbag"] },

  { type: "section", label: "Permintaan", roles: ["user", "operator", "kasubbag", "admin"] },
  { type: "link", to: "/app/my-requests", icon: Inbox, label: "Permintaan ATK", roles: ["user", "operator", "kasubbag", "admin"], childPaths: ["/app/new-request"] },
  { type: "link", to: "/app/verification", icon: ListChecks, label: "Verifikasi Permintaan", roles: ["operator", "kasubbag", "admin"] },

  { type: "section", label: "Permohonan Pengadaan", roles: ["user", "operator", "kasubbag", "admin"] },
  { type: "link", to: "/app/atk-requests", icon: PlusCircle, label: "Permohonan Pengadaan ATK", roles: ["user", "operator", "kasubbag", "admin"], childPaths: ["/app/atk-requests/new"] },
  { type: "link", to: "/app/approval", icon: ShieldCheck, label: "Verifikasi Pengadaan", roles: ["operator", "kasubbag", "admin"] },

  { type: "section", label: "Pengelolaan Persediaan", roles: ["admin", "operator", "kasubbag"] },
  { type: "link", to: "/app/atk-items", icon: Package, label: "Master ATK", roles: ["admin", "operator", "kasubbag"] },
  { type: "link", to: "/app/initial-balance", icon: CircleDollarSign, label: "Saldo Awal", roles: ["admin", "operator"] },
  { type: "link", to: "/app/purchases", icon: ShoppingCart, label: "Pembelian", roles: ["admin", "operator"], childPaths: ["/app/purchases/"] },
  { type: "link", to: "/app/transfer-masuk", icon: ArrowDownLeft, label: "Transfer Masuk", roles: ["admin", "operator"], childPaths: ["/app/transfer-masuk/"] },
  { type: "link", to: "/app/transfer-keluar", icon: ArrowUpRight, label: "Transfer Keluar", roles: ["admin", "operator"], childPaths: ["/app/transfer-keluar/"] },
  { type: "link", to: "/app/stock-opname", icon: ClipboardCheck, label: "Stok Opname", roles: ["admin", "operator"] },

  { type: "section", label: "Monitoring & Laporan", roles: ["admin", "operator", "kasubbag"] },
  { type: "link", to: "/app/stock-card", icon: ClipboardList, label: "Kartu Kendali", roles: ["admin", "operator", "kasubbag"] },

  { type: "section", label: "Administrasi", roles: ["admin"] },
  { type: "link", to: "/app/users", icon: UsersIcon, label: "Kelola User", roles: ["admin"] },
];

// Inner component — needs to be inside SidebarProvider to use useSidebar
function SidebarNavItem({
  item,
  user,
  location,
  onNavigate,
}: {
  item: Extract<NavItem, { type: "link" }>;
  user: { role: string[] } | null;
  location: { pathname: string };
  onNavigate: () => void;
}) {
  const Icon = item.icon;
  const resolved = useResolvedPath(item.to);
  const matchExact = useMatch({ path: resolved.pathname, end: true });
  const isChildActive = item.childPaths?.some((p) => location.pathname.startsWith(p)) ?? false;

  // /app/request/:id → Verifikasi Permintaan (operator/kasubbag/admin) atau Permintaan ATK (user)
  const isRequestDetail = /^\/app\/request\/\d+/.test(location.pathname);
  const isPrivileged = (user?.role as string[]).some((r) => ["admin", "operator", "kasubbag"].includes(r));
  const isRequestDetailActive =
    isRequestDetail &&
    (
      (item.to === "/app/verification" && isPrivileged) ||
      (item.to === "/app/my-requests" && !isPrivileged)
    );

  // /app/atk-requests/:id (bukan /new) → Verifikasi Pengadaan (operator/kasubbag/admin) atau Permohonan Pengadaan ATK (user)
  const isATKDetail = /^\/app\/atk-requests\/\d+/.test(location.pathname);
  const isATKDetailActive =
    isATKDetail &&
    (
      (item.to === "/app/approval" && isPrivileged) ||
      (item.to === "/app/atk-requests" && !isPrivileged)
    );

  const isActive = !!matchExact || isChildActive || isRequestDetailActive || isATKDetailActive;

  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={isActive} tooltip={item.label}>
        <NavLink to={item.to} end={item.to === "/app"} onClick={onNavigate}>
          <Icon />
          <span>{item.label}</span>
        </NavLink>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

function AppSidebar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { setOpenMobile } = useSidebar();

  const roleDisplayName: Record<string, string> = {
    admin: "Administrator",
    operator: "Operator",
    user: "User",
    kasubbag: "Kasubbag",
  };

  const getUserRolesDisplay = () =>
    (user?.role as string[] || []).map((r) => roleDisplayName[r] || r).join(", ");

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  // Group navItems into sections
  const sections: { label: string; items: Extract<NavItem, { type: "link" }>[] }[] = [];
  let current: { label: string; items: Extract<NavItem, { type: "link" }>[] } | null = null;

  for (const item of navItems) {
    const currentRoles = (user?.role || []) as string[];
    const hasAccess = (item.roles as string[]).some((r) => currentRoles.includes(r));
    if (!hasAccess) continue;

    if (item.type === "section") {
      current = { label: item.label, items: [] };
      sections.push(current);
    } else if (item.type === "link" && current) {
      current.items.push(item);
    }
  }

  return (
    <Sidebar
      collapsible="icon"
      className="print:hidden"
      style={{
        "--sidebar": "#1e3a6e",
        "--sidebar-foreground": "#e8edf5",
        "--sidebar-accent": "#2d4f8a",
        "--sidebar-accent-foreground": "#e8edf5",
        "--sidebar-border": "rgba(255,255,255,0.1)",
        "--sidebar-primary": "#3b82f6",
        "--sidebar-primary-foreground": "#ffffff",
      } as React.CSSProperties}
    >
      <SidebarHeader className="border-b border-sidebar-border">
        <Link
          to="/app"
          title="Kembali ke Dashboard SI-ISMED"
          aria-label="SI-ISMED - Kembali ke Dashboard"
          onClick={() => setOpenMobile(false)}
          className="block rounded-md outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        >
          <div className="flex items-center gap-2.5 px-1 py-1">
            <img
              src="/si-ismed-logo-light.svg"
              alt="Logo SI-ISMED"
              className="h-8 w-8 shrink-0 object-contain"
            />
            <div className="flex-1 overflow-hidden group-data-[collapsible=icon]:hidden">
              <div className="font-bold text-sm leading-tight">SI-ISMED</div>
              <div className="text-[10px] text-sidebar-foreground/50 leading-tight">
                Sistem Manajemen Penyediaan
              </div>
            </div>
          </div>
        </Link>
      </SidebarHeader>

      <SidebarContent className="sidebar-scroll">
        {sections.map((section) => (
          <SidebarGroup key={section.label}>
            <SidebarGroupLabel>{section.label}</SidebarGroupLabel>
            <SidebarMenu>
              {section.items.map((item) => (
                <SidebarNavItem
                  key={item.to}
                  item={item}
                  user={user ? { role: (user.role as string[]) } : null}
                  location={location}
                  onNavigate={() => setOpenMobile(false)}
                />
              ))}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border">
        <div className="flex items-center gap-2.5 p-2 rounded-lg group-data-[collapsible=icon]:justify-center">
          <div className="w-8 h-8 shrink-0 bg-white/20 text-white rounded-lg flex items-center justify-center font-bold text-sm">
            {user?.name.charAt(0).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0 group-data-[collapsible=icon]:hidden">
            <div className="font-semibold text-sm truncate leading-tight">{user?.name}</div>
            <div className="text-[10px] text-sidebar-foreground/50 truncate leading-tight">
              {getUserRolesDisplay()}
            </div>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleLogout}
          className="w-full justify-start gap-2 text-destructive hover:text-destructive hover:bg-destructive/10 group-data-[collapsible=icon]:justify-center"
        >
          <LogOut size={15} />
          <span className="group-data-[collapsible=icon]:hidden">Keluar</span>
        </Button>
      </SidebarFooter>
    </Sidebar>
  );
}

export default function Layout() {
  const location = useLocation();
  const { user } = useAuth();
  const [backingUp, setBackingUp] = useState(false);

  const isAdmin = (user?.role as string[] || []).includes("admin");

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
        alert(err.error || "Gagal backup database");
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
      alert("Gagal backup: " + (err as Error).message);
    } finally {
      setBackingUp(false);
    }
  };

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar />

        <div className="flex flex-1 flex-col min-w-0">
          {/* Top bar — selalu tampil, trigger untuk mobile & desktop */}
          <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b bg-background px-4 print:hidden">
            <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
            <Separator orientation="vertical" className="h-5" />
            <span className="font-semibold text-sm truncate flex-1">
              {location.pathname === "/app" ? "Dashboard" : "SI-ISMED"}
            </span>
            {isAdmin && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleBackupDb}
                disabled={backingUp}
                className="gap-1.5 print:hidden"
              >
                <Database className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{backingUp ? "Memproses..." : "Backup Database"}</span>
              </Button>
            )}
          </header>

          <main className="flex-1">
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
