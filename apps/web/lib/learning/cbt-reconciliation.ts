// Pure reconciliation: only accept the acknowledged baseline or the exact pending write.
export type CbtAnswer=null|string|number|boolean|(number|null)[];
export type CbtAnswers=Record<string,CbtAnswer>;
export const sameAnswer=(a:CbtAnswer|undefined,b:CbtAnswer|undefined)=>JSON.stringify(a??null)===JSON.stringify(b??null);
export function sameAnswers(a:CbtAnswers,b:CbtAnswers):boolean{
 return Object.keys({...a,...b}).every(k=>sameAnswer(a[k],b[k]));
}
export function reconcileCbtAnswers(baseline:CbtAnswers,revision:number,pending:CbtAnswers|null,remote:CbtAnswers,remoteRevision:number):'baseline'|'acknowledged'|'conflict'{
 if(remoteRevision===revision&&sameAnswers(remote,baseline))return 'baseline';
 if(pending&&remoteRevision===revision+1&&sameAnswers(remote,{...baseline,...pending})&&!sameAnswers(baseline,remote))return 'acknowledged';
 return 'conflict';
}
