import { COLOR_HEX } from "@/lib/quiz-constants";

const inks = Object.values(COLOR_HEX).slice(0, 4);
const INK = "#1f1036";
const PALE = "#f3eefb";
const box = { fill: "#fff", stroke: INK, strokeWidth: 2 };

const notes = (
  <>
    <path d="M62 22h62l22 22v92H62z" {...box} />
    <path d="M124 22v22h22" fill="none" stroke={INK} strokeWidth="2" />
    {[52, 64, 88, 100, 124].map((y, i) => <path key={y} d={`M74 ${y}h${[44, 56, 60, 36, 50][i]}`} stroke={INK} strokeWidth="3" opacity=".35" />)}
    <path d="M72 76h62" stroke="#ffc23d" strokeWidth="11" />
    <path d="M74 76h52" stroke={INK} strokeWidth="3" />
  </>
);

const cards = (
  <>
    {[0, 1, 2].map((i) => (
      <g key={i} transform={`translate(${40 + i * 16} ${20 + i * 14})`}>
        <rect width="90" height="84" rx="10" {...box} />
        {i === 2 && (
          <>
            <path d="M12 18h64M12 28h40" stroke={INK} strokeWidth="4" />
            {inks.map((c, n) => <rect key={c} x={12 + (n % 2) * 35} y={40 + Math.floor(n / 2) * 18} width="31" height="14" rx="4" fill={c} />)}
          </>
        )}
      </g>
    ))}
  </>
);

const code = (
  <>
    <rect x="24" y="30" width="152" height="94" rx="8" fill="#43247a" />
    <path d="M100 124v16M76 142h48" stroke={INK} strokeWidth="4" />
    <text x="100" y="92" textAnchor="middle" fill="#ffc23d" className="stencil" fontSize="42">482913</text>
  </>
);

const phones = (
  <>
    {[0, 1, 2].map((i) => (
      <g key={i} transform={`translate(${32 + i * 48} ${i === 1 ? 26 : 38})`}>
        <rect width="42" height="80" rx="8" fill={INK} />
        {inks.map((c, n) => <rect key={c} x="5" y={8 + n * 17} width="32" height="13" rx="3" fill={c} opacity={n === [1, 0, 3][i] ? 1 : 0.3} />)}
      </g>
    ))}
  </>
);

const sheet = (
  <>
    <rect x="30" y="24" width="140" height="106" rx="8" {...box} />
    <path d="M30 46h140" stroke={INK} strokeWidth="2" />
    {[0, 1, 2, 3].map((r) => (
      <g key={r} transform={`translate(40 ${56 + r * 18})`}>
        <path d={`M0 5h${[34, 26, 38, 30][r]}`} stroke={INK} strokeWidth="3" />
        {inks.map((c, n) => <rect key={c} x={52 + n * 18} width="13" height="10" rx="2" fill={(r * 3 + n) % 4 === 1 ? PALE : c} />)}
      </g>
    ))}
  </>
);

const stops = [
  [notes, "Idea", "Write the questions yourself, or give your own AI key a topic, notes, a PDF or links. Drafts from a source keep the line they came from."],
  [cards, "Quiz", "Pick an answer from four, type it, vote, rate, or fill a word cloud. Nothing goes out until you publish."],
  [code, "Code", "Open a room and read out six digits. Or set a closing time and let people finish at home."],
  [phones, "Phones", "Players type the code and a nickname. No account, no app."],
  [sheet, "Marks", "Every answer is kept per person. Classes get due dates, extra time and a gradebook file."],
] as const;

/** One line from the notes to the marks; the four answer inks run the whole way. */
export function Line() {
  return (
    <ol className="grid lg:grid-cols-5">
      {stops.map(([drawing, name, text], i) => (
        <li key={name} className="grid grid-cols-[9rem_1fr] items-center gap-4 lg:block">
          <svg viewBox="0 0 200 150" className="w-full" aria-hidden="true">
            <g className="ribbon" fill="none" strokeWidth="5">
              {inks.map((c, n) => <path key={c} d={`M${i === 0 ? 120 : 0} ${63 + n * 8}H${i === stops.length - 1 ? 100 : 200}`} stroke={c} />)}
            </g>
            {drawing}
          </svg>
          <div className="py-4 lg:px-4">
            <h3 className="stencil text-3xl text-grape">{name}</h3>
            <p className="mt-1">{text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
