"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldAlert,
  ArrowRight,
} from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { useFeedback } from "@/lib/context/feedback-context";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { USER_ROLE } from "@/lib/constants/domain";

export default function SetPasswordPage() {
  const router = useRouter();
  const { notify } = useFeedback();
  const supabase = React.useMemo(() => getSupabaseBrowserClient(), []);

  const [checkingSession, setCheckingSession] = React.useState(() => Boolean(supabase));
  const [sessionEmail, setSessionEmail] = React.useState<string>("");
  const [sessionRole, setSessionRole] = React.useState<string>("");
  const [linkError, setLinkError] = React.useState<string>(() =>
    supabase ? "" : "Konfigurasi Supabase belum tersedia."
  );

  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [isDone, setIsDone] = React.useState(false);

  React.useEffect(() => {
    if (!supabase) return;

    let isMounted = true;

    const resolveInviteSession = async () => {
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const hashStr = window.location.hash.startsWith("#")
          ? window.location.hash.slice(1)
          : "";
        const hashParams = new URLSearchParams(hashStr);

        const urlError =
          searchParams.get("error_description") ||
          hashParams.get("error_description") ||
          searchParams.get("error") ||
          hashParams.get("error");

        if (urlError) {
          if (isMounted) {
            setLinkError(
              decodeURIComponent(urlError.replace(/\+/g, " ")) ||
                "Tautan undangan tidak valid atau sudah kedaluwarsa."
            );
            setCheckingSession(false);
          }
          return;
        }

        const code = searchParams.get("code");
        const tokenHash = searchParams.get("token_hash");
        const typeParam = searchParams.get("type");
        const accessToken = hashParams.get("access_token");
        const refreshToken = hashParams.get("refresh_token");

        if (code) {
          const { error: exchErr } = await supabase.auth.exchangeCodeForSession(code);
          if (exchErr && isMounted) {
            setLinkError(exchErr.message);
            setCheckingSession(false);
            return;
          }
        } else if (tokenHash && typeParam) {
          const { error: otpErr } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: typeParam as "invite" | "recovery" | "email",
          });
          if (otpErr && isMounted) {
            setLinkError(otpErr.message);
            setCheckingSession(false);
            return;
          }
        } else if (accessToken && refreshToken) {
          const { error: sessErr } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (sessErr && isMounted) {
            setLinkError(sessErr.message);
            setCheckingSession(false);
            return;
          }
        }

        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session?.user) {
          if (isMounted) {
            setLinkError(
              "Sesi undangan tidak ditemukan atau tautan sudah kedaluwarsa. Minta SuperAdmin mengirim ulang undangan akun."
            );
            setCheckingSession(false);
          }
          return;
        }

        const { data: prof } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", session.user.id)
          .single();

        if (isMounted) {
          setSessionEmail(session.user.email || "");
          setSessionRole(
            (prof?.role as string) ||
              (session.user.user_metadata?.role as string) ||
              USER_ROLE.CUSTOMER
          );
          if (window.location.hash) {
            window.history.replaceState(null, "", window.location.pathname);
          }
          setCheckingSession(false);
        }
      } catch (err) {
        if (isMounted) {
          setLinkError(
            err instanceof Error
              ? err.message
              : "Gagal memverifikasi sesi tautan undangan."
          );
          setCheckingSession(false);
        }
      }
    };

    void resolveInviteSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user && isMounted) {
        setSessionEmail(session.user.email || "");
        setLinkError("");
        setCheckingSession(false);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  const hasMinLength = password.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasNumber = /\d/.test(password);
  const matchesConfirm =
    password.length > 0 && confirmPassword.length > 0 && password === confirmPassword;

  const targetRoute =
    sessionRole === USER_ROLE.ADMIN
      ? "/admin/dashboard"
      : sessionRole === USER_ROLE.VENDOR
      ? "/vendor/pemilik"
      : sessionRole === USER_ROLE.GUIDE
      ? "/vendor/pemandu"
      : "/profile";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

    if (!hasMinLength || !hasLetter || !hasNumber) {
      notify(
        "Kata sandi minimal 8 karakter serta wajib kombinasi huruf dan angka.",
        "error"
      );
      return;
    }

    if (password !== confirmPassword) {
      notify("Konfirmasi kata sandi tidak sama.", "error");
      return;
    }

    setIsSaving(true);
    const { error } = await supabase.auth.updateUser({ password });
    setIsSaving(false);

    if (error) {
      notify(`Gagal menyimpan kata sandi: ${error.message}`, "error");
      return;
    }

    setIsDone(true);
    notify(
      "Kata sandi berhasil dibuat! Mengarahkan ke halaman akun Anda...",
      "success"
    );

    setTimeout(() => {
      router.replace(targetRoute);
    }, 1500);
  };

  return (
    <main className="min-h-screen bg-[#f4f2eb] text-stone-900 flex flex-col items-center justify-center p-4 sm:p-6 overflow-x-hidden">
      <div className="w-full max-w-md bg-white border border-stone-300 rounded-lg shadow-xl overflow-hidden">
        <div className="bg-[#14261b] text-white px-6 py-5 flex items-center justify-between border-b border-stone-800">
          <div className="bg-[#f4f2eb] px-2.5 py-1.5 rounded-lg inline-flex items-center">
            <Logo variant="full" height={28} />
          </div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#c5922e]">
            Aktivasi Akun
          </span>
        </div>

        <div className="p-6 sm:p-7 space-y-5">
          {checkingSession ? (
            <div className="py-10 text-center space-y-3">
              <KeyRound className="w-8 h-8 text-[#1d3a28] mx-auto animate-pulse" />
              <p className="font-mono text-xs text-stone-600">
                Memverifikasi tautan undangan akun GAMTARA...
              </p>
            </div>
          ) : linkError ? (
            <div className="space-y-4">
              <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs sm:text-sm">
                  <p className="font-bold text-rose-900">
                    Tautan Tidak Valid / Kedaluwarsa
                  </p>
                  <p className="text-rose-800 leading-relaxed">{linkError}</p>
                </div>
              </div>
              <Link
                href="/"
                className="w-full min-h-[44px] py-2.5 px-4 bg-[#1d3a28] hover:bg-[#152a1b] text-white rounded-lg font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors"
              >
                Kembali ke Beranda <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : isDone ? (
            <div className="py-6 text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-[#1d3a28] mx-auto" />
              <div className="space-y-1">
                <h1 className="text-lg font-bold text-stone-900">
                  Kata Sandi Berhasil Diatur
                </h1>
                <p className="text-xs sm:text-sm text-stone-600">
                  Akun Anda sudah siap digunakan. Anda akan diarahkan otomatis...
                </p>
              </div>
              <Link
                href={targetRoute}
                className="inline-flex min-h-[44px] px-5 py-2.5 bg-[#1d3a28] hover:bg-[#152a1b] text-white rounded-lg text-xs sm:text-sm font-semibold items-center gap-2 transition-colors"
              >
                Buka Portal Sekarang <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#1d3a28]">
                  <Lock className="w-3.5 h-3.5 text-[#c5922e]" /> Setel Kata Sandi Pertama
                </span>
                <h1 className="text-[clamp(1.25rem,2.5vw,1.5rem)] font-bold text-stone-900">
                  Buat Kata Sandi Akun Anda
                </h1>
                {sessionEmail && (
                  <p className="text-xs text-stone-600">
                    Akun undangan:{" "}
                    <strong className="font-mono text-stone-900">{sessionEmail}</strong>
                  </p>
                )}
              </div>

              <form onSubmit={handleSubmit} className="space-y-4 text-xs sm:text-sm">
                <div>
                  <label className="block font-semibold text-stone-800 mb-1.5">
                    Kata Sandi Baru
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimal 8 karakter (huruf & angka)"
                      className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 bg-[#f4f2eb] border border-stone-300 rounded-lg focus:outline-none focus:border-[#1d3a28]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={
                        showPassword ? "Sembunyikan kata sandi" : "Lihat kata sandi"
                      }
                      className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-stone-500 hover:text-stone-900 cursor-pointer rounded-md"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-stone-800 mb-1.5">
                    Konfirmasi Kata Sandi Baru
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? "text" : "password"}
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ketik ulang kata sandi baru"
                      className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 bg-[#f4f2eb] border border-stone-300 rounded-lg focus:outline-none focus:border-[#1d3a28]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={
                        showConfirmPassword
                          ? "Sembunyikan konfirmasi kata sandi"
                          : "Lihat konfirmasi kata sandi"
                      }
                      className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-stone-500 hover:text-stone-900 cursor-pointer rounded-md"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <ul className="bg-[#f4f2eb] border border-stone-300 rounded-lg p-3 space-y-1 text-[11px] font-mono">
                  <li className={hasMinLength ? "text-emerald-700 font-bold" : "text-stone-500"}>
                    {hasMinLength ? "✓" : "•"} Minimal 8 karakter
                  </li>
                  <li className={hasLetter && hasNumber ? "text-emerald-700 font-bold" : "text-stone-500"}>
                    {hasLetter && hasNumber ? "✓" : "•"} Kombinasi huruf dan angka
                  </li>
                  <li className={matchesConfirm ? "text-emerald-700 font-bold" : "text-stone-500"}>
                    {matchesConfirm ? "✓" : "•"} Konfirmasi kata sandi sama
                  </li>
                </ul>

                <button
                  type="submit"
                  disabled={isSaving}
                  className="w-full min-h-[44px] py-3 bg-[#1d3a28] hover:bg-[#152a1b] text-white rounded-lg font-semibold text-xs sm:text-sm transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? "Menyimpan Kata Sandi..." : "Simpan Kata Sandi & Masuk"}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
