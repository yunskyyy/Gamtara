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
  selfieUrl?: string;
  ktpUrl?: string;
  createdAt?: string;
}

export interface RegisterPayload {
  name: string;
  nik: string;
  email: string;
  phone: string;
  origin: string;
  address: string;
  gender: "Laki-laki" | "Perempuan";
  role: UserRole;
  storeName?: string;
  selfieFile?: File | null;
  ktpFile?: File | null;
}

interface AuthContextType {
  user: UserProfile | null;
  registeredUsers: UserProfile[];
  isLoaded: boolean;
  login: (email: string, pass: string) => Promise<boolean>;
  register: (profile: RegisterPayload, pass: string) => Promise<boolean>;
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
    setToastMsg(msg);
    setToastType(type);
    setIsToastVisible(true);
  };

  const supabase = React.useMemo(() => getSupabaseBrowserClient(), []);

  const fetchProfile = React.useCallback(
    async (userId: string, email: string): Promise<UserProfile | null> => {
      if (!supabase) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .single();

      if (error || !data) {
        return null;
      }

      const mappedProfile: UserProfile = {
        id: data.id,
        nik: data.nik || "",
        name: data.full_name,
        email: data.email || email,
        phone: data.phone || "",
        origin: data.origin || "",
        address: data.address || "",
        gender: data.gender || "Laki-laki",
        role: data.role as UserRole,
        status: data.status as AccountStatus,
        avatar: data.avatar_url || data.selfie_url || "",
        selfieUrl: data.selfie_url || "",
        ktpUrl: data.ktp_url || "",
        createdAt: data.created_at || "",
      };
      setUser(mappedProfile);
      return mappedProfile;
    },
    [supabase]
  );

  const fetchAllUsers = React.useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false });

    if (data) {
      setRegisteredUsers(
        data.map((d) => ({
          id: d.id,
          nik: d.nik || "",
          name: d.full_name,
          email: d.email || "",
          phone: d.phone || "",
          origin: d.origin || "",
          address: d.address || "",
          gender: (d.gender === "Perempuan" ? "Perempuan" : "Laki-laki") as
            | "Laki-laki"
            | "Perempuan",
          role: d.role as UserRole,
          status: d.status as AccountStatus,
          avatar: d.avatar_url || d.selfie_url || "",
          selfieUrl: d.selfie_url || "",
          ktpUrl: d.ktp_url || "",
          createdAt: d.created_at || "",
        }))
      );
    }
  }, [supabase]);

  React.useEffect(() => {
    if (!supabase || !isSupabaseConfigured()) return;
    const checkSession = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.user) {
        const profile = await fetchProfile(session.user.id, session.user.email || "");
        if (profile?.role === USER_ROLE.ADMIN) await fetchAllUsers();
      }
      setIsLoaded(true);
    };
    checkSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === "SIGNED_OUT") {
        setUser(null);
        return;
      }
      if (
        (event === "SIGNED_IN" || event === "USER_UPDATED") &&
        session?.user
      ) {
        const profile = await fetchProfile(
          session.user.id,
          session.user.email || ""
        );
        if (profile?.role === USER_ROLE.ADMIN) await fetchAllUsers();
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [supabase, fetchProfile, fetchAllUsers]);

  const login = async (email: string, pass: string) => {
    if (!supabase) {
      showToast("Koneksi Database Belum Diatur", "error");
      return false;
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: pass,
    });
    if (error) {
      showToast(error.message, "error");
      return false;
    }
    if (data.user) {
      const profile = await fetchProfile(data.user.id, data.user.email || email);
      if (profile?.role === USER_ROLE.ADMIN) await fetchAllUsers();
      showToast("Berhasil Masuk!", "success");
      return true;
    }
    return false;
  };

  const register = async (profileData: RegisterPayload, pass: string) => {
    if (!supabase) {
      showToast("Koneksi Database Belum Diatur", "error");
      return false;
    }

    const isPartner =
      profileData.role === USER_ROLE.VENDOR || profileData.role === USER_ROLE.GUIDE;

    if (isPartner && (!profileData.selfieFile || !profileData.ktpFile)) {
      showToast("Penyedia & Pemandu wajib mengunggah Foto Diri dan Foto KTP!", "error");
      return false;
    }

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
    if (authError) {
      showToast(authError.message, "error");
      return false;
    }

    if (authData.user) {
      if (!authData.session) {
        showToast("Akun dibuat! Silakan cek email untuk verifikasi lalu masuk.", "info");
        return true;
      }

      const userId = authData.user.id;
      let selfieUrl = "";
      let ktpUrl = "";

      if (profileData.selfieFile) {
        const path = `kyc/${userId}-selfie-${Date.now()}.jpg`;
        const { error: upErr } = await supabase.storage
          .from("gamtara-storage")
          .upload(path, profileData.selfieFile);
        if (!upErr) {
          selfieUrl = supabase.storage.from("gamtara-storage").getPublicUrl(path).data.publicUrl;
        }
      }

      if (profileData.ktpFile) {
        const path = `kyc/${userId}-ktp-${Date.now()}.jpg`;
        const { error: upErr } = await supabase.storage
          .from("gamtara-storage")
          .upload(path, profileData.ktpFile);
        if (!upErr) {
          ktpUrl = supabase.storage.from("gamtara-storage").getPublicUrl(path).data.publicUrl;
        }
      }

      if (isPartner && (!selfieUrl || !ktpUrl)) {
        showToast("Gagal mengunggah foto KYC ke Storage. Coba lagi.", "error");
        return false;
      }

      const initialStatus =
        profileData.role === USER_ROLE.CUSTOMER
          ? ACCOUNT_STATUS.ACTIVE
          : ACCOUNT_STATUS.PENDING_APPROVAL;

      const { error: profileError } = await supabase.from("profiles").upsert(
        [
          {
            id: userId,
            nik: profileData.nik,
            email: profileData.email,
            full_name: profileData.name,
            phone: profileData.phone,
            origin: profileData.origin || "",
            address: profileData.address || "",
            gender: profileData.gender || "Laki-laki",
            role: profileData.role,
            status: initialStatus,
            avatar_url: selfieUrl || null,
            selfie_url: selfieUrl,
            ktp_url: ktpUrl,
          },
        ],
        { onConflict: "id" }
      );

      if (profileError) {
        showToast("Gagal menyimpan profil: " + profileError.message, "error");
        return false;
      }

      if (profileData.role === USER_ROLE.VENDOR) {
        const { error: storeError } = await supabase.from("stores").insert([
          {
            owner_id: userId,
            store_name: profileData.storeName || `${profileData.name} Store`,
            location: profileData.origin || "Ternate",
            lat: 0.7893,
            lng: 127.3871,
          },
        ]);
        if (storeError) {
          showToast("Profil tersimpan, namun gagal membuat toko: " + storeError.message, "error");
          return false;
        }
      }

      if (profileData.role === USER_ROLE.GUIDE) {
        const { error: guideError } = await supabase.from("guide_profiles").upsert(
          [
            {
              profile_id: userId,
              languages: "Bahasa Indonesia",
              specialty_spots: ["Pantai Sulamadaha"],
              rate_per_day: 0,
              availability_status: "available",
            },
          ],
          { onConflict: "profile_id" }
        );
        if (guideError) {
          showToast(
            "Profil tersimpan, namun gagal membuat profil pemandu: " + guideError.message,
            "error"
          );
          return false;
        }
      }

      await fetchProfile(userId, profileData.email);
      showToast(
        initialStatus === ACCOUNT_STATUS.PENDING_APPROVAL
          ? "Pendaftaran Mitra Berhasil! Tunggu verifikasi SuperAdmin."
          : "Pendaftaran Berhasil!",
        "success"
      );
      return true;
    }
    return false;
  };

  const updateAvatar = async (avatarUrl: string) => {
    if (!user || !supabase) return;
    await supabase.from("profiles").update({ avatar_url: avatarUrl }).eq("id", user.id);
    setUser((prev) => (prev ? { ...prev, avatar: avatarUrl } : null));
    showToast("Foto profil diperbarui!", "success");
  };

  const approveMitra = async (userId: string) => {
    if (!supabase) return;
    await supabase
      .from("profiles")
      .update({ status: ACCOUNT_STATUS.ACTIVE })
      .eq("id", userId);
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
    <AuthContext.Provider
      value={{
        user,
        registeredUsers,
        isLoaded,
        login,
        register,
        updateAvatar,
        approveMitra,
        updateUserStatus,
        refreshUsers: fetchAllUsers,
        logout,
      }}
    >
      {children}
      <Toast
        message={toastMsg}
        type={toastType}
        isVisible={isToastVisible}
        onClose={() => setIsToastVisible(false)}
      />
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = React.useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
