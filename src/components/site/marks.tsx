// Small drawn elements of the public site: the directional arrow, the organic divider and the hero landscape.

/** Points "forward" in reading direction (left in RTL); mirrored for LTR by CSS (.s-arrow). */
export function Arrow({ size = 18 }: { size?: number }) {
  return (
    <svg className="s-arrow" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  );
}

/** A soft field-edge curve between sections. Colour comes from --s-wave-color. */
export function Wave({ flip = false }: { flip?: boolean }) {
  return (
    <svg className="s-wave" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true" style={flip ? { transform: "scaleY(-1)" } : undefined}>
      <path fill="currentColor" d="M0 80V38c120-18 260-30 420-22 170 9 260 34 430 34 160 0 300-30 420-36 70-3 130 2 170 8v58z" />
    </svg>
  );
}

/**
 * The homepage hero landscape: furrows running to a low horizon, rolling hills, a row of orchard trees and a
 * rising sun. Drawn rather than photographed, so the hero never depends on stock imagery; a real photo can
 * be layered behind it later.
 */
export function FieldArt() {
  const vx = 800, vy = 610;
  const furrows = Array.from({ length: 33 }, (_, i) => i - 16);
  const trees = Array.from({ length: 46 }, (_, i) => i);
  return (
    <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="s-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#142619" />
          <stop offset="0.62" stopColor="#3d4a2c" />
          <stop offset="1" stopColor="#8a6a3a" />
        </linearGradient>
        <radialGradient id="s-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#f3c565" stopOpacity="0.55" />
          <stop offset="1" stopColor="#f3c565" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="s-soil" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a3a22" />
          <stop offset="1" stopColor="#1a2216" />
        </linearGradient>
      </defs>
      <rect width="1600" height="1000" fill="url(#s-sky)" />
      <g className="s-sun">
        <circle cx="400" cy="560" r="230" fill="url(#s-glow)" />
        <circle cx="400" cy="560" r="78" fill="#e9b04d" />
      </g>
      <path d="M0 560c140-40 300-70 470-58 190 13 300 62 500 60 210-2 380-52 630-40v118H0z" fill="#4c5631" />
      <path d="M0 600c210-30 420-38 640-22 230 16 420 30 620 20 140-7 250-20 340-30v60H0z" fill="#2f3d24" />
      <g fill="#22301c">
        {trees.map(i => {
          const x = i * 36 - 10, y = 604 - Math.sin(i * 0.55) * 4;
          return <ellipse key={i} cx={x} cy={y} rx={14} ry={11} />;
        })}
      </g>
      <path d={`M0 ${vy}H1600V1000H0z`} fill="url(#s-soil)" />
      <g stroke="#f4efdf" strokeWidth="1.2" fill="none">
        {furrows.map(i => (
          <line key={i} x1={vx + i * 9} y1={vy} x2={vx + i * 120} y2={1000} strokeOpacity={0.05 + (16 - Math.abs(i)) * 0.006} />
        ))}
      </g>
      <g stroke="#d9a13b" strokeOpacity="0.16" fill="none">
        {[650, 700, 770, 860, 980].map(y => <line key={y} x1="0" y1={y} x2="1600" y2={y} />)}
      </g>
    </svg>
  );
}
