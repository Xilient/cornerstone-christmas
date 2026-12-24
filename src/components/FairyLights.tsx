export function FairyLights() {
  const bulbs = [
    { x: 60, y: 24, cls: 'bulb-glow-a', color: '#ffe399' },
    { x: 145, y: 40, cls: 'bulb-glow-b', color: '#ffd166' },
    { x: 235, y: 46, cls: 'bulb-glow-c', color: '#fff1c9' },
    { x: 325, y: 36, cls: 'bulb-glow-a', color: '#f5b041' },
    { x: 410, y: 24, cls: 'bulb-glow-b', color: '#ffe399' },
    { x: 500, y: 39, cls: 'bulb-glow-c', color: '#ffd166' },
    { x: 590, y: 46, cls: 'bulb-glow-a', color: '#fff1c9' },
    { x: 680, y: 36, cls: 'bulb-glow-b', color: '#f5b041' },
    { x: 765, y: 24, cls: 'bulb-glow-c', color: '#ffe399' },
    { x: 855, y: 40, cls: 'bulb-glow-a', color: '#ffd166' },
    { x: 945, y: 46, cls: 'bulb-glow-b', color: '#fff1c9' },
    { x: 1035, y: 35, cls: 'bulb-glow-c', color: '#f5b041' },
    { x: 1120, y: 24, cls: 'bulb-glow-a', color: '#ffe399' },
    { x: 1210, y: 39, cls: 'bulb-glow-b', color: '#ffd166' },
    { x: 1300, y: 45, cls: 'bulb-glow-c', color: '#fff1c9' },
    { x: 1390, y: 30, cls: 'bulb-glow-a', color: '#f5b041' },
  ];

  return (
    <div className="fairy-lights-wrap" aria-hidden="true">
      <svg
        className="fairy-lights-svg"
        viewBox="0 0 1440 76"
        preserveAspectRatio="xMidYMin slice"
        fill="none"
      >
        <defs>
          <radialGradient id="bulbHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fff3c4" stopOpacity="0.95" />
            <stop offset="40%" stopColor="#f7c85c" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#f7c85c" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Draped dark cord */}
        <path
          d="M-10,16 Q215,64 410,20 Q590,64 765,20 Q945,64 1120,20 Q1290,64 1450,18"
          stroke="#1a3b2a"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M-10,18 Q215,66 410,22 Q590,66 765,22 Q945,66 1120,22 Q1290,66 1450,20"
          stroke="rgba(223, 177, 82, 0.28)"
          strokeWidth="1"
          strokeLinecap="round"
        />

        {bulbs.map((b, idx) => (
          <g key={idx} className={`bulb-glow ${b.cls}`}>
            <line x1={b.x} y1={b.y - 6} x2={b.x} y2={b.y} stroke="#234d36" strokeWidth="1.5" />
            <circle cx={b.x} cy={b.y + 6} r="18" fill="url(#bulbHalo)" />
            <rect x={b.x - 2.5} y={b.y - 2} width="5" height="4" rx="1" fill="#c79b3e" />
            <circle cx={b.x} cy={b.y + 6} r="4.2" fill={b.color} />
            <circle cx={b.x - 1} cy={b.y + 4.8} r="1.4" fill="#ffffff" opacity="0.85" />
          </g>
        ))}
      </svg>
    </div>
  );
}
