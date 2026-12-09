import type {ReactNode} from 'react';
export default function PublicPage({label,title,children}:{label:string;title:string;children:ReactNode}){
return <main id="main" tabIndex={-1} className="public-page"><section className="page-banner"><p className="eyebrow">{label}</p><h1>{title}</h1></section><section className="page-content">{children}</section></main>;
}
