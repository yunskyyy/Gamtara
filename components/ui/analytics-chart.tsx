"use client";

import * as React from "react";
import type { ChartDatum } from "@/lib/utils/analytics-utils";

interface AnalyticsChartProps {
  title: string;
  subtitle?: string;
  data: ChartDatum[];
  variant?: "bar" | "line";
  showToggleVariant?: boolean;
  emptyMessage?: string;
}

export function AnalyticsChart({
  title,
  subtitle,
  data,
  variant = "bar",
  showToggleVariant = true,
  emptyMessage = "Belum ada data transaksi pada periode ini.",
}: AnalyticsChartProps) {
  const [chartType, setChartType] = React.useState<"bar" | "line">(variant);
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);

  const visibleData = data.slice(-10);
  const maxValue = Math.max(
    1,
    ...visibleData.map((d) => Math.max(d.gross, d.net))
  );

  const svgWidth = 640;
  const svgHeight = 220;
  const padLeft = 18;
  const padRight = 18;
  const padTop = 20;
  const padBottom = 34;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const activeDatum = hoveredIdx !== null ? visibleData[hoveredIdx] : null;

  return (
    <div className="bg-white border border-stone-300 p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-200 pb-3">
        <div>
          <h4 className="font-mono text-[clamp(0.7rem,1.2vw,0.8rem)] font-bold uppercase tracking-wider text-[#1d3a28]">
            {title}
          </h4>
          {subtitle && (
            <p className="text-[11px] text-stone-500 mt-0.5">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-3 text-[10px] font-mono mr-2">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 bg-[#c5922e] inline-block" /> Kotor
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 bg-[#1d3a28] inline-block" /> Bersih (90%)
            </span>
          </div>

          {showToggleVariant && visibleData.length > 0 && (
            <div className="flex border border-stone-300">
              <button
                type="button"
                onClick={() => setChartType("bar")}
                className={`px-2.5 min-h-[32px] font-mono text-[10px] font-bold uppercase cursor-pointer ${
                  chartType === "bar"
                    ? "bg-[#1d3a28] text-white"
                    : "bg-[#f4f2eb] text-stone-700"
                }`}
              >
                Bar
              </button>
              <button
                type="button"
                onClick={() => setChartType("line")}
                className={`px-2.5 min-h-[32px] font-mono text-[10px] font-bold uppercase cursor-pointer ${
                  chartType === "line"
                    ? "bg-[#1d3a28] text-white"
                    : "bg-[#f4f2eb] text-stone-700"
                }`}
              >
                Line
              </button>
            </div>
          )}
        </div>
      </div>

      {visibleData.length === 0 ? (
        <div className="py-10 text-center font-mono text-xs text-stone-500 bg-[#f9f8f3] border border-dashed border-stone-300">
          {emptyMessage}
        </div>
      ) : (
        <div className="space-y-3">
          {/* Tooltip Box */}
          <div className="min-h-[40px] px-3 py-2 bg-[#f4f2eb] border border-stone-300 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            {activeDatum ? (
              <>
                <span className="font-bold text-stone-900">
                  {activeDatum.label} ({activeDatum.count} transaksi)
                </span>
                <div className="flex flex-wrap gap-3">
                  <span className="text-stone-700">
                    Kotor: <strong>Rp {activeDatum.gross.toLocaleString("id-ID")}</strong>
                  </span>
                  <span className="text-[#1d3a28]">
                    Bersih: <strong>Rp {activeDatum.net.toLocaleString("id-ID")}</strong>
                  </span>
                </div>
              </>
            ) : (
              <span className="text-stone-500">
                Arahkan kursor / ketuk titik grafik untuk melihat rincian kotor, bersih, & jumlah transaksi.
              </span>
            )}
          </div>

          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="w-full h-48 sm:h-56 select-none"
              role="img"
              aria-label={title}
            >
              {/* Grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = padTop + plotH * (1 - ratio);
                return (
                  <line
                    key={ratio}
                    x1={padLeft}
                    x2={svgWidth - padRight}
                    y1={y}
                    y2={y}
                    stroke="#e7e5e4"
                    strokeDasharray={ratio === 0 ? undefined : "3 3"}
                  />
                );
              })}

              {chartType === "bar" ? (
                visibleData.map((d, i) => {
                  const slotW = plotW / visibleData.length;
                  const barW = Math.min(22, Math.max(8, slotW * 0.28));
                  const cx = padLeft + slotW * i + slotW / 2;
                  const grossH = (d.gross / maxValue) * plotH;
                  const netH = (d.net / maxValue) * plotH;
                  const isHovered = hoveredIdx === i;

                  return (
                    <g
                      key={d.key}
                      onMouseEnter={() => setHoveredIdx(i)}
                      onClick={() => setHoveredIdx(i)}
                      className="cursor-pointer"
                    >
                      {isHovered && (
                        <rect
                          x={padLeft + slotW * i + 2}
                          y={padTop}
                          width={Math.max(4, slotW - 4)}
                          height={plotH}
                          fill="#1d3a28"
                          opacity={0.06}
                        />
                      )}
                      <rect
                        x={cx - barW - 1}
                        y={padTop + plotH - grossH}
                        width={barW}
                        height={Math.max(2, grossH)}
                        fill="#c5922e"
                      />
                      <rect
                        x={cx + 1}
                        y={padTop + plotH - netH}
                        width={barW}
                        height={Math.max(2, netH)}
                        fill="#1d3a28"
                      />
                      <text
                        x={cx}
                        y={svgHeight - 10}
                        textAnchor="middle"
                        fontSize="10"
                        fill={isHovered ? "#1d3a28" : "#57534e"}
                        fontWeight={isHovered ? "700" : "500"}
                      >
                        {d.label.length > 10 ? `${d.label.slice(0, 9)}…` : d.label}
                      </text>
                    </g>
                  );
                })
              ) : (
                <>
                  {/* Gross Line */}
                  <polyline
                    fill="none"
                    stroke="#c5922e"
                    strokeWidth="2.5"
                    points={visibleData
                      .map((d, i) => {
                        const x =
                          visibleData.length === 1
                            ? padLeft + plotW / 2
                            : padLeft + (plotW / (visibleData.length - 1)) * i;
                        const y = padTop + plotH - (d.gross / maxValue) * plotH;
                        return `${x},${y}`;
                      })
                      .join(" ")}
                  />
                  {/* Net Line */}
                  <polyline
                    fill="none"
                    stroke="#1d3a28"
                    strokeWidth="2.5"
                    points={visibleData
                      .map((d, i) => {
                        const x =
                          visibleData.length === 1
                            ? padLeft + plotW / 2
                            : padLeft + (plotW / (visibleData.length - 1)) * i;
                        const y = padTop + plotH - (d.net / maxValue) * plotH;
                        return `${x},${y}`;
                      })
                      .join(" ")}
                  />
                  {visibleData.map((d, i) => {
                    const x =
                      visibleData.length === 1
                        ? padLeft + plotW / 2
                        : padLeft + (plotW / (visibleData.length - 1)) * i;
                    const yGross = padTop + plotH - (d.gross / maxValue) * plotH;
                    const yNet = padTop + plotH - (d.net / maxValue) * plotH;
                    const isHovered = hoveredIdx === i;

                    return (
                      <g
                        key={d.key}
                        onMouseEnter={() => setHoveredIdx(i)}
                        onClick={() => setHoveredIdx(i)}
                        className="cursor-pointer"
                      >
                        <circle
                          cx={x}
                          cy={yGross}
                          r={isHovered ? 5.5 : 4}
                          fill="#c5922e"
                          stroke="#ffffff"
                          strokeWidth="1.5"
                        />
                        <circle
                          cx={x}
                          cy={yNet}
                          r={isHovered ? 5.5 : 4}
                          fill="#1d3a28"
                          stroke="#ffffff"
                          strokeWidth="1.5"
                        />
                        <text
                          x={x}
                          y={svgHeight - 10}
                          textAnchor="middle"
                          fontSize="10"
                          fill={isHovered ? "#1d3a28" : "#57534e"}
                          fontWeight={isHovered ? "700" : "500"}
                        >
                          {d.label.length > 10 ? `${d.label.slice(0, 9)}…` : d.label}
                        </text>
                      </g>
                    );
                  })}
                </>
              )}
            </svg>
          </div>
        </div>
      )}
    </div>
  );
}
