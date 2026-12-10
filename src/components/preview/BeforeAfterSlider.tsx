import React, { useRef } from 'react';
import { MoveHorizontal } from 'lucide-react';

interface BeforeAfterSliderProps {
  beforeSrc: string;
  afterSrc: string;
  beforeAlt?: string;
  afterAlt?: string;
  value: number;
  onChange: (value: number) => void;
  aspectClass?: string;
}

export function BeforeAfterSlider({
  beforeSrc,
  afterSrc,
  beforeAlt = 'Original image with background',
  afterAlt = 'Background removed transparent image',
  value,
  onChange,
  aspectClass = 'aspect-[4/3]',
}: BeforeAfterSliderProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const updateFromPointer = (clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    onChange(Math.max(0, Math.min(100, Math.round(pct))));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromPointer(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    updateFromPointer(e.clientX);
  };

  return (
    <div className="space-y-3">
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        className={`relative w-full overflow-hidden rounded-2xl border border-[#263449] bg-checkerboard select-none touch-none cursor-ew-resize ${aspectClass}`}
      >
        {/* Background-removed transparent PNG layer (Right side / full base over checkerboard) */}
        <img
          src={afterSrc}
          alt={afterAlt}
          referrerPolicy="no-referrer"
          className="pointer-events-none h-full w-full object-contain"
        />

        {/* Original image layer clipped to slider percentage */}
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden bg-[#101725]"
          style={{ clipPath: `inset(0 ${100 - value}% 0 0)` }}
        >
          <img
            src={beforeSrc}
            alt={beforeAlt}
            referrerPolicy="no-referrer"
            className="h-full w-full object-contain"
          />
        </div>

        {/* Labels */}
        <span className="pointer-events-none absolute left-3 top-3 rounded-md border border-[#263449] bg-[#0B0F18]/85 px-2.5 py-1 text-xs font-medium text-[#F8FAFC]">
          Original
        </span>
        <span className="pointer-events-none absolute right-3 top-3 rounded-md border border-[#263449] bg-[#0B0F18]/85 px-2.5 py-1 text-xs font-medium text-[#22C5E8]">
          Transparent PNG
        </span>

        {/* Divider Line & Handle */}
        <div
          className="pointer-events-none absolute inset-y-0 w-0.5 bg-[#22C5E8]"
          style={{ left: `${value}%` }}
        >
          <div className="brand-gradient absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#0B0F18] text-[#F8FAFC] shadow-lg">
            <MoveHorizontal className="h-4 w-4" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* Accessible range input for keyboard & precision scrubbing */}
      <div className="flex items-center gap-3">
        <label htmlFor="comparison-range" className="text-xs font-medium text-[#94A3B8] whitespace-nowrap">
          Compare
        </label>
        <input
          id="comparison-range"
          type="range"
          min={0}
          max={100}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label="Before and after comparison slider"
          className="h-2 w-full cursor-pointer accent-[#22C5E8]"
        />
        <span className="font-mono-tabular w-10 text-right text-xs text-[#94A3B8]">
          {value}%
        </span>
      </div>
    </div>
  );
}
