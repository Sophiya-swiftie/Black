function Block({ x = 0, y = 0, w = 40, d = 26, h = 36, color = '#5275ec' }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke="#253f73" strokeWidth=".8" strokeLinejoin="round">
      <g transform="matrix(1 .5 0 1 0 0)">
        <rect x={-w} y={-h} width={w} height={h} fill="#f9fcff" />
        {Array.from({ length: Math.floor(h / 11) }, (_, i) => (
          <g key={i}>
            <rect x={-w + 3} y={-h + 4 + i * 11} width={w - 6} height="6" fill="#4266a8" />
            {Array.from({ length: Math.floor(w / 8) - 1 }, (_, j) => (
              <path
                key={j}
                d={`M${-w + 9 + j * 8} ${-h + 4 + i * 11}v6`}
                stroke="white"
                strokeWidth="2"
              />
            ))}
          </g>
        ))}
      </g>
      <g transform="matrix(1 -.5 0 1 0 0)">
        <rect y={-h} width={d} height={h} fill="#afc7ed" />
        {Array.from({ length: Math.floor(h / 11) }, (_, i) => (
          <rect key={i} x="3" y={-h + 4 + i * 11} width={d - 6} height="6" fill="#254675" />
        ))}
      </g>
      <g transform={`translate(0 ${-h}) matrix(1 .5 -1 .5 0 0)`}>
        <rect x={-w} y={-d} width={w} height={d} fill={color} />
        <rect
          x={3 - w}
          y={3 - d}
          width={w - 6}
          height={d - 6}
          stroke="white"
          opacity=".65"
          fill="none"
        />
      </g>
    </g>
  );
}
function Tree({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse rx="7" ry="3" fill="#6baead" opacity=".45" />
      <path d="M0 0v-10" stroke="#244269" strokeWidth="2" />
      <ellipse cy="-14" rx="6" ry="10" fill="#219784" />
      <ellipse cx="-2" cy="-16" rx="4" ry="8" fill="#58d5af" />
    </g>
  );
}
export default function Building({ i }: { i: number }) {
  return (
    <>
      <path
        d="M-60 0 0-30 60 0 0 30Z"
        fill="#bed4f3"
        stroke="#91b1e1"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path
        d="M-60 -4 0-34 60 -4 0 26Z"
        fill="#e5efff"
        stroke="white"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <Tree x={-46} y={-4} />
      <Tree x={42} y={-5} />
      {i === 6 ? (
        <>
          <Block w={33} d={33} h={52} y={10} color="#25419b" />
          <Block w={18} d={18} h={8} y={-49} />
          <path d="M0 -66v-22" stroke="#274474" strokeWidth="2" />
          <circle cy="-88" r="4" fill="#347aff" />
          {[9, 15].map((r) => (
            <circle
              key={r}
              cy="-88"
              r={r}
              stroke="#347aff"
              strokeWidth="2"
              fill="none"
              strokeDasharray={`${r * 1.57} ${r * 1.57}`}
              transform="rotate(-45 0 -88)"
            />
          ))}
        </>
      ) : i === 3 ? (
        <>
          {[-22, 0, 22].map((x) => (
            <Block key={x} x={x + 4} y={8 - Math.abs(x) / 2} w={18} d={21} h={45} color="#284688" />
          ))}
        </>
      ) : (
        <>
          <Block
            x={6}
            y={11}
            w={42}
            d={30}
            h={i === 1 ? 46 : i === 5 ? 48 : 34}
            color={i === 1 ? '#fb6579' : i === 5 ? '#7282bb' : '#416fed'}
          />
          {i === 1 ? (
            <path d="M-12 -52h24M0 -58v12" stroke="white" strokeWidth="5" />
          ) : (
            <Block x={-1} y={i === 5 ? -46 : -32} w={17} d={12} h={6} color="#ddeaff" />
          )}
          <Block x={-8} y={16} w={21} d={14} h={12} color="#a3c5ff" />
        </>
      )}
      <Tree x={27} y={11} />
    </>
  );
}
