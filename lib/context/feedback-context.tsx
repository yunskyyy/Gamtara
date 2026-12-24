"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, XCircle, Info, AlertTriangle, X } from "lucide-react";

export type FeedbackToastType = "success" | "error" | "info";

interface ToastEntry {
  id: number;
  message: string;
  type: FeedbackToastType;
}

export interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

interface ConfirmDialogState extends ConfirmDialogOptions {
  resolve: (confirmed: boolean) => void;
}

interface FeedbackContextValue {
  notify: (message: string, type?: FeedbackToastType) => void;
  confirmDialog: (options: ConfirmDialogOptions) => Promise<boolean>;
}

const FeedbackContext = React.createContext<FeedbackContextValue | undefined>(
  undefined
);

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastEntry[]>([]);
  const [confirmState, setConfirmState] =
    React.useState<ConfirmDialogState | null>(null);
  const nextIdRef = React.useRef(1);

  const dismissToast = React.useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = React.useCallback(
    (message: string, type: FeedbackToastType = "info") => {
      if (!message) return;
      const id = nextIdRef.current++;
      setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
      setTimeout(() => {
        dismissToast(id);
      }, 4200);
    },
    [dismissToast]
  );

  const confirmDialog = React.useCallback((options: ConfirmDialogOptions) => {
    return new Promise<boolean>((resolve) => {
      setConfirmState({ ...options, resolve });
    });
  }, []);

  const handleConfirmClose = React.useCallback(
    (accepted: boolean) => {
      if (!confirmState) return;
      const resolver = confirmState.resolve;
      setConfirmState(null);
      resolver(accepted);
    },
    [confirmState]
  );

  React.useEffect(() => {
    if (!confirmState) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleConfirmClose(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmState, handleConfirmClose]);

  const contextValue = React.useMemo(
    () => ({ notify, confirmDialog }),
    [notify, confirmDialog]
  );

  return (
    <FeedbackContext.Provider value={contextValue}>
      {children}

      {/* GAMTARA Custom Toast Stack */}
      <div
        aria-live="polite"
        className="fixed top-4 right-4 left-4 sm:left-auto sm:w-full sm:max-w-md z-[130] flex flex-col gap-2 pointer-events-none"
      >
        <AnimatePresence>
          {toasts.map((toast) => {
            const isSuccess = toast.type === "success";
            const isError = toast.type === "error";
            return (
              <motion.div
                key={toast.id}
                initial={{ opacity: 0, y: -14, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.97 }}
                transition={{ duration: 0.18 }}
                className={`pointer-events-auto flex items-start gap-3 px-4 py-3.5 rounded-lg border shadow-xl text-xs sm:text-sm font-medium ${
                  isSuccess
                    ? "bg-[#f4f2eb] border-[#1d3a28] text-[#1d3a28]"
                    : isError
                    ? "bg-[#fef2f2] border-rose-500 text-rose-900"
                    : "bg-[#f4f2eb] border-[#c5922e] text-stone-900"
                }`}
              >
                {isSuccess && (
                  <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-[#1d3a28] shrink-0 mt-0.5" />
                )}
                {isError && (
                  <XCircle className="w-4 h-4 sm:w-5 sm:h-5 text-rose-600 shrink-0 mt-0.5" />
                )}
                {!isSuccess && !isError && (
                  <Info className="w-4 h-4 sm:w-5 sm:h-5 text-[#c5922e] shrink-0 mt-0.5" />
                )}
                <p className="flex-1 leading-relaxed break-words">{toast.message}</p>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Tutup notifikasi"
                  className="p-1 rounded-md text-stone-500 hover:text-stone-900 hover:bg-black/5 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* GAMTARA Custom Confirmation Modal */}
      {confirmState && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gamtara-confirm-title"
          className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-stone-950/75 backdrop-blur-sm"
          onClick={() => handleConfirmClose(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#f4f2eb] border border-stone-300 rounded-lg shadow-2xl overflow-hidden text-stone-900"
          >
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex items-start gap-3.5">
                <div
                  className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border ${
                    confirmState.destructive
                      ? "bg-rose-50 border-rose-200 text-rose-600"
                      : "bg-[#1d3a28]/10 border-[#1d3a28]/20 text-[#1d3a28]"
                  }`}
                >
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <h3
                    id="gamtara-confirm-title"
                    className="text-base font-bold text-stone-900"
                  >
                    {confirmState.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                    {confirmState.message}
                  </p>
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-2 border-t border-stone-300/80">
                <button
                  type="button"
                  onClick={() => handleConfirmClose(false)}
                  className="min-h-[42px] px-4 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
                >
                  {confirmState.cancelLabel || "Batal"}
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmClose(true)}
                  className={`min-h-[42px] px-4 py-2 rounded-lg text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    confirmState.destructive
                      ? "bg-rose-600 hover:bg-rose-700"
                      : "bg-[#1d3a28] hover:bg-[#152a1b]"
                  }`}
                >
                  {confirmState.confirmLabel || "Ya, Lanjutkan"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </FeedbackContext.Provider>
  );
}

export function useFeedback() {
  const ctx = React.useContext(FeedbackContext);
  if (!ctx) {
    throw new Error("useFeedback harus digunakan di dalam FeedbackProvider.");
  }
  return ctx;
}
