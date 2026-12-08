export function validManualGrade(value:unknown,maximum:unknown,feedback:unknown):boolean{
 return typeof value==='number'&&Number.isFinite(value)&&typeof maximum==='number'&&Number.isFinite(maximum)&&maximum>=0.01&&maximum<=100&&value>=0&&value<=maximum&&Math.abs(value*100-Math.round(value*100))<1e-8&&typeof feedback==='string'&&[...feedback].length<=2000;
}
