import './math-globe.css';
export default function MathSky(){
 return <svg className="math-sky" viewBox="0 0 480 280" aria-hidden="true">
  <defs>
   <radialGradient id="sphere" cx=".28" cy=".2" r=".84">
    <stop stopColor="#589cff"/><stop offset=".46" stopColor="#6a4de2"/><stop offset=".8" stopColor="#322462"/><stop offset="1" stopColor="#c94caa"/>
   </radialGradient>
   <linearGradient id="arc"><stop stopColor="#64d9fe"/><stop offset=".5" stopColor="#d3c1ff"/><stop offset="1" stopColor="#ff78c8"/></linearGradient>
  </defs>
  <g transform="translate(240 140) rotate(-18)" fill="none" stroke="url(#arc)">
   <ellipse rx="209" ry="61" opacity=".55"/>
   <ellipse className="sky-trace" rx="189" ry="98" strokeDasharray="3 8" opacity=".55"/>
   <circle r="102" fill="url(#sphere)"/>
   <g className="sky-grid" stroke="white" opacity=".29">
    {[22,46,71,91].map(x=><ellipse key={x} rx={x} ry="102"/>)}
    {[-84,-58,-30,0,30,58,84].map(y=><path key={y} d={`M ${-Math.sqrt(10404-y*y)} ${y} Q 0 ${y+25} ${Math.sqrt(10404-y*y)} ${y}`}/>)}
   </g>
   <path d="M-209 0A209 61 0 0 0 209 0" strokeWidth="2"/>
   <g className="sky-moon"><circle r="12" fill="#68dffb" opacity=".2"/><circle r="5" fill="#87eaff"/></g>
   <g className="sky-moon pink"><circle r="13" fill="#fe92d6" opacity=".25"/><circle r="6" fill="#ff88cc"/></g>
  </g>
  <g fill="#ece5ff" fontFamily="Georgia,serif" fontStyle="italic">
   <text x="50" y="81" fontSize="30">π</text><text x="388" y="213" fontSize="28">√x</text>
   <text x="334" y="37" fontSize="19">f(x)</text><text x="103" y="262" fontSize="21">∞</text>
  </g>
 </svg>
}
