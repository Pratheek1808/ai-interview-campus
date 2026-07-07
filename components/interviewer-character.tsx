export type CharacterState = "idle" | "speaking" | "listening" | "thinking";

/**
 * Animated flat-vector interviewer. All motion is CSS-driven (globals.css)
 * off the wrapper's state class: blinking + breathing when idle, animated
 * mouth + sound waves when speaking, pulsing hearing rings when listening,
 * raised eyes + thought dots when thinking.
 */
export default function InterviewerCharacter({ state }: { state: CharacterState }) {
  return (
    <div className={`character character-${state}`} aria-hidden>
      <svg viewBox="0 0 240 400" xmlns="http://www.w3.org/2000/svg">
        {/* floor shadow */}
        <ellipse className="char-shadow" cx="120" cy="386" rx="64" ry="10" fill="rgb(15 23 42 / 0.14)" />

        {/* thought dots (thinking) */}
        <g className="think-dots" fill="#94a3b8">
          <circle className="think-dot" cx="168" cy="52" r="4" />
          <circle className="think-dot" cx="182" cy="38" r="6" />
          <circle className="think-dot" cx="200" cy="20" r="8" />
        </g>

        {/* hearing rings (listening) */}
        <g className="hear-rings" fill="none" strokeLinecap="round" stroke="var(--accent)">
          <path className="hear-ring" d="M178 96 a22 22 0 0 1 0 34" strokeWidth="4" />
          <path className="hear-ring" d="M190 88 a34 34 0 0 1 0 50" strokeWidth="4" />
        </g>

        {/* sound waves (speaking) */}
        <g className="sound-waves" fill="none" strokeLinecap="round" stroke="var(--accent)">
          <path className="sound-wave" d="M62 138 a16 16 0 0 0 0 24" strokeWidth="4" />
          <path className="sound-wave" d="M50 130 a26 26 0 0 0 0 40" strokeWidth="4" />
          <path className="sound-wave" d="M38 122 a36 36 0 0 0 0 56" strokeWidth="4" />
        </g>

        {/* legs */}
        <g>
          <rect x="98" y="300" width="18" height="70" rx="8" fill="#334155" />
          <rect x="124" y="300" width="18" height="70" rx="8" fill="#334155" />
          <path d="M92 366 h28 a6 6 0 0 1 6 6 v6 h-38 v-6 a6 6 0 0 1 4 -6z" fill="#1e293b" />
          <path d="M120 366 h28 a6 6 0 0 1 6 6 v6 h-38 v-6 a6 6 0 0 1 4 -6z" fill="#1e293b" />
        </g>

        {/* torso (breathes) */}
        <g className="char-torso">
          {/* blazer */}
          <path
            d="M78 190 q0 -22 20 -26 l22 -4 22 4 q20 4 20 26 l4 86 q0 28 -46 28 t-46 -28 z"
            fill="var(--accent)"
          />
          {/* blazer shading */}
          <path
            d="M120 160 l22 4 q20 4 20 26 l4 86 q0 26 -40 28 l0 -140z"
            fill="rgb(15 23 42 / 0.18)"
          />
          {/* shirt */}
          <path d="M108 162 l12 -4 12 4 -6 30 -6 34 -6 -34 z" fill="#f8fafc" />
          {/* tie */}
          <path d="M116 168 h8 l-2 8 4 26 -6 12 -6 -12 4 -26 z" fill="#1e293b" />
          {/* lapels */}
          <path d="M108 162 l12 -4 -14 26 -6 -16z" fill="rgb(15 23 42 / 0.28)" />
          <path d="M132 162 l-12 -4 14 26 6 -16z" fill="rgb(15 23 42 / 0.28)" />
          {/* left arm (down) */}
          <path d="M82 192 q-14 34 -8 66 q2 10 12 8 q8 -2 8 -12 q-2 -30 4 -56z" fill="var(--accent)" />
          <circle cx="82" cy="270" r="9" fill="#eeb98b" />
          {/* right arm (holding tablet) */}
          <path d="M158 192 q16 26 6 50 l-28 12 q-10 4 -14 -4 q-4 -10 4 -14 l22 -12 q2 -18 -2 -28z" fill="var(--accent)" />
          {/* tablet */}
          <g transform="rotate(-14 138 246)">
            <rect x="116" y="230" width="44" height="32" rx="4" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="2" />
            <line x1="122" y1="240" x2="152" y2="240" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
            <line x1="122" y1="248" x2="144" y2="248" stroke="#cbd5e1" strokeWidth="3" strokeLinecap="round" />
          </g>
          <circle cx="128" cy="252" r="8" fill="#eeb98b" />
        </g>

        {/* head (bobs / tilts) */}
        <g className="char-head">
          {/* neck */}
          <rect x="110" y="138" width="20" height="26" rx="8" fill="#eeb98b" />
          {/* ears */}
          <circle cx="82" cy="108" r="9" fill="#eeb98b" />
          <circle cx="158" cy="108" r="9" fill="#eeb98b" />
          {/* face */}
          <rect x="84" y="66" width="72" height="86" rx="30" fill="#f3c79d" />
          {/* hair */}
          <path
            d="M84 96 q-2 -34 36 -36 q38 2 36 36 q0 6 -4 6 q-4 -18 -14 -20 q-16 8 -36 6 q-8 2 -12 16 q-6 -2 -6 -8z"
            fill="#2f3a4d"
          />
          {/* eyebrows */}
          <rect className="brow brow-l" x="96" y="98" width="18" height="4" rx="2" fill="#3f4a5c" />
          <rect className="brow brow-r" x="126" y="98" width="18" height="4" rx="2" fill="#3f4a5c" />
          {/* eyes */}
          <g className="char-eyes">
            <circle className="pupil" cx="105" cy="112" r="4.5" fill="#1f2937" />
            <circle className="pupil" cx="135" cy="112" r="4.5" fill="#1f2937" />
          </g>
          {/* glasses */}
          <g fill="none" stroke="#475569" strokeWidth="2.5">
            <rect x="94" y="103" width="22" height="18" rx="8" />
            <rect x="124" y="103" width="22" height="18" rx="8" />
            <line x1="116" y1="110" x2="124" y2="110" />
          </g>
          {/* mouth */}
          <path className="mouth-smile" d="M108 136 q12 9 24 0" fill="none" stroke="#b0714b" strokeWidth="3" strokeLinecap="round" />
          <ellipse className="mouth-open" cx="120" cy="138" rx="9" ry="7" fill="#8c4a3c" />
        </g>
      </svg>
    </div>
  );
}
