import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import PDFDocument from 'pdfkit';

const requireFont = createRequire(import.meta.url);
const fontPaths = {
 latin:'@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff',
 greek:'@fontsource/noto-sans/files/noto-sans-greek-400-normal.woff',
 bengali:'@fontsource/noto-sans-bengali/files/noto-sans-bengali-bengali-400-normal.woff',
 devanagari:'@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff',
} as const;
type FontName=keyof typeof fontPaths;
type Certificate={id:string;student:string;course:string;completed:string;issuer:string;issuerRole:'educator'|'super_admin'};
const segments=new Intl.Segmenter(undefined,{granularity:'grapheme'});
const openedFonts=new Map<FontName,Buffer>();

function fontOf(segment:string):FontName{
 if(/\p{Script=Bengali}/u.test(segment))return 'bengali';
 if(/\p{Script=Devanagari}/u.test(segment))return 'devanagari';
 if(/\p{Script=Greek}/u.test(segment))return 'greek';
 return 'latin';
}
function displayText(value:string){
 return value.replace(/[\p{Cc}\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]+/gu,' ').trim();
}
function fontRuns(text:string){
 const runs:{font:FontName;text:string}[]=[];
 for(const {segment} of segments.segment(text)){
  const font=fontOf(segment);
  const last=runs.at(-1);
  if(last?.font===font)last.text+=segment;
  else runs.push({font,text:segment});
 }
 return runs;
}
function selectFont(pdf:PDFKit.PDFDocument,name:FontName){
 let bytes=openedFonts.get(name);
 if(!bytes){
  bytes=readFileSync(requireFont.resolve(fontPaths[name]));
  openedFonts.set(name,bytes);
 }
 pdf.registerFont(name,bytes).font(name);
}

function center(pdf:PDFKit.PDFDocument,text:string,y:number,maxSize:number,available=660){
 const runs=fontRuns(displayText(text));
 pdf.fontSize(maxSize);
 function widths(){return runs.map(run=>{selectFont(pdf,run.font);return pdf.widthOfString(run.text);});}
 let measurements=widths();
 const total=measurements.reduce((sum,width)=>sum+width,0);
 if(total>available){pdf.fontSize(maxSize*available/total);measurements=widths();}
 let x=(pdf.page.width-measurements.reduce((sum,width)=>sum+width,0))/2;
 runs.forEach((run,index)=>{
  selectFont(pdf,run.font);
  pdf.text(run.text,x,y,{lineBreak:false});
  x+=measurements[index];
 });
}

export function createCourseCertificatePdf(record:Certificate):Promise<Buffer>{
 return new Promise((resolve,reject)=>{
  const pdf=new PDFDocument({size:'A4',layout:'landscape',margin:0,
   info:{Title:'SΣB Academy Course Completion Certificate',Author:'SΣB Academy'}});
  const chunks:Buffer[]=[];
  pdf.on('data',(chunk:Buffer)=>chunks.push(chunk));
  pdf.once('error',reject);
  pdf.once('end',()=>resolve(Buffer.concat(chunks)));
  const {width,height}=pdf.page;
  pdf.rect(0,0,width,height).fill('#fcfaf4');
  pdf.rect(28,28,width-56,height-56).lineWidth(2).stroke('#29494a');
  pdf.rect(36,36,width-72,height-72).lineWidth(0.7).stroke('#ad8650');

  pdf.fillColor('#29494a');
  center(pdf,'SΣB ACADEMY',76,21);
  center(pdf,'Certificate of Course Completion',126,34);
  pdf.moveTo(width/2-65,180).lineTo(width/2+65,180).lineWidth(1).stroke('#ad8650');
  pdf.fillColor('#364c4e');
  center(pdf,'This certifies that',207,15);
  pdf.fillColor('#182f30');
  center(pdf,record.student,241,38);
  pdf.fillColor('#364c4e');
  center(pdf,'has completed the SΣB Academy course',311,15);
  pdf.fillColor('#182f30');
  center(pdf,record.course,346,29);

  const completed=new Intl.DateTimeFormat('en-IN',{dateStyle:'long',timeZone:'UTC'})
   .format(new Date(record.completed+'T00:00:00Z'));
  pdf.fillColor('#364c4e');
  center(pdf,'Completion date · '+completed,410,15);
  center(pdf,'Authorized issuer · '+record.issuer,447,16);
  center(pdf,record.issuerRole==='super_admin'?'Super Admin, SΣB Academy':'Educator, SΣB Academy',474,12);
  center(pdf,'Certificate ID · '+record.id,520,11);
  pdf.end();
 });
}
