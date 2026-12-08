import {createElement,type ReactNode} from 'react';
import {parseMathPreview,splitMathPreview,type MathNode} from '../../../lib/learning/math-preview';
const fallback={en:'Unsupported or incomplete equation; showing source.',bn:'অসমর্থিত বা অসম্পূর্ণ সমীকরণ; মূল লেখা দেখানো হচ্ছে।',hi:'असमर्थित या अधूरा समीकरण; मूल पाठ दिखाया जा रहा है।'};
function render(n:MathNode,key:string):ReactNode{return createElement(n.tag,{key},n.text??n.children?.map((c,i)=>render(c,key+'-'+i)));}
export default function MathPreview({source,locale='en'}:{source:string;locale?:string}){
 const parts=splitMathPreview(source),hasMath=parts.some(p=>p.kind==='math');
 const display=hasMath?parts:[{kind:'math' as const,source,display:true}];
 return <span style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{display.map((p,i)=>{
 if(p.kind==='text')return <span key={i}>{p.source}</span>;
 try{return <span key={i} style={{display:p.display?'block':'inline-block',maxWidth:'100%',overflowX:'auto',verticalAlign:'middle'}}>{createElement('math',{xmlns:'http://www.w3.org/1998/Math/MathML',display:p.display?'block':'inline','aria-label':p.source},render(parseMathPreview(p.source),'root'))}</span>;}
 catch{return <span key={i}><code>{p.source}</code> <small className="note">{fallback[locale as keyof typeof fallback]??fallback.en}</small></span>;}
 })}</span>;
}
