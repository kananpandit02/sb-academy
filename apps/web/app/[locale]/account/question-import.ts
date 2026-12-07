export type Question={prompt:string;options:string[];correct:number|null;marks:number};
export function parseQuestionCsv(text:string):Question[]{
 if(text.length>1000000)throw Error('File too large');
 const rows:string[][]=[];let row:string[]=[],field='',quoted=false,closed=false;
 const push=()=>{row.push(field);field='';closed=false;};
 const end=()=>{push();if(row.some(x=>x.trim()))rows.push(row);row=[];if(rows.length>101)throw Error('Too many rows');};
 text=text.replace(/^\uFEFF/,'');
 for(let i=0;i<text.length;i++){const c=text[i];
 if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=c;continue;}
 if(c===','){push();continue;}if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;end();continue;}
 if(closed)throw Error('Unexpected text after quote');
 if(c==='"'){if(field)throw Error('Invalid quote');quoted=true;}else field+=c;
 }
 if(quoted)throw Error('Unclosed quote');end();
 const header=['prompt','option1','option2','option3','option4','correct','marks'];
 if(rows.shift()?.map(x=>x.trim().toLowerCase()).join(',')!==header.join(',')||!rows.length)throw Error('Invalid CSV header or empty file');
 return rows.map(r=>{if(r.length!==7)throw Error('Invalid columns');const [prompt,...rest]=r.map(x=>x.trim());const options=rest.slice(0,4),key=rest[4],m=rest[5];const written=options.every(x=>!x);
 if(!prompt||prompt.length>5000||!/^\d+$/.test(m)||Number(m)<1||Number(m)>100||(!written&&(options.some(x=>!x||x.length>1000)||!/^[1-4]$/.test(key)))||(written&&key))throw Error('Invalid question row');
 return {prompt,options:written?[]:options,correct:written?null:Number(key)-1,marks:Number(m)};
 });
}
