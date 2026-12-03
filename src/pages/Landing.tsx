import { Link } from "react-router-dom";
import { useState, useEffect } from "react";
import {
  FileText,
  CheckSquare,
  MessageSquare,
  BarChart3,
  Lock,
  Users,
  LogIn,
  ArrowRight,
  Sparkles,
  Clock,
  TrendingUp,
  Shield,
  Zap,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

// Counter animation component
function Counter({ end, suffix = "" }: { end: number; suffix?: string }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const duration = 2000;
    const steps = 60;
    const increment = end / steps;
    let current = 0;

    const timer = setInterval(() => {
      current += increment;
      if (current >= end) {
        setCount(end);
        clearInterval(timer);
      } else {
        setCount(Math.floor(current));
      }
    }, duration / steps);

    return () => clearInterval(timer);
  }, [end]);

  return <span>{count}{suffix}</span>;
}

export default function Landing() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50 text-slate-900 overflow-hidden">

      {/* Animated Background Orbs */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-20%] left-[-10%] w-[600px] h-[600px] bg-blue-400/20 rounded-full blur-[120px] animate-pulse" />
        <div className="absolute top-[20%] right-[-10%] w-[500px] h-[500px] bg-purple-400/15 rounded-full blur-[100px] animate-pulse" style={{ animationDelay: "1s" }} />
        <div className="absolute bottom-[-10%] left-[30%] w-[400px] h-[400px] bg-cyan-400/10 rounded-full blur-[80px] animate-pulse" style={{ animationDelay: "2s" }} />
      </div>

      {/* Navbar */}
      <nav className="fixed top-0 inset-x-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/si-ismed-logo.svg" alt="Logo SI-ISMED" className="h-10 w-10" />
            <div>
              <div className="font-bold text-lg">SI-ISMED</div>
              <div className="text-xs text-muted-foreground">Sistem Manajemen Penyediaan</div>
            </div>
          </div>
          <Button asChild size="sm" className="rounded-full shadow-lg shadow-primary/25 gap-2">
            <Link to="/login">
              <LogIn size={15} />
              Masuk
            </Link>
          </Button>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative min-h-screen flex items-center pt-16 px-4">
        <div className="max-w-7xl mx-auto w-full grid lg:grid-cols-2 gap-12 items-center">

          {/* Left Content */}
          <div className="relative z-10">
            <Badge variant="secondary" className="gap-1.5 mb-6 rounded-full px-4 py-1.5">
              <Sparkles size={13} />
              Solusi Digital Terbaru 2025
            </Badge>

            <div className="mb-6">
              <h1 className="text-6xl sm:text-7xl lg:text-8xl font-black leading-[0.9] tracking-tight">
                <span className="bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-400 bg-clip-text text-transparent">
                  SI-ISMED
                </span>
              </h1>
              <div className="flex items-center gap-2 mt-4 mb-3">
                <div className="h-[3px] w-12 bg-gradient-to-r from-blue-600 to-cyan-400 rounded-full" />
                <div className="h-[3px] w-4 bg-blue-300 rounded-full" />
              </div>
              <p className="text-sm sm:text-base lg:text-lg font-bold text-muted-foreground tracking-[0.2em] uppercase">
                Sistem Manajemen Penyediaan
              </p>
              <p className="text-xs sm:text-sm font-semibold text-muted-foreground/70 tracking-[0.2em] uppercase mt-1">
                Badan Pusat Statistik Kepulauan Seribu
              </p>
            </div>

            <div className="flex flex-wrap gap-4 mb-10">
              <Button asChild size="lg" className="rounded-2xl gap-2 text-base font-bold shadow-xl shadow-primary/25 hover:-translate-y-0.5 transition-transform group">
                <Link to="/login">
                  Masuk Sekarang
                  <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
                </Link>
              </Button>
              <Button variant="outline" size="lg" className="rounded-2xl gap-2 text-base font-semibold">
                Lihat Demo
              </Button>
            </div>

            {/* Trust Pills */}
            <div className="flex flex-wrap gap-3">
              <Badge variant="outline" className="gap-2 px-4 py-1.5 rounded-full text-green-700 border-green-200 bg-green-50 hover:bg-green-50">
                <CheckSquare size={13} />
                Transparan
              </Badge>
              <Badge variant="outline" className="gap-2 px-4 py-1.5 rounded-full text-blue-700 border-blue-200 bg-blue-50 hover:bg-blue-50">
                <Zap size={13} />
                Real-time
              </Badge>
              <Badge variant="outline" className="gap-2 px-4 py-1.5 rounded-full text-purple-700 border-purple-200 bg-purple-50 hover:bg-purple-50">
                <MessageSquare size={13} />
                Terintegrasi WhatsApp
              </Badge>
            </div>
          </div>

          {/* Right - Floating Preview Card */}
          <div className="relative hidden lg:block">
            <Card className="relative backdrop-blur-xl border shadow-2xl transform rotate-2 hover:rotate-0 transition-transform duration-500 overflow-hidden">
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-xl flex items-center justify-center text-white">
                      <BarChart3 size={20} />
                    </div>
                    <div>
                      <div className="font-bold text-sm">Dashboard ATK</div>
                      <div className="text-xs text-muted-foreground">Live Preview</div>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <div className="w-3 h-3 bg-red-500 rounded-full" />
                    <div className="w-3 h-3 bg-yellow-500 rounded-full" />
                    <div className="w-3 h-3 bg-green-500 rounded-full" />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 mb-4">
                  {[
                    { label: "Pending",  value: "12", color: "from-yellow-500 to-orange-500" },
                    { label: "Approved", value: "45", color: "from-green-500 to-emerald-500" },
                    { label: "Stok",     value: "89", color: "from-blue-500 to-cyan-500"    },
                  ].map((item, i) => (
                    <div key={i} className="bg-muted rounded-xl p-3 text-center border">
                      <div className={`text-xl font-bold bg-gradient-to-r ${item.color} bg-clip-text text-transparent`}>
                        {item.value}
                      </div>
                      <div className="text-xs text-muted-foreground">{item.label}</div>
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  {[
                    { item: "Kertas HVS A4", qty: "10 rim",  status: "approved" },
                    { item: "Pulpen Hitam",   qty: "24 pcs",  status: "pending"  },
                    { item: "Staples",        qty: "5 box",   status: "approved" },
                  ].map((req, i) => (
                    <div key={i} className="flex items-center justify-between p-3 bg-muted rounded-xl border">
                      <div className="flex items-center gap-3">
                        <div className={`w-2 h-2 rounded-full ${req.status === "approved" ? "bg-green-500" : "bg-yellow-500"}`} />
                        <span className="text-sm">{req.item}</span>
                      </div>
                      <span className="text-xs text-muted-foreground">{req.qty}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Badge className="absolute -top-4 -right-4 bg-gradient-to-r from-green-500 to-emerald-500 text-white px-4 py-2 rounded-full shadow-lg animate-bounce border-0">
              ✓ Real-time
            </Badge>

            <Card className="absolute -bottom-4 -left-8 shadow-xl border">
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center text-blue-600">
                    <MessageSquare size={18} />
                  </div>
                  <div>
                    <div className="text-sm font-semibold">Notifikasi WhatsApp</div>
                    <div className="text-xs text-muted-foreground">Request #0042 disetujui</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Stats Bar */}
      <section className="relative py-12 bg-background/70 backdrop-blur-sm">
        <Separator />
        <div className="max-w-6xl mx-auto px-4 py-12">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {[
              { icon: FileText,   value: 500, suffix: "+", label: "Permintaan Diproses", color: "text-blue-600"   },
              { icon: Users,      value: 50,  suffix: "",  label: "Pengguna Aktif",       color: "text-purple-600" },
              { icon: TrendingUp, value: 99,  suffix: "%", label: "Tingkat Approval",     color: "text-green-600"  },
              { icon: Clock,      value: 24,  suffix: "h", label: "Response Time",        color: "text-cyan-600"   },
            ].map((stat, i) => (
              <div key={i} className="text-center">
                <stat.icon size={24} className={`mx-auto mb-3 ${stat.color}`} />
                <div className="text-3xl font-black mb-1">
                  <Counter end={stat.value} suffix={stat.suffix} />
                </div>
                <div className="text-sm text-muted-foreground">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
        <Separator />
      </section>

      {/* Features Bento Grid */}
      <section className="py-24 relative">
        <div className="max-w-6xl mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-black mb-4">
              Fitur <span className="text-blue-600">Unggulan</span>
            </h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              SI-ISMED hadir dengan fitur lengkap untuk manajemen ATK yang modern dan efisien
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            {/* Large Card */}
            <Card className="md:col-span-2 bg-gradient-to-br from-blue-50 to-blue-100/50 border-blue-200 hover:border-blue-300 transition-all group">
              <CardContent className="p-8">
                <div className="flex items-start justify-between mb-6">
                  <div className="w-14 h-14 bg-blue-100 rounded-2xl flex items-center justify-center text-blue-600 group-hover:scale-110 transition-transform">
                    <BarChart3 size={28} />
                  </div>
                  <ChevronRight size={20} className="text-muted-foreground group-hover:text-blue-600 group-hover:translate-x-1 transition-all" />
                </div>
                <h3 className="text-xl font-bold mb-2">Dashboard Real-time</h3>
                <p className="text-muted-foreground mb-6">
                  Monitoring stok, permintaan, dan approval secara real-time dengan visualisasi yang intuitif
                </p>
                <div className="grid grid-cols-4 gap-3">
                  {["Pending", "Verified", "Approved", "Completed"].map((s, i) => (
                    <Card key={i} className="shadow-sm">
                      <CardContent className="p-3 text-center">
                        <div className="text-lg font-bold">{[12, 8, 45, 123][i]}</div>
                        <div className="text-xs text-muted-foreground">{s}</div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Right Cards */}
            <div className="space-y-4">
              {[
                { icon: CheckSquare, color: "bg-green-100 text-green-600",  border: "hover:border-green-300",  title: "Multi-level Approval",    desc: "Workflow approval transparan" },
                { icon: MessageSquare, color: "bg-purple-100 text-purple-600", border: "hover:border-purple-300", title: "Notifikasi WhatsApp",     desc: "Alert langsung ke WA"        },
              ].map(({ icon: Icon, color, border, title, desc }, i) => (
                <Card key={i} className={`${border} hover:shadow-lg transition-all group`}>
                  <CardContent className="p-6">
                    <div className={`w-12 h-12 ${color} rounded-xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform`}>
                      <Icon size={24} />
                    </div>
                    <h3 className="font-bold mb-1">{title}</h3>
                    <p className="text-sm text-muted-foreground">{desc}</p>
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Bottom Row */}
            {[
              { icon: Lock,   color: "bg-red-100 text-red-600",    border: "hover:border-red-300",    title: "Aman & Terkontrol", desc: "Role-based access control"  },
              { icon: Zap,    color: "bg-yellow-100 text-yellow-600", border: "hover:border-yellow-300", title: "Proses Cepat",     desc: "Workflow yang efisien"      },
              { icon: Shield, color: "bg-cyan-100 text-cyan-600",   border: "hover:border-cyan-300",   title: "Audit Trail",       desc: "Tracking lengkap aktivitas" },
            ].map(({ icon: Icon, color, border, title, desc }, i) => (
              <Card key={i} className={`${border} hover:shadow-lg transition-all group`}>
                <CardContent className="p-6">
                  <div className={`w-12 h-12 ${color} rounded-xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform`}>
                    <Icon size={24} />
                  </div>
                  <h3 className="font-bold mb-1">{title}</h3>
                  <p className="text-sm text-muted-foreground">{desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-24 bg-muted/50 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-black mb-4">Cara Kerja</h2>
            <p className="text-muted-foreground">Proses sederhana dalam 4 langkah</p>
          </div>

          <div className="grid md:grid-cols-4 gap-8">
            {[
              { step: 1, title: "Buat Request", desc: "Ajukan permintaan ATK melalui form digital",  icon: FileText   },
              { step: 2, title: "Verifikasi",   desc: "Admin memverifikasi ketersediaan stok",        icon: CheckSquare },
              { step: 3, title: "Approval",     desc: "Pimpinan menyetujui permintaan",               icon: Shield      },
              { step: 4, title: "Selesai",      desc: "Cetak surat dan ambil barang",                 icon: Sparkles    },
            ].map((item, i) => (
              <div key={i} className="relative text-center">
                <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-blue-700 rounded-2xl flex items-center justify-center mx-auto mb-4 text-2xl font-black text-white shadow-lg shadow-blue-500/25">
                  {item.step}
                </div>
                <h3 className="font-bold mb-2">{item.title}</h3>
                <p className="text-sm text-muted-foreground">{item.desc}</p>
                {i < 3 && (
                  <div className="hidden md:block absolute top-8 left-[60%] w-[80%] h-0.5 bg-gradient-to-r from-blue-300 to-transparent" />
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24 relative">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <h2 className="text-3xl sm:text-4xl font-black mb-6">
            Siap Mendigitalkan<br />Manajemen ATK Anda?
          </h2>
          <p className="text-muted-foreground mb-10 max-w-xl mx-auto">
            Bergabung dengan pengguna lainnya dan nikmati kemudahan pengelolaan ATK yang modern
          </p>
          <Button asChild size="lg" className="rounded-2xl gap-3 text-xl px-10 py-6 h-auto shadow-xl shadow-primary/25 hover:-translate-y-1 transition-transform">
            <Link to="/login">
              Mulai Sekarang
              <ArrowRight size={22} />
            </Link>
          </Button>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-10 bg-background/80 backdrop-blur-sm">
        <Separator className="mb-10" />
        <div className="max-w-6xl mx-auto px-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <img src="/si-ismed-logo.svg" alt="Logo SI-ISMED" className="h-8 w-8" />
              <span className="text-muted-foreground text-sm">
                © {new Date().getFullYear()} SI-ISMED — BPS Kepulauan Seribu
              </span>
            </div>
            <div className="flex gap-6 text-sm text-muted-foreground">
              <a href="#" className="hover:text-foreground transition-colors">Bantuan</a>
              <a href="#" className="hover:text-foreground transition-colors">Kontak</a>
              <a href="#" className="hover:text-foreground transition-colors">Kebijakan Privasi</a>
            </div>
          </div>
        </div>
      </footer>

    </div>
  );
}
