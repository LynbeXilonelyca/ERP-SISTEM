"use client";

import { useMemo } from "react";

// Barcode sederhana berbasis SVG untuk ditampilkan di popup invoice.
// Nilainya deterministik dari nomor invoice sehingga bisa dipakai
// sebagai simulasi scan (input harus sama dengan nomor invoice).
export function Barcode({ value, className }: { value: string; className?: string }) {
  const bars = useMemo(() => {
    const chars = value.split("");
    const result: { width: number; gap: number }[] = [];
    chars.forEach((ch, i) => {
      const code = ch.charCodeAt(0) + i * 7;
      result.push({ width: (code % 3) + 1, gap: (code % 2) + 1 });
      result.push({ width: ((code >> 2) % 3) + 1, gap: 1 });
    });
    // Penutup supaya barcode terlihat penuh.
    result.push({ width: 2, gap: 1 }, { width: 1, gap: 1 });
    return result;
  }, [value]);

  return (
    <div className={className}>
      <div className="flex items-end gap-[2px] h-16 bg-white px-2 py-1 rounded-lg border border-brand-gray-border overflow-hidden">
        {bars.map((b, i) => (
          <span
            key={i}
            className="bg-brand-black inline-block h-full"
            style={{ width: `${b.width}px`, marginRight: `${b.gap}px` }}
          />
        ))}
      </div>
      <p className="text-[10px] tracking-[0.25em] font-mono text-brand-gray-mid text-center mt-1">
        {value}
      </p>
    </div>
  );
}
