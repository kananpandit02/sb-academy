export default function Loading(){
 return <main className="sb-loading" role="status" aria-live="polite" style={{position:'fixed',inset:0,zIndex:9999,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:16,padding:'2rem 1rem',background:'var(--bg, #070b1a)',color:'var(--text, #f8fafc)'}}>
  <style>{`@keyframes sb-ring-spin{to{transform:rotate(360deg)}}@keyframes sb-pulse{0%,100%{transform:scale(0.96);opacity:0.92}50%{transform:scale(1.04);opacity:1}}`}</style>
  <div style={{position:'relative',width:92,height:92,display:'grid',placeItems:'center'}}>
   <div style={{position:'absolute',inset:0,borderRadius:'9999px',border:'3.5px solid rgba(139,92,246,0.22)',borderTopColor:'#38BDF8',borderRightColor:'#EC4899',animation:'sb-ring-spin 1.1s linear infinite'}}/>
   <img src="/brand/sb-aurora.svg" alt="SΣB Academy" width={58} height={58} style={{animation:'sb-pulse 1.5s ease-in-out infinite'}}/>
  </div>
  <div style={{textAlign:'center',display:'grid',gap:4}}>
   <strong style={{fontSize:'1rem',letterSpacing:'0.01em'}}>SΣB Academy</strong>
   <span style={{fontSize:'0.85rem',opacity:0.72}}>Loading your workspace…</span>
  </div>
 </main>;
}
