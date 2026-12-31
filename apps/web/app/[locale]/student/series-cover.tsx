import type {Series} from '../../../lib/v1/student';
import './series-cover.css';

type Cover = Pick<Series,'title'|'access_type'|'category_name'> & {thumbnailPreview?:string};

export default function SeriesCover({series,caption}:{series:Cover;caption:string}){
 const paid=series.access_type==='paid';
 return <div className={series.thumbnailPreview?'sb-cover sb-cover-custom':'sb-cover'} data-paid={paid}>
  {series.thumbnailPreview?<img src={series.thumbnailPreview} alt="" />:
  <svg viewBox="0 0 142 130" aria-hidden="true" fill="none">
   <g stroke="white" opacity=".4" strokeWidth="1.2">
    <path d="M12 85H137M73 5V123M132 80l5 5-5 5M68 10l5-5 5 5"/>
    <circle cx="73" cy="63" r="47" strokeDasharray="4 4"/>
   </g>
   {paid?<g stroke="#ffde89" strokeWidth="2.5">
    <path d="M23 100L77 13L121 100Z" fill="#ffde891a"/>
    <path d="M77 13V100M77 90H87V100" strokeDasharray="4 2"/>
    <circle cx="77" cy="13" r="4" fill="#fff"/>
   </g>:<g stroke="#8ff5df" strokeWidth="3">
    <path d="M17 10Q73 206 129 10"/>
    <circle cx="73" cy="108" r="4" fill="white"/>
   </g>}
  </svg>}
  <div><span>SΣB ACADEMY</span><h2>{series.title}</h2><span>{series.category_name} · {caption}</span></div>
 </div>;
}
