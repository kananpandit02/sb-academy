import 'server-only';
import {advancedExamEnabled} from './advanced-exam-release-gate';
export function advancedGradingEnabled(){return advancedExamEnabled()&&(process.env.NODE_ENV==='production'?process.env.ADVANCED_GRADING_ENABLED==='true':process.env.ADVANCED_GRADING_PILOT==='true');}
