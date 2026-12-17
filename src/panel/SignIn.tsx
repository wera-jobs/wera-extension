import { useEffect, useState, type FormEvent } from 'react';
import { rpc } from '../shared/rpc';
import { describeError } from '../shared/errors';
import { Button, Field, INPUT, Notice } from './ui';
import { LogoMark } from './Logo';

export { DEFAULT_SERVER } from '../shared/storage';
import { DEFAULT_SERVER, normalizeServer } from '../shared/storage';

/** Connects this browser to the user's Wera (the background signs in and keeps the key). */
export function SignIn({ onSignedIn, forJob }: { onSignedIn: () => void; forJob?: boolean }) {
  const [server, setServer] = useState(DEFAULT_SERVER);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  // Almost everyone uses wera-jobs.com: another server is one click away, not a field to read past.
  const [otherServer, setOtherServer] = useState(false);
  const [withPassword, setWithPassword] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await rpc({ type: 'wera:sign-in', server, email, password });
      onSignedIn();
    } catch (err) {
      setError(describeError(err, "Couldn't connect to Wera"));
    } finally {
      setBusy(false);
    }
  };

  // The typed address read as the password form reads it: "example.com" is https://example.com (#400).
  const typed = otherServer ? normalizeServer(server) : DEFAULT_SERVER;
  const site = typed ?? DEFAULT_SERVER;
  // Only a server that can send email can reset a password (#398).
  const [mailAt, setMailAt] = useState('');
  const mail = mailAt === site;
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      void rpc<{ mail_enabled: boolean }>({ type: 'wera:auth-config', server: site }).then((c) => live && setMailAt(c.mail_enabled ? site : '')).catch(() => {});
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [site]);
  return (
    <div className={forJob ? 'space-y-3.5 rounded-card border border-border bg-surface p-3.5' : 'space-y-4 px-1 py-2'}>
      {forJob ? (
        // Under the job this page holds: say what signing in adds to it.
        <div className="space-y-1">
          <h2 className="text-sm font-semibold tracking-tight">Sign in to see your fit and autofill</h2>
          <p className="text-xs text-muted">Wera scores this job against your resume, fills the application and keeps your tracker current. You review and submit.</p>
        </div>
      ) : (
        <div className="space-y-1.5 text-center">
          <span className="mx-auto grid size-11 place-items-center rounded-2xl bg-accent/10"><LogoMark size={26} /></span>
          <h2 className="text-[15px] font-semibold tracking-tight">Sign in to Wera</h2>
          <p className="text-xs text-muted">See your fit on every job, autofill applications and keep your tracker current. You review and submit.</p>
        </div>
      )}
      {otherServer && (
        <Field label="Wera address">
          <input className={INPUT} value={server} onChange={(e) => setServer(e.target.value)} required autoFocus aria-invalid={!typed} />
        </Field>
      )}
      {otherServer && !typed && server.trim() !== '' && (
        <p className="text-[11px] text-bad">That isn't a web address. Enter your Wera's address, for example wera.example.com.</p>
      )}
      {/* The easy way: the dashboard, where the person may already be signed in, connects this browser. */}
      <a href={`${site}/connect-extension`} target="_blank" rel="noreferrer"
        onClick={() => { if (site !== DEFAULT_SERVER) void rpc({ type: 'wera:pending-server', server: site }).catch(() => {}); }}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2.5 text-sm font-semibold text-bg hover:bg-accent/85">
        Connect with Wera
      </a>
      <p className="text-center text-[11px] text-faint">Opens Wera in a new tab. Sign in or create an account there, then come back here.</p>
      {!withPassword ? (
        <button type="button" onClick={() => setWithPassword(true)} className="mx-auto block text-[11px] text-muted underline-offset-2 hover:text-text hover:underline">
          Or sign in here with your password
        </button>
      ) : (
      <form onSubmit={(e) => void submit(e)} className="space-y-3">
        <Field label="Email">
          <input className={INPUT} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </Field>
        <Field label="Password">
          <input className={INPUT} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        </Field>
        {error && <Notice tone="bad">{error}</Notice>}
        <Button type="submit" variant="secondary" busy={busy} className="w-full py-2.5">Sign in</Button>
      </form>
      )}
      <div className="flex items-center justify-between text-[11px]">
        {mail ? <a href={`${site}/forgot-password`} target="_blank" rel="noreferrer" className="text-muted hover:text-text hover:underline">Forgot password?</a> : <span />}
        <a href={`${site}/signup`} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">Create an account</a>
      </div>
      <p className="border-t border-border pt-3 text-[11px] text-faint">
        This browser gets its own key; disconnect it any time in Wera's Settings.{' '}
        {!otherServer && <button type="button" className="text-muted underline-offset-2 hover:text-text hover:underline" onClick={() => setOtherServer(true)}>Use another Wera server</button>}
      </p>
    </div>
  );
}
