export async function checkApi() {
  try {
    const response = await fetch('/health', { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    if (response.ok && (await response.json()).status === 'ok') return { status: 'Connected' }
  } catch {
    // A timeout or invalid response cannot verify availability.
  }
  return { status: 'Unavailable' }
}

export function registerActions(actions) {
  actions.register({
    name: 'check_api',
    description: 'Check whether the ResolveNet repair API responds to a health check.',
    effect: 'read',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    execute: checkApi,
  })
}
