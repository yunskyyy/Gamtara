"use client";

import * as React from "react";
import { Check, RotateCw, ZoomIn, ZoomOut, X, Crop } from "lucide-react";

interface ImageCropModalProps {
  file: File | null;
  title?: string;
  targetWidth?: number;
  targetHeight?: number;
  onCancel: () => void;
  onConfirm: (croppedFile: File, previewUrl: string) => void;
}

export function ImageCropModal({
  file,
  title = "Sesuaikan Ukuran Standar Gambar",
  targetWidth = 800,
  targetHeight = 800,
  onCancel,
  onConfirm,
}: ImageCropModalProps) {
  const [imageEl, setImageEl] = React.useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = React.useState(1);
  const [rotation, setRotation] = React.useState(0);
  const [offset, setOffset] = React.useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = React.useState(false);
  const dragStartRef = React.useRef({ x: 0, y: 0 });
  const previewCanvasRef = React.useRef<HTMLCanvasElement | null>(null);

  const aspect = targetWidth / targetHeight;
  const previewW = aspect >= 1.3 ? 380 : 300;
  const previewH = Math.round(previewW / aspect);

  React.useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setImageEl(img);
      setZoom(1);
      setRotation(0);
      setOffset({ x: 0, y: 0 });
    };
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const drawToCanvas = React.useCallback(
    (canvas: HTMLCanvasElement, outW: number, outH: number) => {
      const ctx = canvas.getContext("2d");
      if (!ctx || !imageEl) return;
      canvas.width = outW;
      canvas.height = outH;

      ctx.fillStyle = "#f4f2eb";
      ctx.fillRect(0, 0, outW, outH);

      const scaleFactor = outW / previewW;
      const rad = (rotation * Math.PI) / 180;
      const rotated = rotation % 180 !== 0;
      const srcW = rotated ? imageEl.height : imageEl.width;
      const srcH = rotated ? imageEl.width : imageEl.height;

      const baseScale = Math.max(outW / srcW, outH / srcH);
      const drawScale = baseScale * zoom;

      ctx.save();
      ctx.translate(
        outW / 2 + offset.x * scaleFactor,
        outH / 2 + offset.y * scaleFactor
      );
      ctx.rotate(rad);
      ctx.scale(drawScale, drawScale);
      ctx.drawImage(imageEl, -imageEl.width / 2, -imageEl.height / 2);
      ctx.restore();
    },
    [imageEl, zoom, rotation, offset, previewW]
  );

  React.useEffect(() => {
    if (previewCanvasRef.current && imageEl) {
      drawToCanvas(previewCanvasRef.current, previewW, previewH);
    }
  }, [drawToCanvas, imageEl, previewW, previewH]);

  if (!file) return null;

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    setOffset({
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y,
    });
  };

  const handlePointerUp = () => setIsDragging(false);

  const handleSave = () => {
    if (!imageEl) return;
    const exportCanvas = document.createElement("canvas");
    drawToCanvas(exportCanvas, targetWidth, targetHeight);
    exportCanvas.toBlob(
      (blob) => {
        if (!blob) return;
        const baseName = file.name.replace(/\.[^/.]+$/, "");
        const standardizedFile = new File([blob], `${baseName}-std.jpg`, {
          type: "image/jpeg",
        });
        const previewUrl = URL.createObjectURL(standardizedFile);
        onConfirm(standardizedFile, previewUrl);
      },
      "image/jpeg",
      0.9
    );
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-stone-950/85 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-[#f4f2eb] border border-stone-800 shadow-2xl p-6 space-y-5 text-stone-900">
        <div className="flex items-center justify-between border-b border-stone-300 pb-3">
          <div className="flex items-center gap-2">
            <Crop className="w-4 h-4 text-[#1d3a28]" />
            <h3 className="font-mono text-xs font-extrabold uppercase tracking-wider">
              {title} ({targetWidth} × {targetHeight}px)
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 text-stone-500 hover:text-stone-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-stone-600">
          Geser dan perbesar/perkecil gambar agar pas di bingkai standar sebelum diunggah.
        </p>

        <div className="flex justify-center bg-stone-900/90 p-4 border border-stone-700 select-none">
          <canvas
            ref={previewCanvasRef}
            width={previewW}
            height={previewH}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            className="border-2 border-[#c5922e] cursor-grab active:cursor-grabbing touch-none"
            style={{ width: previewW, height: previewH }}
          />
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.1).toFixed(2))))}
            className="p-2 bg-white border border-stone-300 hover:bg-stone-100 cursor-pointer"
            title="Perkecil"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <input
            type="range"
            min="0.6"
            max="3"
            step="0.05"
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="flex-1 accent-[#1d3a28]"
          />
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.1).toFixed(2))))}
            className="p-2 bg-white border border-stone-300 hover:bg-stone-100 cursor-pointer"
            title="Perbesar"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className="px-3 py-2 bg-white border border-stone-300 hover:bg-stone-100 text-xs font-mono font-bold flex items-center gap-1 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" /> Putar
          </button>
        </div>

        <div className="flex gap-3 pt-2 border-t border-stone-300">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-2.5 bg-white border border-stone-400 text-stone-800 font-mono text-xs font-bold uppercase cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="flex-1 py-2.5 bg-[#1d3a28] hover:bg-[#152a1b] text-white font-mono text-xs font-bold uppercase flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Check className="w-4 h-4" /> Gunakan Ukuran Standar
          </button>
        </div>
      </div>
    </div>
  );
}
