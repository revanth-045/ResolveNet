// Serve the unbundled modules directly. Invoice browsing works even if chat fails.
window.loadPurchases = () => import('/site-actions.js')
window.loadAssistant = () => import('/runtime/index.js')
window.loadHandoff = () => import('/warranty-demo.js')
