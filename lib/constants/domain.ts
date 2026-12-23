/**
 * GAMTARA DOMAIN SINGLE SOURCE OF TRUTH
 * Standar baku untuk Role, Status Akun, Status Booking, Permintaan Pemandu,
 * Sengketa, Pencairan Dana, Komisi Platform, dan Kategori Alat.
 */

export const PLATFORM_FEE_RATE = 0.1; // Komisi Platform 10%, Mitra menerima bersih 90%

export function splitPlatformRevenue(grossAmount: number) {
  const gross = Math.max(0, Math.round(grossAmount));
  const platformFee = Math.round(gross * PLATFORM_FEE_RATE);
  const netAmount = Math.max(0, gross - platformFee);
  return { gross, platformFee, netAmount };
}

export const USER_ROLE = {
  CUSTOMER: "customer",
  VENDOR: "vendor",
  GUIDE: "guide",
  ADMIN: "admin",
} as const;

export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE];

export const ACCOUNT_STATUS = {
  PENDING_APPROVAL: "PENDING_APPROVAL",
  ACTIVE: "ACTIVE",
  SUSPENDED: "SUSPENDED",
} as const;

export type AccountStatus = (typeof ACCOUNT_STATUS)[keyof typeof ACCOUNT_STATUS];

export const BOOKING_STATUS = {
  PENDING_APPROVAL: "PENDING_APPROVAL",
  APPROVED_UNPAID: "APPROVED_UNPAID",
  CONFLICT_RESCHEDULE: "CONFLICT_RESCHEDULE",
  EXPIRED_FAILED: "EXPIRED_FAILED",
  REJECTED: "REJECTED",
  CANCELLED: "CANCELLED",
  PENDING_PAYMENT: "PENDING_PAYMENT",
  PAID: "PAID",
  IN_USE: "IN_USE",
  COMPLETED: "COMPLETED",
  DISPUTE_UNPAID: "DISPUTE_UNPAID",
  OVERDUE: "OVERDUE",
  CANCELLED_FORCE_MAJEURE: "CANCELLED_FORCE_MAJEURE",
} as const;

export type BookingStatus = (typeof BOOKING_STATUS)[keyof typeof BOOKING_STATUS];

export const LOCKED_BOOKING_STATUSES: readonly string[] = [
  BOOKING_STATUS.COMPLETED,
  BOOKING_STATUS.DISPUTE_UNPAID,
  BOOKING_STATUS.CANCELLED_FORCE_MAJEURE,
  BOOKING_STATUS.EXPIRED_FAILED,
  BOOKING_STATUS.REJECTED,
  BOOKING_STATUS.CANCELLED,
  "SELESAI",
  "SENGKETA",
];

export function isBookingChatLocked(status?: string | null): boolean {
  if (!status) return false;
  return LOCKED_BOOKING_STATUSES.includes(status.toUpperCase());
}

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  PENDING_APPROVAL: "Menunggu Persetujuan Pemilik",
  APPROVED_UNPAID: "Disetujui (Siap Dibayar)",
  CONFLICT_RESCHEDULE: "Bentrok Jadwal (Perlu Respon)",
  EXPIRED_FAILED: "Gagal / Lewat Batas Waktu",
  REJECTED: "Ditolak Pemilik",
  CANCELLED: "Dibatalkan",
  PENDING_PAYMENT: "Menunggu Pembayaran",
  PAID: "Lunas & Siap Diambil/Diantar",
  IN_USE: "Sedang Digunakan",
  COMPLETED: "Selesai",
  DISPUTE_UNPAID: "Sengketa / Menunggu Ganti Rugi",
  OVERDUE: "Lewat Batas Pengembalian",
  CANCELLED_FORCE_MAJEURE: "Dibatalkan (Force Majeure)",
};

export function getBookingStatusLabel(status?: string | null): string {
  if (!status) return "Status Tidak Diketahui";
  const upper = status.toUpperCase() as BookingStatus;
  return BOOKING_STATUS_LABEL[upper] ?? status;
}

export const GUIDE_REQUEST_STATUS = {
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  CONFLICT_RESCHEDULE: "CONFLICT_RESCHEDULE",
  EXPIRED_FAILED: "EXPIRED_FAILED",
  CANCELLED: "CANCELLED",
  REJECTED: "REJECTED",
  PAID: "PAID",
  COMPLETED: "COMPLETED",
} as const;

export type GuideRequestStatus =
  (typeof GUIDE_REQUEST_STATUS)[keyof typeof GUIDE_REQUEST_STATUS];

export function normalizeGuideRequestStatus(status?: string | null): GuideRequestStatus {
  const upper = (status || "").toUpperCase();
  switch (upper) {
    case "MENUNGGU":
    case GUIDE_REQUEST_STATUS.PENDING:
      return GUIDE_REQUEST_STATUS.PENDING;
    case "DISETUJUI":
    case GUIDE_REQUEST_STATUS.APPROVED:
      return GUIDE_REQUEST_STATUS.APPROVED;
    case GUIDE_REQUEST_STATUS.CONFLICT_RESCHEDULE:
      return GUIDE_REQUEST_STATUS.CONFLICT_RESCHEDULE;
    case GUIDE_REQUEST_STATUS.EXPIRED_FAILED:
      return GUIDE_REQUEST_STATUS.EXPIRED_FAILED;
    case GUIDE_REQUEST_STATUS.CANCELLED:
      return GUIDE_REQUEST_STATUS.CANCELLED;
    case "DITOLAK":
    case GUIDE_REQUEST_STATUS.REJECTED:
      return GUIDE_REQUEST_STATUS.REJECTED;
    case "LUNAS":
    case GUIDE_REQUEST_STATUS.PAID:
      return GUIDE_REQUEST_STATUS.PAID;
    case "SELESAI":
    case GUIDE_REQUEST_STATUS.COMPLETED:
      return GUIDE_REQUEST_STATUS.COMPLETED;
    default:
      return GUIDE_REQUEST_STATUS.PENDING;
  }
}

export const GUIDE_REQUEST_STATUS_LABEL: Record<GuideRequestStatus, string> = {
  PENDING: "Menunggu Konfirmasi Pemandu",
  APPROVED: "Disetujui (Siap Dibayar)",
  CONFLICT_RESCHEDULE: "Bentrok Jadwal (Perlu Respon)",
  EXPIRED_FAILED: "Gagal / Lewat Batas Tanggal",
  CANCELLED: "Dibatalkan",
  REJECTED: "Ditolak Pemandu",
  PAID: "Lunas & Terjadwal",
  COMPLETED: "Tur Selesai",
};

export const DISPUTE_STATUS = {
  INVESTIGATING: "INVESTIGATING",
  APPROVED: "APPROVED",
  RESOLVED_PAID: "RESOLVED_PAID",
  REJECTED: "REJECTED",
  DEFAULTED: "DEFAULTED",
} as const;

export type DisputeStatus = (typeof DISPUTE_STATUS)[keyof typeof DISPUTE_STATUS];

export const DISPUTE_STATUS_LABEL: Record<string, string> = {
  INVESTIGATING: "Dalam Investigasi Admin",
  APPROVED: "Klaim Disetujui (Menunggu Bayar Penyewa)",
  RESOLVED_PAID: "Lunas & Selesai",
  REJECTED: "Klaim Ditolak",
  DEFAULTED: "Gagal Bayar (Akun Ditangguhkan)",
  DISETUJUI: "Klaim Disetujui (Menunggu Bayar Penyewa)",
  DITOLAK: "Klaim Ditolak",
};

export const PAYOUT_STATUS = {
  SCHEDULED: "SCHEDULED",
  PAID: "PAID",
  HOLD: "HOLD",
} as const;

export type PayoutStatus = (typeof PAYOUT_STATUS)[keyof typeof PAYOUT_STATUS];

export const TOOL_CATEGORIES = [
  "Semua",
  "Camping",
  "Bahari",
  "Fotografi",
  "Hiking",
] as const;

export type ToolCategory = (typeof TOOL_CATEGORIES)[number];

export const ITEM_REQUEST_STATUS = {
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
} as const;

export type ItemRequestStatus =
  (typeof ITEM_REQUEST_STATUS)[keyof typeof ITEM_REQUEST_STATUS];

export const CHAT_MESSAGE_TYPE = {
  TEXT: "text",
  IMAGE: "image",
  LOCATION: "location",
} as const;

export type ChatMessageType =
  (typeof CHAT_MESSAGE_TYPE)[keyof typeof CHAT_MESSAGE_TYPE];

export const SHARED_MEETING_POINTS = [
  "Pelabuhan Bastiong, Ternate",
  "Taman Nukila, Ternate",
  "Landmark Kota Ternate",
  "Dermaga Pantai Sulamadaha",
  "Terminal Pasar Gamalama",
  "Bandara Sultan Babullah (Area Kedatangan)",
] as const;
