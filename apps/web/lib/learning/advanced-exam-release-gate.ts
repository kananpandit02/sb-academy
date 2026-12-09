import 'server-only';
import {advancedQuestionEnabled} from './advanced-question-release-gate';
import {testSeriesEnabled} from './test-series-release-gate';
export function advancedExamEnabled(){return advancedQuestionEnabled()&&testSeriesEnabled()&&(process.env.NODE_ENV==='production'?process.env.ADVANCED_EXAM_ENABLED==='true':process.env.ADVANCED_EXAM_PILOT==='true');}
export function advancedStudentExamEnabled(){return advancedExamEnabled()&&(process.env.NODE_ENV==='production'?process.env.ADVANCED_STUDENT_EXAM_ENABLED==='true':process.env.ADVANCED_STUDENT_EXAM_PILOT==='true');}
