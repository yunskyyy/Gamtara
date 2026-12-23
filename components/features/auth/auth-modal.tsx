"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, ShieldCheck, Compass, Camera, Upload, CheckCircle2, Eye, EyeOff } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { useAuth } from "@/lib/context/auth-context";
import { USER_ROLE, type UserRole } from "@/lib/constants/domain";
import { ImageCropModal } from "@/components/ui/image-crop-modal";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AuthModal({ isOpen, onClose }: AuthModalProps) {
  const { login, register } = useAuth();
  const [isLogin, setIsLogin] = React.useState(true);
  const [isLoading, setIsLoading] = React.useState(false);

  const [name, setName] = React.useState("");
  const [nik, setNik] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [origin, setOrigin] = React.useState("Ternate");
  const [address, setAddress] = React.useState("");
  const [gender, setGender] = React.useState<"Laki-laki" | "Perempuan">("Laki-laki");
  const [role, setRole] = React.useState<UserRole>(USER_ROLE.CUSTOMER);
  const [storeName, setStoreName] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);

  // KYC Uploads for Vendor & Guide
  const [selfieFile, setSelfieFile] = React.useState<File | null>(null);
  const [selfiePreview, setSelfiePreview] = React.useState("");
  const [ktpFile, setKtpFile] = React.useState<File | null>(null);
  const [ktpPreview, setKtpPreview] = React.useState("");

  const [cropTarget, setCropTarget] = React.useState<"selfie" | "ktp" | null>(null);
  const [rawCropFile, setRawCropFile] = React.useState<File | null>(null);

  const [errorMsg, setErrorMsg] = React.useState("");

  if (!isOpen) return null;

  const isPartner = role === USER_ROLE.VENDOR || role === USER_ROLE.GUIDE;

  const handleFileChosen = (target: "selfie" | "ktp", file?: File) => {
    if (!file) return;
    setCropTarget(target);
    setRawCropFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setIsLoading(true);

    if (isLogin) {
      const success = await login(email, password);
      if (!success) {
        setErrorMsg("Gagal masuk. Periksa kembali email dan kata sandi Anda.");
        setIsLoading(false);
        return;
      }
      onClose();
    } else {
      if (password.length < 6) {
        setErrorMsg("Kata sandi minimal 6 karakter!");
        setIsLoading(false);
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg("Konfirmasi kata sandi tidak cocok!");
        setIsLoading(false);
        return;
      }
      if (!/^\d{16}$/.test(nik)) {
        setErrorMsg("NIK harus berupa 16 digit angka!");
        setIsLoading(false);
        return;
      }
      if (isPartner && (!selfieFile || !ktpFile)) {
        setErrorMsg("Mitra wajib mengunggah Foto Diri yang jelas dan Foto KTP!");
        setIsLoading(false);
        return;
      }

      const success = await register(
        {
          name,
          nik,
          email,
          phone,
          origin,
          address,
          gender,
          role,
          storeName,
          selfieFile,
          ktpFile,
        },
        password
      );
      if (!success) {
        setErrorMsg("Gagal mendaftar. Email atau NIK mungkin sudah digunakan.");
        setIsLoading(false);
        return;
      }
      onClose();
    }
    setIsLoading(false);
  };

  return (
    <>
      <AnimatePresence>
        <div
          key="auth-modal-backdrop"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm"
        >
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="relative w-full max-w-lg bg-[#f4f2eb] text-stone-900 border border-stone-300 rounded-sm p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto font-sans"
        >
          <button
            onClick={onClose}
            className="absolute top-6 right-6 p-2 rounded-sm bg-stone-200 text-stone-700 hover:bg-stone-300 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="text-center mb-6">
            <Logo variant="full" height={48} className="mx-auto mb-2" />
            <p className="text-xs text-stone-600 font-medium">
              {isLogin ? "Masuk ke Akun Terdaftar GAMTARA" : "Pendaftaran Akun Baru GAMTARA"}
            </p>
          </div>

          {errorMsg && (
            <div className="p-3 bg-rose-100 border border-rose-300 text-rose-800 text-xs rounded-sm mb-4 font-bold">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            {!isLogin && (
              <>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Peran Akun</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full px-3.5 py-2 rounded-sm bg-white border border-stone-300 font-bold text-stone-800"
                  >
                    <option value={USER_ROLE.CUSTOMER}>Wisatawan (Penyewa)</option>
                    <option value={USER_ROLE.VENDOR}>Penyedia Alat</option>
                    <option value={USER_ROLE.GUIDE}>Pemandu Wisata Lokal</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">Nama Lengkap (Sesuai KTP)</label>
                  <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3.5 py-2 rounded-sm bg-white border border-stone-300" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-stone-700 mb-1">NIK (16 Digit Angka)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{16}"
                      required
                      minLength={16}
                      maxLength={16}
                      value={nik}
                      onChange={(e) => setNik(e.target.value.replace(/\D/g, "").slice(0, 16))}
                      placeholder="16 Digit Angka KTP"
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-none bg-white border border-stone-300 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 mb-1">Nomor HP / WhatsApp</label>
                    <input
                      type="tel"
                      inputMode="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/[^\d+]/g, "").slice(0, 15))}
                      placeholder="08xxxxxxxxxx"
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-none bg-white border border-stone-300 font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-stone-700 mb-1">Asal Kota</label>
                    <input type="text" required value={origin} onChange={(e) => setOrigin(e.target.value)} className="w-full px-3.5 py-2 rounded-sm bg-white border border-stone-300" />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-700 mb-1">Jenis Kelamin</label>
                    <select value={gender} onChange={(e) => setGender(e.target.value as "Laki-laki" | "Perempuan")} className="w-full px-3 py-2 rounded-sm bg-white border border-stone-300">
                      <option value="Laki-laki">Laki-laki</option>
                      <option value="Perempuan">Perempuan</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">Alamat Domisili</label>
                  <input type="text" required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Alamat lengkap" className="w-full px-3.5 py-2 rounded-sm bg-white border border-stone-300" />
                </div>

                {role === USER_ROLE.VENDOR && (
                  <div className="p-3 bg-[#1d3a28]/10 border border-[#1d3a28]/30 rounded-sm space-y-2">
                    <p className="font-bold text-[#1d3a28] flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" /> Identitas Toko Penyedia Alat
                    </p>
                    <input type="text" required value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="Nama Toko / Usaha" className="w-full px-3 py-1.5 rounded-sm bg-white border border-stone-300 text-xs" />
                  </div>
                )}

                {role === USER_ROLE.GUIDE && (
                  <div className="p-3 bg-[#1d3a28]/10 border border-[#1d3a28]/30 rounded-sm space-y-1">
                    <p className="font-bold text-[#1d3a28] flex items-center gap-1">
                      <Compass className="w-3.5 h-3.5" /> Pendaftaran Pemandu Wisata
                    </p>
                    <p className="text-[11px] text-stone-700">
                      Tarif jasa harian, bahasa, dan destinasi spesialisasi akan Anda atur langsung di halaman khusus Pemandu setelah disetujui Admin.
                    </p>
                  </div>
                )}

                {isPartner && (
                  <div className="p-3 bg-white border border-stone-300 rounded-sm space-y-3">
                    <p className="font-bold text-stone-800 uppercase font-mono text-[11px]">
                      Verifikasi Keamanan Mitra (Wajib)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <span className="font-bold block text-stone-700">1. Foto Diri Jelas (Wajah)</span>
                        {selfiePreview && (
                          <img src={selfiePreview} alt="Preview Foto Diri" className="w-full h-28 object-cover border border-stone-300" />
                        )}
                        <div className="flex gap-1.5">
                          <label className="flex-1 py-2 px-2 bg-[#f4f2eb] border border-stone-300 text-center font-mono text-[10px] font-bold cursor-pointer hover:bg-stone-200 flex items-center justify-center gap-1">
                            <Upload className="w-3 h-3" /> File
                            <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFileChosen("selfie", e.target.files?.[0])} />
                          </label>
                          <label className="flex-1 py-2 px-2 bg-[#1d3a28] text-white text-center font-mono text-[10px] font-bold cursor-pointer hover:bg-[#152a1b] flex items-center justify-center gap-1">
                            <Camera className="w-3 h-3" /> Kamera
                            <input type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => handleFileChosen("selfie", e.target.files?.[0])} />
                          </label>
                        </div>
                        {selfieFile && (
                          <span className="text-[10px] text-emerald-700 font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Siap diunggah
                          </span>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <span className="font-bold block text-stone-700">2. Foto KTP Asli</span>
                        {ktpPreview && (
                          <img src={ktpPreview} alt="Preview KTP" className="w-full h-28 object-cover border border-stone-300" />
                        )}
                        <div className="flex gap-1.5">
                          <label className="flex-1 py-2 px-2 bg-[#f4f2eb] border border-stone-300 text-center font-mono text-[10px] font-bold cursor-pointer hover:bg-stone-200 flex items-center justify-center gap-1">
                            <Upload className="w-3 h-3" /> File
                            <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFileChosen("ktp", e.target.files?.[0])} />
                          </label>
                          <label className="flex-1 py-2 px-2 bg-[#1d3a28] text-white text-center font-mono text-[10px] font-bold cursor-pointer hover:bg-[#152a1b] flex items-center justify-center gap-1">
                            <Camera className="w-3 h-3" /> Kamera
                            <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => handleFileChosen("ktp", e.target.files?.[0])} />
                          </label>
                        </div>
                        {ktpFile && (
                          <span className="text-[10px] text-emerald-700 font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Siap diunggah
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            <div><label className="block font-bold text-stone-700 mb-1">Email</label><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3.5 py-2 rounded-sm bg-white border border-stone-300" /></div>
            <div>
              <label className="block font-bold text-stone-700 mb-1">Kata Sandi</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-3.5 pr-10 py-2 rounded-sm bg-white border border-stone-300"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-900 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            {!isLogin && (
              <div>
                <label className="block font-bold text-stone-700 mb-1">Konfirmasi Kata Sandi</label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full pl-3.5 pr-10 py-2 rounded-sm bg-white border border-stone-300"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    aria-label={showConfirmPassword ? "Sembunyikan konfirmasi sandi" : "Lihat konfirmasi sandi"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-900 cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button type="submit" disabled={isLoading} className="w-full min-h-[44px] py-3 rounded-none bg-[#1d3a28] hover:bg-[#152a1b] text-white font-bold uppercase tracking-wider transition-colors cursor-pointer shadow-md mt-2 disabled:opacity-50 text-[clamp(0.75rem,1.2vw,0.85rem)]">
              {isLoading ? "Memproses..." : isLogin ? "Masuk" : "Daftar Akun"}
            </button>
          </form>

          <div className="text-center mt-6 pt-4 border-t border-stone-300 text-xs text-stone-600">
            {isLogin ? "Belum punya akun?" : "Sudah punya akun?"}{" "}
            <button onClick={() => { setIsLogin(!isLogin); setErrorMsg(""); }} className="font-bold text-[#1d3a28] hover:underline cursor-pointer">
              {isLogin ? "Daftar Akun Baru" : "Masuk"}
            </button>
          </div>
        </motion.div>
        </div>
      </AnimatePresence>

      <ImageCropModal
        file={rawCropFile}
        title={cropTarget === "ktp" ? "Sesuaikan Foto KTP" : "Sesuaikan Foto Diri"}
        targetWidth={cropTarget === "ktp" ? 1000 : 800}
        targetHeight={cropTarget === "ktp" ? 630 : 800}
        onCancel={() => {
          setRawCropFile(null);
          setCropTarget(null);
        }}
        onConfirm={(croppedFile, previewUrl) => {
          if (cropTarget === "selfie") {
            setSelfieFile(croppedFile);
            setSelfiePreview(previewUrl);
          } else if (cropTarget === "ktp") {
            setKtpFile(croppedFile);
            setKtpPreview(previewUrl);
          }
          setRawCropFile(null);
          setCropTarget(null);
        }}
      />
    </>
  );
}
