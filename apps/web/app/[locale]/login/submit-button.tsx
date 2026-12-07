'use client';
import {useFormStatus} from 'react-dom';
import type {ReactNode} from 'react';
export default function SubmitButton({children,pending}:{children:ReactNode;pending:string}){const status=useFormStatus();return <button type="submit" className="button" disabled={status.pending} aria-busy={status.pending}>{status.pending?pending:children}</button>;}
