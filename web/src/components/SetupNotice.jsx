export default function SetupNotice({ missing }) {
  return (
    <main className="wrap notice">
      <p className="eyebrow">Setup needed</p>
      <h1>Firebase is not configured yet</h1>
      <p>
        Copy <code>web/.env.example</code> to <code>web/.env</code> and fill in these values from the Firebase Console
        (Project settings, then Your apps, then Web app), then restart <code>npm run dev</code>.
      </p>
      <ul className="plain">
        {missing.map((key) => (
          <li key={key}><code>{key}</code></li>
        ))}
      </ul>
    </main>
  );
}
