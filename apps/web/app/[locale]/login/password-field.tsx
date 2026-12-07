'use client';
import {useState} from 'react';
export default function PasswordField({label,show,hide}:{label:string;show:string;hide:string}){
 const [visible,setVisible]=useState(false);
 return <div className="password-field"><label>{label}<input name="password" type={visible?'text':'password'} autoComplete="current-password" required maxLength={1024}/></label><button type="button" className="password-toggle" aria-pressed={visible} onClick={()=>setVisible(v=>!v)}>{visible?hide:show}</button></div>;
}
