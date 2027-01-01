# Local release

The included build targets localhost. Use the same host spelling on every site. The host and port are part of the peer consent and origin policy.

| Site | Address |
| --- | --- |
| ResolveNet | http://localhost:3000 |
| Orbit Store | http://localhost:3001 |
| Orbit Care | http://localhost:3002 |
| Circuit Works | http://localhost:3003 |
| ByteCare | http://localhost:3004 |
| Swift Pickup | http://localhost:3005 |
| Metro Fix | http://localhost:3006 |

## Container option

Stop the native server before running Docker. With Docker Desktop running, use Docker Compose from the project root.

```sh
docker compose up --build
docker compose down
```

The ports bind to local loopback. The demo-data volume keeps fictional reservations. No external LLM credentials are required. Set keys only through the optional model UI and never ship them in the bundle.

## Architecture

The local launcher starts seven separate ASGI processes. Three serve compiled React apps and four serve the provider template. The retailer and manufacturer have separate SQLite databases. Each booking service uses a separate SQLite file and serializes stock and slot updates with BEGIN IMMEDIATE. The dashboard has no direct database access.

The browser loads the manifest and network for a configured partner. The guided adapter runs a separate bounded network turn per request. Quote requests run concurrently. Only the approved payload goes to the bridge. After approval the dashboard uses provider reservation APIs directly. A locally stored reference is written before each request. A GET by that reference verifies each write. If the repair succeeds and pickup fails, the repair remains reserved. Resume checks the original reference. A rejected quote requires a new review.

## Adding another trusted repair site

Publish the same quote action and /api/bookings contract as the sample provider, including its single-reference GET. Set its bridge caller policy to the dashboard origin. Add its network name, port, display name, repair role and optional flag in sites/resolvenet/public/directory.js. Run the generator and rebuild. An external compatible service can run independently. The included launcher starts the seven built-in sites only.

## Boundaries

Local demo data only. No user authentication, actual payment, general cancellation, live courier dispatch or verified commercial warranty. The guided parser supports the listed laptops, issue categories, preference and INR budget. Structured fields are authoritative. Session recovery uses browser storage, so use one tab per case. Prices and warranty flags are demonstration inputs, not financial controls.

Public hosting would require HTTPS origins throughout network generation, site action policies, booking CORS and runtime links, plus authenticated accounts, server-side entitlement checks, signed quotes, authorization, rate limiting and tested data retention. Keep the demo private until those decisions are made. The optional official checker needs Chrome and the adjacent Cognizant agentic-web checkout.

```sh
node ../agentic-web/conformance/check_site.mjs http://localhost:3000/ --local-site --scripted-only
```

The runtime and templates come from cognizant-ai-labs/agentic-web commit 183e406. Original runtime notices are included in each runtime folder. The bundled third-party license applies to those materials.

## Model access

The browser runtime supplies the configured model to the optional coordinator. Analysis and follow-ups require JSON responses. Routing requires function calls. Only the selected read tools can run. The deterministic peer adapter handles each request. No provider credentials belong in deployment files. Test the live connection separately from scripts/check.sh.

## Adding a trusted optional repair provider locally

Publish the new local origin in allowed_peers and link its network from repair_assistant.tools in the dashboard network JSON. Set the matching link_labels value to "repair: Other Shop" for a URL such as http://localhost:3021/other_shop. Keep the source network in sync before regeneration. The directory reads these two dashboard files at startup. A unique port, lowercase identifier, matching manifest network, quote action and website_quote toolbox are required. A visitor must opt in before the dashboard probes this provider. The provider must implement the same quote, booking, lookup and partial cancellation contract and browser bridge as the sample repair sites. This is local trusted discovery, with no public registry crawling.

## HTTPS service configuration

Build the Dockerfile once and run it as seven separate web services. Set RESOLVE_SITE to one of resolvenet, retailer, manufacturer, east, west, courier, central. Set RESOLVE_ORIGINS on every service to the same comma-separated list of seven HTTPS origins in exactly that order, without paths or trailing slashes. The host supplies PORT. The process rewrites the compiled site, network links, bridge callers and browser endpoints into a temporary tree. Original files remain unchanged. Local-only additional directory entries require independent HTTPS onboarding.

Use a single instance per site with writable storage at /app/backend/data. Ephemeral hosts reset fictional records when restarted. Use demo data only. Keep credentials out of images, source files and build logs. The optional model connection belongs to the visitor. Test provider discovery and receipt verification across the deployed origins.

## Render free demo

The root render.yaml defines seven free Docker web services with automatic redeployment disabled. Before launch, compare the assigned public hostnames to RESOLVE_ORIGINS. If Render adds a suffix, update the list consistently across all services before testing. Each service uses an ephemeral local database. Reservations can disappear on sleep or restart. The seven sites share the workspace's free hours. Never select a paid plan for this demo.

Verify all seven manifests are reachable over HTTPS, then repeat the guided budget and backup tests. Check the dashboard's full agent log for a successful retailer, manufacturer, quote and pickup response. Verify two fictional confirmations. A local receipt after restart is historical and does not guarantee the provider still has a record.

## Vercel and hosted PostgreSQL

Import the repo on Hobby with the repository root and Other preset. Use the checked-in vercel.json. Set DATABASE_URL as a secret for Production using a dedicated, empty PostgreSQL database with TLS and schema creation permission. Do not expose this in frontend variables. Keep preview builds separate from production data. Only purchases and warranties are immutable fixtures. The other five stores use independent PostgreSQL schemas in the same database.

Attach the seven production aliases listed in scripts/vercel_sites.py to the same project. The default project name is rn045-resolvenet-a71c. All seven hosts must match exactly. If an alias is unavailable, update the hostname map, set RESOLVE_ORIGINS to the corresponding seven comma-separated HTTPS URLs in service order and regenerate routing with python3 scripts/vercel_sites.py --configure. Check /agent-manifest.json and /health for each host, then test comparison, shopping and authentication on the public deployment. Keep Render available until all checks pass. Render demo accounts and orders are not automatically copied.
