'use client';
import {useState} from 'react';
import TurnstileWidget,{siteKey} from './turnstile';
import {useFormStatus} from 'react-dom';
import type {ReactNode} from 'react';
export default function SubmitButton({children,pending,locale}:{children:ReactNode;pending:string;locale:'en'|'bn'|'hi'}){const status=useFormStatus();const [token,setToken]=useState('');return <><TurnstileWidget locale={locale} onToken={setToken}/><input type="hidden" name="captchaToken" value={token}/><button type="submit" className="button" disabled={status.pending||Boolean(siteKey&&!token)} aria-busy={status.pending}>{status.pending?pending:children}</button></>;}
