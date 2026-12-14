"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, ShieldCheck, Compass } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { useAuth } from "@/lib/context/auth-context";
import { USER_ROLE, type UserRole } from "@/lib/constants/domain";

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
  const [guideLanguages, setGuideLanguages] = React.useState("Bahasa Indonesia");
  const [guideRate, setGuideRate] = React.useState("150000");
  const [guideSpot, setGuideSpot] = React.useState("Pantai Sulamadaha");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  
  const [errorMsg, setErrorMsg] = React.useState("");

  if (!isOpen) return null;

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
      if (password.length < 6) { setErrorMsg("Kata sandi minimal 6 karakter!"); setIsLoading(false); return; }
      if (password !== confirmPassword) { setErrorMsg("Konfirmasi kata sandi tidak cocok!"); setIsLoading(false); return; }
      if (nik.length < 16) { setErrorMsg("NIK harus 16 digit!"); setIsLoading(false); return; }
      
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
          guideLanguages,
          guideRate: Number(guideRate) || 150000,
          guideSpot,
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
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm">
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="relative w-full max-w-md bg-[#f4f2eb] text-stone-900 border border-stone-300 rounded-sm p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto font-sans">
          <button onClick={onClose} className="absolute top-6 right-6 p-2 rounded-sm bg-stone-200 text-stone-700 hover:bg-stone-300 transition-colors cursor-pointer">
            <X className="w-4 h-4" />
          </button>

          <div className="text-center mb-6">
            <Logo variant="full" height={48} className="mx-auto mb-2" />
            <p className="text-xs text-stone-600 font-medium">{isLogin ? "Masuk ke Akun Terdaftar GAMTARA" : "Pendaftaran Akun Baru GAMTARA"}</p>
          </div>

          {errorMsg && <div className="p-3 bg-rose-100 border border-rose-300 text-rose-800 text-xs rounded-sm mb-4 font-bold">{errorMsg}</div>}

          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            {!isLogin && (
              <>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Peran Akun</label>
                  <select value={role} onChange={(e) => setRole(e.target.value as UserRole)} className="w-full px-3.5 py-2 rounded-sm bg-white border border-stone-300 font-bold text-stone-800">
                    <option value={USER_ROLE.CUSTOMER}>Wisatawan (Penyewa)</option>
                    <option value={USER_ROLE.VENDOR}>Penyedia Alat</option>
                    <option value={USER_ROLE.GUIDE}>Pemandu Wisata Lokal</option>
                  </select>
                </div>
                <div><label className="block font-bold text-stone-700 mb-1">Nama Lengkap</label><input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3.5 py-2 rounded-sm bg-white border border-stone-300" /></div>
                <div><label className="block font-bold text-stone-700 mb-1">NIK (Nomor Induk Kependudukan)</label><input type="text" required minLength={16} maxLength={16} value={nik} onChange={(e) => setNik(e.target.value)} placeholder="16 Digit NIK KTP" className="w-full px-3.5 py-2 rounded-sm bg-white border border-stone-300" /></div>
                <div><label className="block font-bold text-stone-700 mb-1">Nomor HP / WhatsApp</label><input type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3.5 py-2 rounded-sm bg-white border border-stone-300" /></div>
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
                <div><label className="block font-bold text-stone-700 mb-1">Alamat Domisili</label><input type="text" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Alamat lengkap" className="w-full px-3.5 py-2 rounded-sm bg-white border border-stone-300" /></div>

                {role === USER_ROLE.VENDOR && (
                  <div className="p-3 bg-[#1d3a28]/10 border border-[#1d3a28]/30 rounded-sm space-y-2">
                    <p className="font-bold text-[#1d3a28] flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5" /> Syarat Penyedia Alat</p>
                    <input type="text" required value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="Nama Toko / Usaha" className="w-full px-3 py-1.5 rounded-sm bg-white border border-stone-300 text-xs" />
                  </div>
                )}

                {role === USER_ROLE.GUIDE && (
                  <div className="p-3 bg-[#1d3a28]/10 border border-[#1d3a28]/30 rounded-sm space-y-2">
                    <p className="font-bold text-[#1d3a28] flex items-center gap-1"><Compass className="w-3.5 h-3.5" /> Profil Pemandu Wisata</p>
                    <input type="text" required value={guideLanguages} onChange={(e) => setGuideLanguages(e.target.value)} placeholder="Bahasa (cth: Bahasa Indonesia, English)" className="w-full px-3 py-1.5 rounded-sm bg-white border border-stone-300 text-xs" />
                    <div className="grid grid-cols-2 gap-2">
                      <input type="number" required min={50000} value={guideRate} onChange={(e) => setGuideRate(e.target.value)} placeholder="Tarif / hari (Rp)" className="w-full px-3 py-1.5 rounded-sm bg-white border border-stone-300 text-xs" />
                      <select value={guideSpot} onChange={(e) => setGuideSpot(e.target.value)} className="w-full px-2 py-1.5 rounded-sm bg-white border border-stone-300 text-xs">
                        <option value="Pantai Sulamadaha">Pantai Sulamadaha</option>
                        <option value="Gunung Gamalama">Gunung Gamalama</option>
                        <option value="Pulau Maitara">Pulau Maitara</option>
                        <option value="Danau Tolire Unik">Danau Tolire Unik</option>
                        <option value="Benteng Tolukko">Benteng Tolukko</option>
                      </select>
                    </div>
                  </div>
                )}
              </>
            )}

            <div><label className="block font-bold text-stone-700 mb-1">Email</label><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3.5 py-2 rounded-sm bg-white border border-stone-300" /></div>
            <div><label className="block font-bold text-stone-700 mb-1">Kata Sandi</label><input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3.5 py-2 rounded-sm bg-white border border-stone-300" /></div>
            {!isLogin && <div><label className="block font-bold text-stone-700 mb-1">Konfirmasi Kata Sandi</label><input type="password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="w-full px-3.5 py-2 rounded-sm bg-white border border-stone-300" /></div>}

            <button type="submit" disabled={isLoading} className="w-full py-3 rounded-sm bg-[#1d3a28] hover:bg-[#152a1b] text-white font-bold uppercase tracking-wider transition-colors cursor-pointer shadow-md mt-2 disabled:opacity-50">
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
  );
}
