export type AssignmentMetricRow={student_id:string;marks:number|null};
export function assignmentAnalytics(rows:readonly AssignmentMetricRow[],maximum:number){
 if(!Number.isSafeInteger(maximum)||maximum<1||maximum>1000)throw new Error('Invalid maximum');
 const seen=new Set<string>();let graded=0,sum=0,highest:number|null=null,lowest:number|null=null;
 for(const row of rows){
 if(!row.student_id||seen.has(row.student_id))throw new Error('Duplicate or invalid submission');
 seen.add(row.student_id);
 if(row.marks===null)continue;
 if(!Number.isSafeInteger(row.marks)||row.marks<0||row.marks>maximum)throw new Error('Invalid published marks');
 graded++;sum+=row.marks;highest=highest===null?row.marks:Math.max(highest,row.marks);lowest=lowest===null?row.marks:Math.min(lowest,row.marks);
 }
 return {submitted:seen.size,published:graded,pending:seen.size-graded,average:graded?sum/graded:null,averagePercent:graded?100*sum/(graded*maximum):null,highest,lowest};
}
