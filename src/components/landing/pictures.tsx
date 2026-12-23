import { COLOR_HEX } from "@/lib/quiz-constants";

const inks = Object.values(COLOR_HEX).slice(0, 4);
const INK = "#201c35";
const box = { fill: "#fff", stroke: INK, strokeWidth: 2.5 };

/** Writing one question: the card on top is open, the pen is on it. */
export const Cards = () => (
  <svg viewBox="0 0 240 150" className="w-full" aria-hidden="true">
    {[0, 1, 2].map((i) => (
      <g key={i} transform={`translate(${44 + i * 14} ${14 + i * 12})`}>
        <rect width="122" height="96" rx="12" {...box} fill={i === 2 ? "#fff" : inks[i + 1]} />
      </g>
    ))}
    <text x="86" y="62" fontSize="12" fontWeight="800" fill={INK} className="font-display">Which is a berry?</text>
    {inks.map((c, n) => (
      <rect key={c} x={84 + (n % 2) * 52} y={74 + Math.floor(n / 2) * 26} width="46" height="20" rx="6" fill={c} stroke={INK} strokeWidth="2" />
    ))}
    <path d="m152 84 5 5 9-10" fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    <g transform="translate(184 84) rotate(38)" stroke={INK} strokeWidth="2.5" strokeLinejoin="round">
      <path d="M-7-52H7V0L0 14-7 0z" fill="#ffc64d" /><path d="M-7-52v-8H7v8z" fill="#ff8fae" /><path d="M-3 7h6L0 14z" fill={INK} />
    </g>
  </svg>
);

/** A code on the wall, and a phone that has it typed in. */
export const Code = () => (
  <svg viewBox="0 0 240 150" className="w-full" aria-hidden="true">
    <path d="M84 118v18M58 138h52" stroke={INK} strokeWidth="5" strokeLinecap="round" />
    <rect x="16" y="18" width="150" height="100" rx="12" fill="#6746d9" stroke={INK} strokeWidth="2.5" />
    <text x="91" y="50" textAnchor="middle" fontSize="12" fontWeight="600" fill="#fff">Join with</text>
    <text x="91" y="86" textAnchor="middle" fontSize="34" fontWeight="800" fill="#d5f48a" className="font-display">482 913</text>
    <g transform="rotate(7 190 90)">
      <rect x="158" y="40" width="62" height="102" rx="12" {...box} />
      <path d="M182 48h14" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      {[4, 8, 2, 9, 1, 3].map((d, i) => (
        <g key={i} transform={`translate(${165 + (i % 3) * 17} ${62 + Math.floor(i / 3) * 20})`}>
          <rect width="14" height="16" rx="3" fill="#f0eee9" stroke={INK} strokeWidth="1.5" /><text x="7" y="12" textAnchor="middle" fontSize="10" fontWeight="800" fill={INK}>{d}</text>
        </g>
      ))}
      <rect x="165" y="108" width="48" height="18" rx="6" fill="#d5f48a" stroke={INK} strokeWidth="2" />
    </g>
  </svg>
);

/** Who answered what: the picture you keep afterwards. */
export const Marks = () => (
  <svg viewBox="0 0 240 150" className="w-full" aria-hidden="true">
    <rect x="22" y="14" width="196" height="124" rx="12" {...box} />
    <path d="M22 42h196" stroke={INK} strokeWidth="2.5" />
    <text x="34" y="33" fontSize="12" fontWeight="800" fill={INK} className="font-display">Results</text>
    {(["Asha", "Dev", "Meera", "Zoya"] as const).map((name, r) => (
      <g key={name} transform={`translate(34 ${52 + r * 21})`}>
        <text y="12" fontSize="11" fontWeight="600" fill={INK}>{name}</text>
        {[0, 1, 2, 3, 4].map((n) => {
          const right = (r * 3 + n * 2) % 5 !== 1;
          return <rect key={n} x={48 + n * 19} width="15" height="15" rx="4" fill={right ? inks[3] : "#fff"} stroke={INK} strokeWidth="1.5" />;
        })}
        <text x="172" y="12" textAnchor="end" fontSize="11" fontWeight="800" fill={INK}>{[92, 84, 71, 66][r]}%</text>
      </g>
    ))}
  </svg>
);
