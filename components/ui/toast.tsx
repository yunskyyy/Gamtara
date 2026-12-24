"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, XCircle, Info } from "lucide-react";

export type ToastType = "success" | "error" | "info";

interface ToastProps {
  message: string;
  type: ToastType;
  isVisible: boolean;
  onClose: () => void;
}

export function Toast({ message, type, isVisible, onClose }: ToastProps) {
  React.useEffect(() => {
    if (isVisible) {
      const timer = setTimeout(() => onClose(), 3000);
      return () => clearTimeout(timer);
    }
  }, [isVisible, onClose]);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 0, y: -50, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 0.9 }}
          className="fixed top-6 left-1/2 -translate-x-1/2 z-[120] flex items-center gap-3 px-5 py-3 rounded-lg shadow-2xl border font-sans text-xs sm:text-sm font-semibold tracking-wide max-w-[92vw]"
          style={{
            backgroundColor: type === "error" ? "#fef2f2" : "#f4f2eb",
            borderColor: type === "success" ? "#1d3a28" : type === "error" ? "#f43f5e" : "#c5922e",
            color: type === "success" ? "#1d3a28" : type === "error" ? "#991b1b" : "#292524",
          }}
        >
          {type === "success" && <CheckCircle2 className="w-5 h-5 text-[#1d3a28] shrink-0" />}
          {type === "error" && <XCircle className="w-5 h-5 text-rose-600 shrink-0" />}
          {type === "info" && <Info className="w-5 h-5 text-[#c5922e] shrink-0" />}
          <span>{message}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}