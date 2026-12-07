export type MilestoneId='first_result'|'five_results'|'ten_results'|'strong_result';
// Informational learning milestones only, not certificates or official academic awards.
export function earnedMilestones(completed:number,bestPercentage:number|null):MilestoneId[]{
 const earned:MilestoneId[]=[];
 if(!Number.isSafeInteger(completed)||completed<1)return earned;
 earned.push('first_result');
 if(completed>=5)earned.push('five_results');
 if(completed>=10)earned.push('ten_results');
 if(bestPercentage!==null&&Number.isFinite(bestPercentage)&&bestPercentage>=90&&bestPercentage<=100)earned.push('strong_result');
 return earned;
}
