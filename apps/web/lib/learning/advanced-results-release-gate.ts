import 'server-only';
import {advancedGradingEnabled} from './advanced-grading-release-gate';
import {advancedStudentExamEnabled} from './advanced-exam-release-gate';
export function advancedResultsEnabled(){return advancedGradingEnabled()&&advancedStudentExamEnabled()&&(process.env.NODE_ENV==='production'?process.env.ADVANCED_RESULTS_ENABLED==='true':process.env.ADVANCED_RESULTS_PILOT==='true');}
export function advancedRankingsEnabled(){return advancedResultsEnabled()&&(process.env.NODE_ENV==='production'?process.env.ADVANCED_RANKINGS_ENABLED==='true':process.env.ADVANCED_RANKINGS_PILOT==='true');}
