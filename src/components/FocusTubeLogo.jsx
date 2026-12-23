import { useId } from 'react';

/**
 * Official FocusTube cosmic FT monogram + orbital play logo (transparent background).
 */
export function FocusTubeLogo({ className = 'w-9 h-9' }) {
  const uid = useId();
  const ftGradId = `ft-grad-${uid}`;
  const playGradId = `play-grad-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={ftGradId} x1="138" y1="150" x2="374" y2="362" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="42%" stopColor="#e5f1ff" />
          <stop offset="100%" stopColor="#96c4ff" />
        </linearGradient>
        <linearGradient id={playGradId} x1="186" y1="266" x2="276" y2="266" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#9ac7ff" />
        </linearGradient>
      </defs>

      <ellipse
        cx="256"
        cy="266"
        rx="208"
        ry="74"
        transform="rotate(-24 256 266)"
        stroke="#ffffff"
        strokeWidth="6"
        strokeOpacity="0.9"
      />

      <circle cx="394" cy="136" r="14" fill="#9ac7ff" stroke="#ffffff" strokeWidth="4.5" />

      <path
        d="M148 150 H364 A10 10 0 0 1 374 160 V184 A10 10 0 0 1 364 194 H326 V352 A10 10 0 0 1 316 362 H292 A10 10 0 0 1 282 352 V194 H182 V352 A10 10 0 0 1 172 362 H148 A10 10 0 0 1 138 352 V160 A10 10 0 0 1 148 150 Z"
        fill={`url(#${ftGradId})`}
      />

      <path
        d="M192 223 C192 217 198 214 203 217 L270 258 C275 261 275 269 270 272 L203 313 C198 316 192 313 192 307 Z"
        fill={`url(#${playGradId})`}
      />

      <path d="M76 86 L79 95 L88 98 L79 101 L76 110 L73 101 L64 98 L73 95 Z" fill="#ffffff" />
      <path
        d="M104 58 L106.5 65.5 L114 68 L106.5 70.5 L104 78 L101.5 70.5 L94 68 L101.5 65.5 Z"
        fill="#9ac7ff"
        stroke="#ffffff"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="68" cy="418" r="4.5" fill="#ffffff" />
      <path d="M438 420 L440.5 429.5 L450 432 L440.5 434.5 L438 444 L435.5 434.5 L426 432 L435.5 429.5 Z" fill="#ffffff" />
    </svg>
  );
}
