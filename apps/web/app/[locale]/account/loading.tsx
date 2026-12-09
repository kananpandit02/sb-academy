// Neutral route fallback: no identity, role, private records or invented metrics.
export default function Loading(){
 return <main id="main" className="workspace-loading" aria-busy="true"><p role="status" className="sr-only">Loading workspace… · ওয়ার্কস্পেস লোড হচ্ছে… · कार्यक्षेत्र लोड हो रहा है…</p><div className="workspace-loading-layout" aria-hidden="true"><div className="workspace-skeleton workspace-skeleton-side"/><div className="workspace-skeleton-content"><div className="workspace-skeleton workspace-skeleton-hero"/><div className="workspace-skeleton-metrics">{[0,1,2].map(i=><div className="workspace-skeleton" key={i}/>)}</div><div className="workspace-skeleton workspace-skeleton-panel"/><div className="workspace-skeleton workspace-skeleton-panel"/></div></div></main>;
}
