"use client";

import * as React from "react";
import { Toast, ToastType } from "@/components/ui/toast";
import {
  ACCOUNT_STATUS,
  USER_ROLE,
  type AccountStatus,
  type UserRole,
} from "@/lib/constants/domain";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";

export type { AccountStatus, UserRole };

export interface UserProfile {
  id: string;
  nik: string;
  name: string;
  email: string;
  phone: string;
  origin: string;
  address: string;
  gender: "Laki-laki" | "Perempuan";
  role: UserRole;
  status: AccountStatus;
  avatar?: string;
}

interface AuthContextType {
  user: UserProfile | null;
  registeredUsers: UserProfile[];
  isLoaded: boolean;
  login: (email: string, pass: string) => Promise<boolean>;
  register: (profile: any, pass: string) => Promise<boolean>;
  updateAvatar: (avatarUrl: string) => Promise<void>;
  approveMitra: (userId: string) => Promise<void>;
  updateUserStatus: (userId: string, status: AccountStatus) => Promise<void>;
  refreshUsers: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<UserProfile | null>(null);
  const [registeredUsers, setRegisteredUsers] = React.useState<UserProfile[]>([]);
  const [isLoaded, setIsLoaded] = React.useState(() => !isSupabaseConfigured());
  
  const [toastMsg, setToastMsg] = React.useState("");
  const [toastType, setToastType] = React.useState<ToastType>("info");
  const [isToastVisible, setIsToastVisible] = React.useState(false);

  const showToast = (msg: string, type: ToastType) => {
    setToastMsg(msg); setToastType(type); setIsToastVisible(true);
  };

  const supabase = React.useMemo(() => getSupabaseBrowserClient(), []);

  const fetchProfile = async (userId: string, email: string): Promise<UserProfile | null> => {
    if (!supabase) return null;
    const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).single();
    
    if (error) {
      console.error("Gagal menarik profil:", error);
      return null;
    }

    if (data) {
      const mappedProfile: UserProfile = {
        id: data.id, 
        nik: data.nik || "",
        name: data.full_name, 
        email: email, 
        phone: data.phone || "",
        origin: data.origin || "",
        address: data.address || "",
        gender: data.gender || "Laki-laki",
        role: data.role as UserRole, 
        status: data.status as AccountStatus,
        avatar: data.avatar_url || "",
      };
      setUser(mappedProfile);
      return mappedProfile;
    }
    return null;
  };

  const fetchAllUsers = React.useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.from("profiles").select("*").order("created_at", { ascending: false });
    if (data) {
      setRegisteredUsers(data.map((d: any) => ({
        id: d.id, nik: d.nik || "", name: d.full_name, email: d.email || "", phone: d.phone || "",
        origin: d.origin || "", address: d.address || "", gender: d.gender || "Laki-laki",
        role: d.role as UserRole, status: d.status as AccountStatus, avatar: d.avatar_url || ""
      })));
    }
  }, [supabase]);

  React.useEffect(() => {
    if (!supabase || !isSupabaseConfigured()) return;
    const checkSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        const profile = await fetchProfile(session.user.id, session.user.email || "");
        if (profile?.role === USER_ROLE.ADMIN) await fetchAllUsers();
      }
      setIsLoaded(true);
    };
    checkSession();
  }, [supabase]);

  const login = async (email: string, pass: string) => {
    if (!supabase) { showToast("Koneksi Database Belum Diatur", "error"); return false; }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: pass });
    if (error) { showToast(error.message, "error"); return false; }
    if (data.user) {
      const profile = await fetchProfile(data.user.id, data.user.email || email);
      if (profile?.role === USER_ROLE.ADMIN) await fetchAllUsers();
      showToast("Berhasil Masuk!", "success");
      return true;
    }
    return false;
  };

  const register = async (profileData: any, pass: string) => {
    if (!supabase) { showToast("Koneksi Database Belum Diatur", "error"); return false; }
    
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email: profileData.email,
      password: pass,
      options: {
        data: {
          full_name: profileData.name,
          nik: profileData.nik,
          phone: profileData.phone,
          origin: profileData.origin || "",
          address: profileData.address || "",
          gender: profileData.gender || "Laki-laki",
          role: profileData.role,
          store_name: profileData.storeName || "",
        },
      },
    });
    if (authError) { showToast(authError.message, "error"); return false; }

    if (authData.user) {
      if (!authData.session) {
        showToast("Akun dibuat! Silakan cek email untuk verifikasi lalu masuk.", "info");
        return true;
      }

      const initialStatus =
        profileData.role === USER_ROLE.CUSTOMER
          ? ACCOUNT_STATUS.ACTIVE
          : ACCOUNT_STATUS.PENDING_APPROVAL;
      
      const { error: profileError } = await supabase.from("profiles").upsert([{
        id: authData.user.id,
        nik: profileData.nik,
        email: profileData.email,
        full_name: profileData.name,
        phone: profileData.phone,
        origin: profileData.origin || "",
        address: profileData.address || "",
        gender: profileData.gender || "Laki-laki",
        role: profileData.role,
        status: initialStatus,
      }], { onConflict: "id" });

      if (profileError) { showToast("Gagal menyimpan profil: " + profileError.message, "error"); return false; }

      if (profileData.role === USER_ROLE.VENDOR) {
        const { error: storeError } = await supabase.from("stores").insert([{
          owner_id: authData.user.id,
          store_name: profileData.storeName,
          location: profileData.origin || "Ternate",
          lat: 0.7893,
          lng: 127.3871,
        }]);
        if (storeError) {
          showToast("Profil tersimpan, namun gagal membuat toko: " + storeError.message, "error");
          return false;
        }
      }

      if (profileData.role === USER_ROLE.GUIDE) {
        const { error: guideError } = await supabase.from("guide_profiles").insert([{
          profile_id: authData.user.id,
          languages: profileData.guideLanguages || "Bahasa Indonesia",
          specialty_spots: [profileData.guideSpot || "Pantai Sulamadaha"],
          rate_per_day: Number(profileData.guideRate) || 150000,
          availability_status: "available",
        }]);
        if (guideError) {
          showToast("Profil tersimpan, namun gagal membuat profil pemandu: " + guideError.message, "error");
          return false;
        }
      }

      await fetchProfile(authData.user.id, profileData.email);
      showToast(initialStatus === ACCOUNT_STATUS.PENDING_APPROVAL ? "Pendaftaran Mitra Berhasil! Tunggu verifikasi Admin." : "Pendaftaran Berhasil!", "success");
      return true;
    }
    return false;
  };

  const updateAvatar = async (avatarUrl: string) => {
    if (!user || !supabase) return;
    await supabase.from("profiles").update({ avatar_url: avatarUrl }).eq("id", user.id);
    setUser((prev) => prev ? { ...prev, avatar: avatarUrl } : null);
    showToast("Foto profil diperbarui!", "success");
  };

  const approveMitra = async (userId: string) => {
    if (!supabase) return;
    await supabase.from("profiles").update({ status: ACCOUNT_STATUS.ACTIVE }).eq("id", userId);
    await fetchAllUsers();
    showToast("Mitra berhasil disetujui!", "success");
  };

  const updateUserStatus = async (userId: string, status: AccountStatus) => {
    if (!supabase) return;
    await supabase.from("profiles").update({ status }).eq("id", userId);
    await fetchAllUsers();
    showToast(`Status akun diperbarui menjadi ${status}`, "info");
  };

  const logout = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
    showToast("Berhasil Keluar", "info");
  };

  return (
    <AuthContext.Provider value={{ user, registeredUsers, isLoaded, login, register, updateAvatar, approveMitra, updateUserStatus, refreshUsers: fetchAllUsers, logout }}>
      {children}
      <Toast message={toastMsg} type={toastType} isVisible={isToastVisible} onClose={() => setIsToastVisible(false)} />
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = React.useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}