'use client';
import {useState,useRef} from 'react';
import {loadAdvancedSeriesPerformance} from './advanced-result-actions';
export default function AdvancedSeriesPerformance({series}:{series:string}){
 const [data,setData]=useState<Awaited<ReturnType<typeof loadAdvancedSeriesPerformance>>>(null),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false);const lock=useRef(false);
 async function load(){if(lock.current)return;lock.current=true;setBusy(true);try{setData(await loadAdvancedSeriesPerformance(series));setLoaded(true);}finally{lock.current=false;setBusy(false);}}
 return <section className="excellence-result"><h4>Advanced test series performance</h4><button type="button" disabled={busy} onClick={()=>void load()}>Load series progress</button>{loaded&&!data&&<p role="status">Series progress unavailable.</p>}{data&&<div><p>Submitted: {data.submitted} / {data.tests}</p><progress value={data.submitted} max={Math.max(1,data.tests)}/><p>Released results: {data.released}</p><p>Marks: {data.earned} / {data.maximum}</p><p>Weighted score: {data.maximum>0?(100*data.earned/data.maximum).toFixed(2)+'%':'Not yet available'}</p></div>}</section>;
}
