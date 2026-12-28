export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startBackgroundEngine } = await import('./lib/engine');
    startBackgroundEngine();
  }
}
