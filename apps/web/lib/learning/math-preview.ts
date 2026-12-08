// Deliberately bounded LaTeX subset for native MathML. No HTML, URLs or macros.
export type MathNode={tag:'mrow'|'mi'|'mn'|'mo'|'mfrac'|'msqrt'|'msup'|'msub'|'msubsup'|'mtext';text?:string;children?:MathNode[]};
const symbols:Record<string,string>={alpha:'α',beta:'β',gamma:'γ',delta:'δ',theta:'θ',lambda:'λ',mu:'μ',pi:'π',sigma:'σ',phi:'φ',omega:'ω',Gamma:'Γ',Delta:'Δ',Theta:'Θ',Lambda:'Λ',Sigma:'Σ',Phi:'Φ',Omega:'Ω',infty:'∞',times:'×',cdot:'·',div:'÷',pm:'±',mp:'∓',le:'≤',leq:'≤',ge:'≥',geq:'≥',neq:'≠',approx:'≈',equiv:'≡',sum:'∑',prod:'∏',int:'∫',partial:'∂',nabla:'∇',to:'→',in:'∈',notin:'∉',subset:'⊂',cup:'∪',cap:'∩',sin:'sin',cos:'cos',tan:'tan',log:'log',ln:'ln',lim:'lim'};
const operators=new Set(['×','·','÷','±','∓','≤','≥','≠','≈','≡','∑','∏','∫','→','∈','∉','⊂','∪','∩']);
const node=(tag:MathNode['tag'],children:MathNode[]):MathNode=>({tag,children});
const leaf=(tag:MathNode['tag'],text:string):MathNode=>({tag,text});
export function parseMathPreview(source:string):MathNode{
 if(typeof source!=='string'||source.length>5000)throw Error('Math source too long');
 let i=0,count=0;
 const skip=()=>{while(/\s/.test(source[i]??'')&&i<source.length)i++;};
 const fail=()=>{throw Error('Unsupported or incomplete LaTeX');};
 function guard(depth:number){if(depth>32||++count>2000)throw Error('Math expression too complex');}
 function group(depth:number):MathNode{skip();if(source[i]!=='{')return fail();i++;const value=sequence(depth+1,true);if(source[i]!=='}')return fail();i++;return value;}
 function atom(depth:number):MathNode{
 guard(depth);skip();const c=source[i];if(!c||c==='}'||c==='^'||c==='_')return fail();
 if(c==='{')return group(depth);
 if(c==='\\'){
 i++;const m=/^[A-Za-z]+/.exec(source.slice(i));
 if(!m){const escaped=source[i++];if(escaped&&'{}%$#_&'.includes(escaped))return leaf('mo',escaped);return fail();}
 const cmd=m[0];i+=cmd.length;
 if(cmd==='frac'||cmd==='dfrac'||cmd==='tfrac')return node('mfrac',[group(depth),group(depth)]);
 if(cmd==='sqrt')return node('msqrt',[group(depth)]);
 if(!Object.prototype.hasOwnProperty.call(symbols,cmd))return fail();
 const s=symbols[cmd];return leaf(operators.has(s)?'mo':'mi',s);
 }
 if(/[0-9]/.test(c)){const m=/^\d+(?:\.\d+)?/.exec(source.slice(i))!;i+=m[0].length;return leaf('mn',m[0]);}
 const code=source.codePointAt(i)!;const value=String.fromCodePoint(code);i+=value.length;
 if(/^\p{L}$/u.test(value))return leaf('mi',value);
 if('+-−=<>!(),.[]|:;*/%'.includes(value)||operators.has(value))return leaf('mo',value);
 return fail();
 }
 function sequence(depth:number,inside:boolean):MathNode{
 guard(depth);const children:MathNode[]=[];
 while(i<source.length){skip();if(i>=source.length||source[i]==='}')break;
 let base=atom(depth+1),sub:MathNode|undefined,sup:MathNode|undefined;
 skip();while(source[i]==='^'||source[i]==='_'){const op=source[i++];if((op==='^'&&sup)||(op==='_'&&sub))return fail();skip();const arg=atom(depth+1);if(op==='^')sup=arg;else sub=arg;skip();}
 if(sub&&sup)base=node('msubsup',[base,sub,sup]);else if(sub)base=node('msub',[base,sub]);else if(sup)base=node('msup',[base,sup]);children.push(base);
 }
 if(!inside&&i!==source.length)return fail();return node('mrow',children);
 }
 return sequence(0,false);
}
// Math is explicitly delimited; ordinary prose remains plain text.
export type MathPart={kind:'text'|'math';source:string;display?:boolean};
export function splitMathPreview(source:string):MathPart[]{
 if(source.length>5000)return [{kind:'text',source}];
 const parts:MathPart[]=[];let start=0,i=0;
 const escaped=(p:number)=>{let n=0;while(p>0&&source[--p]==='\\')n++;return n%2===1;};
 while(i<source.length){
 let open='',close='',display=false;
 if(!escaped(i)&&source.startsWith('$$',i)){open='$$';close='$$';display=true;}
 else if(!escaped(i)&&source.startsWith('\\[',i)){open='\\[';close='\\]';display=true;}
 else if(!escaped(i)&&source.startsWith('\\(',i)){open='\\(';close='\\)';}
 else if(!escaped(i)&&source[i]==='$'){open='$';close='$';}
 if(!open){i++;continue;}
 let end=i+open.length;while(end<source.length&&(!source.startsWith(close,end)||escaped(end)))end++;
 if(end>=source.length){i+=open.length;continue;}
 if(i>start)parts.push({kind:'text',source:source.slice(start,i)});
 parts.push({kind:'math',source:source.slice(i+open.length,end),display});
 i=end+close.length;start=i;
 }
 if(start<source.length)parts.push({kind:'text',source:source.slice(start)});
 return parts;
}
