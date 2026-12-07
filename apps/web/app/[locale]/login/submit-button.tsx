'use client';
import ActionButton from '../../../components/action-button';
import {useState} from 'react';
import TurnstileWidget,{siteKey} from './turnstile';
import {useFormStatus} from 'react-dom';
import type {ReactNode} from 'react';
export default function SubmitButton({children,pending,locale}:{children:ReactNode;pending:string;locale:'en'|'bn'|'hi'}){const status=useFormStatus();const [token,setToken]=useState('');return <><TurnstileWidget locale={locale} onToken={setToken}/><input type="hidden" name="captchaToken" value={token}/><ActionButton type="submit" disabled={Boolean(siteKey&&!token)} busy={status.pending} pendingLabel={pending}>{children}</ActionButton></>;}
