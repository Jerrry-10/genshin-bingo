// Original decoration: a plum blossom branch, a little ghost and a Pyro flame.
export function HeaderArt() {
  return (
    <svg className="header-art" viewBox="0 0 320 220" aria-hidden="true">
      <defs>
        <g id="bloom">
          {[0, 72, 144, 216, 288].map((r) => (
            <ellipse key={r} cx="0" cy="-7" rx="5.5" ry="7.5" transform={`rotate(${r})`} fill="#f29a9a" />
          ))}
          <circle r="3.2" fill="#f4c35a" />
        </g>
        <radialGradient id="flame" cx="50%" cy="70%" r="60%">
          <stop offset="0" stopColor="#ffe08a" />
          <stop offset=".55" stopColor="#ff8a3d" />
          <stop offset="1" stopColor="#d8322a" />
        </radialGradient>
        <linearGradient id="ghost" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fffaf6" />
          <stop offset="1" stopColor="#f1d9d2" />
        </linearGradient>
      </defs>
      <path d="M320 18 C 260 30, 220 50, 170 44 S 90 60, 40 40" stroke="#4a1b17" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M230 40 C 222 70, 232 92, 214 118" stroke="#4a1b17" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <path d="M120 52 C 112 70, 96 76, 92 96" stroke="#4a1b17" strokeWidth="3" fill="none" strokeLinecap="round" />
      {[
        [290, 22], [250, 34], [200, 46], [150, 46], [96, 52], [62, 44], [226, 74], [216, 112], [108, 72], [90, 96],
      ].map(([x, y], i) => (
        <use key={i} href="#bloom" transform={`translate(${x} ${y}) scale(${0.8 + (i % 3) * 0.15}) rotate(${i * 23})`} />
      ))}
      <g className="ghost">
        <ellipse cx="150" cy="206" rx="26" ry="5" fill="#000" opacity=".25" />
        <path d="M128 182 C 120 140, 130 112, 152 112 C 176 112, 184 140, 178 176 C 184 186, 176 192, 170 186 C 166 194, 158 194, 154 188 C 150 196, 140 196, 138 188 C 132 194, 124 190, 128 182 Z" fill="url(#ghost)" />
        <ellipse cx="145" cy="146" rx="4" ry="5.5" fill="#3a1418" />
        <ellipse cx="163" cy="146" rx="4" ry="5.5" fill="#3a1418" />
        <ellipse cx="138" cy="158" rx="5" ry="3" fill="#f29a9a" opacity=".7" />
        <ellipse cx="170" cy="158" rx="5" ry="3" fill="#f29a9a" opacity=".7" />
        <path d="M149 160 q5 5 10 0" stroke="#3a1418" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </g>
      <path className="flame" d="M250 200 C 226 196, 222 170, 236 152 C 238 166, 246 168, 248 160 C 246 146, 254 132, 266 124 C 262 142, 282 152, 278 178 C 276 194, 264 202, 250 200 Z" fill="url(#flame)" />
    </svg>
  )
}
