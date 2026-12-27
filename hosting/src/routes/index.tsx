import { createFileRoute } from '@tanstack/react-router';
export const Route = createFileRoute('/')({
  head: () => ({ links: [{ rel: 'canonical', href: 'https://patchpilot-workbench.higgsfield.app' }] }),
  component: Workbench,
});
function Workbench() {
  // One native scroll container keeps the walkthrough and editor in sync.
  return <main style={{ position: 'fixed', inset: 0, maxWidth: 'none', padding: 0, background: '#14111b' }}>
    <iframe title="PatchPilot code workbench" src="/lab/audit.html"
      style={{ display: 'block', width: '100%', height: '100%', border: 0 }}
      sandbox="allow-scripts allow-same-origin allow-downloads" allow="clipboard-write" />
    <noscript>Enable JavaScript for code checks and optional AI review.</noscript>
  </main>;
}
