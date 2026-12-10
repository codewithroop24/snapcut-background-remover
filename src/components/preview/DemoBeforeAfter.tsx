import { useEffect, useState } from 'react';
import { BeforeAfterSlider } from './BeforeAfterSlider';

const BACKDROP_SRC = '/src/assets/images/demo_studio_backdrop_1796929236429.jpg';
const SUBJECT_SRC = '/src/assets/images/demo_camera_subject_1796929235562.jpg';

interface DemoBeforeAfterProps {
  onTryInEditor?: (beforeDataUrl: string) => void;
}

export function DemoBeforeAfter({ onTryInEditor }: DemoBeforeAfterProps) {
  const [sliderValue, setSliderValue] = useState(52);
  const [beforeUrl, setBeforeUrl] = useState<string>(BACKDROP_SRC);
  const [afterUrl, setAfterUrl] = useState<string>(SUBJECT_SRC);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const loadImg = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });

    Promise.all([loadImg(BACKDROP_SRC), loadImg(SUBJECT_SRC)])
      .then(([backdrop, subject]) => {
        if (cancelled) return;
        const width = 720;
        const height = 540;

        // 1. Key out outer white studio sweep from isolated camera shot via border BFS
        const cutCanvas = document.createElement('canvas');
        cutCanvas.width = width;
        cutCanvas.height = height;
        const cutCtx = cutCanvas.getContext('2d');
        if (!cutCtx) return;

        cutCtx.drawImage(subject, 0, 0, width, height);
        const imgData = cutCtx.getImageData(0, 0, width, height);
        const data = imgData.data;
        const total = width * height;
        const visited = new Uint8Array(total);
        const isBg = new Uint8Array(total);
        const queue = new Int32Array(total);
        let head = 0;
        let tail = 0;

        const isNearWhite = (idx: number) => {
          const p = idx * 4;
          const r = data[p];
          const g = data[p + 1];
          const b = data[p + 2];
          return r >= 236 && g >= 236 && b >= 236 && Math.max(r, g, b) - Math.min(r, g, b) <= 18;
        };

        const enqueue = (idx: number) => {
          if (visited[idx] || !isNearWhite(idx)) return;
          visited[idx] = 1;
          isBg[idx] = 1;
          queue[tail++] = idx;
        };

        for (let x = 0; x < width; x++) {
          enqueue(x);
          enqueue((height - 1) * width + x);
        }
        for (let y = 0; y < height; y++) {
          enqueue(y * width);
          enqueue(y * width + (width - 1));
        }

        while (head < tail) {
          const idx = queue[head++];
          const x = idx % width;
          const y = (idx - x) / width;
          if (x > 0) enqueue(idx - 1);
          if (x < width - 1) enqueue(idx + 1);
          if (y > 0) enqueue(idx - width);
          if (y < height - 1) enqueue(idx + width);
        }

        for (let idx = 0; idx < total; idx++) {
          if (isBg[idx]) {
            data[idx * 4 + 3] = 0;
          } else {
            const x = idx % width;
            const y = (idx - x) / width;
            const touchesBg =
              (x > 0 && isBg[idx - 1]) ||
              (x < width - 1 && isBg[idx + 1]) ||
              (y > 0 && isBg[idx - width]) ||
              (y < height - 1 && isBg[idx + width]);
            if (touchesBg) {
              const p = idx * 4;
              const lum = (data[p] + data[p + 1] + data[p + 2]) / 3;
              if (lum > 205) {
                data[p + 3] = Math.round(((255 - lum) / 50) * 255);
              }
            }
          }
        }

        cutCtx.putImageData(imgData, 0, 0);
        const transparentPng = cutCanvas.toDataURL('image/png');

        // 2. Composite aligned studio before image
        const beforeCanvas = document.createElement('canvas');
        beforeCanvas.width = width;
        beforeCanvas.height = height;
        const beforeCtx = beforeCanvas.getContext('2d');
        if (!beforeCtx) return;

        beforeCtx.drawImage(backdrop, 0, 0, width, height);
        beforeCtx.save();
        const shadowGrad = beforeCtx.createRadialGradient(
          width * 0.5,
          height * 0.78,
          20,
          width * 0.5,
          height * 0.78,
          210,
        );
        shadowGrad.addColorStop(0, 'rgba(6, 10, 18, 0.55)');
        shadowGrad.addColorStop(1, 'rgba(6, 10, 18, 0)');
        beforeCtx.fillStyle = shadowGrad;
        beforeCtx.beginPath();
        beforeCtx.ellipse(width * 0.5, height * 0.78, 210, 42, 0, 0, Math.PI * 2);
        beforeCtx.fill();
        beforeCtx.restore();
        beforeCtx.drawImage(cutCanvas, 0, 0);

        const compositeBefore = beforeCanvas.toDataURL('image/jpeg', 0.92);
        setAfterUrl(transparentPng);
        setBeforeUrl(compositeBefore);
        setReady(true);
      })
      .catch(() => {
        // Fallback images already set
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-4">
      <BeforeAfterSlider
        beforeSrc={beforeUrl}
        afterSrc={afterUrl}
        beforeAlt="Studio camera resting on a walnut and slate tabletop"
        afterAlt="Mirrorless camera isolated with transparent background"
        value={sliderValue}
        onChange={setSliderValue}
      />
      {ready && onTryInEditor && (
        <div className="flex items-center justify-between gap-4 text-xs text-[#94A3B8]">
          <span>Drag the divider to inspect edge precision on a neutral checkerboard.</span>
          <button
            type="button"
            onClick={() => onTryInEditor(beforeUrl)}
            className="font-medium text-[#22C5E8] transition-colors hover:text-[#F8FAFC] whitespace-nowrap shrink-0"
          >
            Load demo image in editor
          </button>
        </div>
      )}
    </div>
  );
}
