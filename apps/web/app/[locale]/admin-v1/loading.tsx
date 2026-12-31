export default function AdminV1Loading() {
  return (
    <main
      id="main"
      style={{
        minHeight: '100dvh',
        display: 'grid',
        placeItems: 'center',
        background:
          'radial-gradient(ellipse at 20% 25%, rgba(62, 46, 148, 0.35), transparent 55%), #070b1a',
        color: '#e8eefc',
        padding: 24,
      }}
    >
      <div
        style={{
          display: 'grid',
          justifyItems: 'center',
          gap: 14,
          padding: '28px 34px',
          borderRadius: 22,
          background: 'rgba(18, 28, 56, 0.85)',
          border: '1px solid rgba(196, 181, 253, 0.24)',
          boxShadow: '0 20px 60px rgba(0,0,0,0.45)',
          textAlign: 'center',
        }}
      >
        <img src="/brand/sb-aurora.svg" alt="" width={48} height={48} />
        <strong style={{ fontSize: 16, letterSpacing: '-0.01em' }}>
          Opening Admin Control Center…
        </strong>
        <span style={{ fontSize: 13, color: '#9fb0d3' }}>
          Syncing tests, students, and analytics
        </span>
      </div>
    </main>
  );
}
