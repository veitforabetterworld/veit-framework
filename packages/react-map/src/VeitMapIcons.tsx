import type { CSSProperties, ReactNode } from 'react';

// Kleine Strich-Icons (wie lucide, 24er Raster), damit react-map keine Icon-Bibliothek braucht.
export function VeitMapIcon({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4 shrink-0 motion-safe:transition-transform"
      style={style}
      aria-hidden
    >
      {children}
    </svg>
  );
}

export const PlusIcon = () => (
  <VeitMapIcon>
    <path d="M5 12h14M12 5v14" />
  </VeitMapIcon>
);
export const MinusIcon = () => (
  <VeitMapIcon>
    <path d="M5 12h14" />
  </VeitMapIcon>
);
export const CompassIcon = ({ bearing }: { bearing: number }) => (
  <VeitMapIcon style={{ transform: `rotate(${-bearing}deg)` }}>
    <path d="M12 3 8 12h8z" fill="currentColor" />
    <path d="M12 21 8 12h8z" opacity={0.45} />
  </VeitMapIcon>
);
export const LocateIcon = () => (
  <VeitMapIcon>
    <circle cx="12" cy="12" r="7" />
    <circle cx="12" cy="12" r="3" fill="currentColor" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
  </VeitMapIcon>
);
export const LayersIcon = () => (
  <VeitMapIcon>
    <path d="m12 3 9 5-9 5-9-5z" />
    <path d="m3 13 9 5 9-5" />
  </VeitMapIcon>
);
export const SearchIcon = () => (
  <VeitMapIcon>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-4-4" />
  </VeitMapIcon>
);
export const CloseIcon = () => (
  <VeitMapIcon>
    <path d="M18 6 6 18M6 6l12 12" />
  </VeitMapIcon>
);
