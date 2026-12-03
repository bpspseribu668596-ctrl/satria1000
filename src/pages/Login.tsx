
import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await login(username.trim(), password);
      navigate("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login gagal");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-blue-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">

        <Card className="shadow-2xl border-0 rounded-2xl overflow-hidden">

          <CardHeader className="flex flex-col items-center justify-center text-center pt-9 pb-5 gap-4">

            {/* Logo SI-ISMED */}
            <div className="flex w-full items-center justify-center">
              <img
                src="/si-ismed-logo.svg"
                alt="Logo SI-ISMED"
                className="block h-24 w-24 object-contain"
              />
            </div>

            {/* Judul */}
            <div className="space-y-1">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Masuk ke Sistem
              </h1>

              <p className="text-sm text-muted-foreground">
                SI-ISMED — Sistem Manajemen Penyediaan
              </p>
            </div>

          </CardHeader>

          <CardContent className="px-7 pb-8 space-y-5">

            <form onSubmit={handleSubmit} className="space-y-4">

              {/* Username */}
              <div className="space-y-1.5">
                <Label htmlFor="username">Username</Label>
                <Input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username"
                  required
                  autoComplete="username"
                />
              </div>

              {/* Password */}
              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  required
                  autoComplete="current-password"
                />
              </div>

              {/* Error */}
              {error && (
                <p className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-md px-3 py-2">
                  {error}
                </p>
              )}

              {/* Tombol Login */}
              <Button
                type="submit"
                className="w-full"
                size="lg"
                disabled={loading}
              >
                {loading && (
                  <Loader2 size={16} className="animate-spin mr-2" />
                )}
                {loading ? "Memproses..." : "Masuk"}
              </Button>

            </form>

          </CardContent>
        </Card>

        {/* Kembali ke Beranda */}
        <Link
          to="/"
          className="flex items-center justify-center gap-2 mt-6 text-white/70 hover:text-white transition-colors text-sm"
        >
          <ArrowLeft size={16} />
          Kembali ke Beranda
        </Link>

      </div>
    </div>
  );
}
