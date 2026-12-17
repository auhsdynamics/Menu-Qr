import { Brand } from '../components/ui';

export default function SetupNeeded() {
  const steps = [
    'Create a project at console.firebase.google.com',
    'Add a Web app and copy its config values',
    'Enable Authentication (Email/Password) and create a Firestore database',
    'Copy .env.example to .env, set VITE_BACKEND=firebase and paste the values, then restart npm run dev',
    'Publish firestore.rules in the Firestore Rules tab',
  ];
  return (
    <div className="grid min-h-screen place-items-center bg-ink p-6">
      <div className="w-full max-w-lg rounded-2xl bg-white p-7 shadow-2xl">
        <Brand name="Menu-QR" />
        <h1 className="mt-6 font-display text-2xl font-extrabold">Connect Firebase to start</h1>
        <p className="mt-2 text-sm text-slate-500">The app is installed, but no Firebase keys were found in your .env file.</p>
        <ol className="mt-5 space-y-3">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-3 text-sm">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand/10 text-xs font-bold text-brand">{i + 1}</span>
              <span className="pt-0.5">{s}</span>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-xs text-slate-400">Full guide is in README.md</p>
      </div>
    </div>
  );
}
