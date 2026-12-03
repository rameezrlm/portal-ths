import React, { useEffect, useState } from 'react';
import { LockKeyhole, LockOpen, Sparkles } from 'lucide-react';

type Props = { locked: boolean; message: string; onChange: (locked: boolean, message: string) => Promise<void> };

export const TeacherPortalLock: React.FC<Props> = ({ locked, message, onChange }) => {
  const [draft, setDraft] = useState(message);
  const [busy, setBusy] = useState(false);
  useEffect(() => setDraft(message), [message]);
  const toggle = async () => {
    setBusy(true);
    try { await onChange(!locked, draft.trim()); } finally { setBusy(false); }
  };
  return <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
    <div className="flex items-start gap-3"><span className={`rounded-xl p-2.5 ${locked ? 'bg-amber-100 text-amber-800' : 'bg-emerald-50 text-emerald-700'}`}><LockKeyhole className="h-5 w-5" /></span><div><h2 className="text-sm font-bold text-slate-900">Student portal {locked ? 'locked' : 'open'}</h2><p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-500">{locked ? 'Students in this course see your message and a fun game until you unlock it.' : 'Temporarily pause student access to this course and show a friendly notice.'}</p><label className="mt-2 block text-xs font-semibold text-slate-700">Message for students<input maxLength={180} value={draft} onChange={event => setDraft(event.target.value)} placeholder="We’ll be back shortly. Enjoy a quick brain break!" className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-normal sm:w-96" /></label></div></div>
    <button type="button" disabled={busy} onClick={() => void toggle()} className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-sm transition disabled:opacity-50 ${locked ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-slate-900 hover:bg-slate-800'}`}>{locked ? <LockOpen className="h-4 w-4" /> : <LockKeyhole className="h-4 w-4" />}{busy ? 'Saving…' : locked ? 'Unlock portal' : 'Lock student portal'}<Sparkles className="h-4 w-4" /></button>
  </section>;
};
