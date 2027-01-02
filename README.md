# ResolveNet

Local Open Agentic Web demo for laptop repairs in Hyderabad.

## Start

Use Python 3.12 with pip. In the project folder run

```sh
sh start.sh
```

Open http://localhost:3000 and keep the terminal running. Stop with Ctrl+C. The release ZIP includes compiled frontends. A source-only checkout also needs Node 22.13 or later and npm. First-time setup downloads dependencies. Ports 3000 through 3006 must be free. No model key is needed for the guided demo.

## Try it

1. Select Covered repair and approve the three-field warranty lookup. Circuit Works lacks the Air 14 part. ByteCare offers a covered repair and ₹199 pickup.
2. Edit the request, select ₹2,000 challenge and turn off backup quotes. Both default centers exceed that budget.
3. Include Metro Fix and compare again. The ₹1,999 total qualifies. Review the slot and approve the fictional bookings. Reload to see the saved receipt.

These examples use the fictional warranty dates for December 2026. Coverage changes after 11 March 2027. Optional AI chat uses the browser runtime's provider settings. No live model is necessary to reproduce the guided path.

## Development

After editing a React site or its public assets, rebuild with `sh scripts/build.sh`. For agent definition changes use `python3 scripts/networks.py` first with the official agentic-web repository alongside ResolveNet. Generated networks and runtimes are included. The generator rewrites the dashboard and provider definitions.

With the native server running and development dependencies installed, use `sh scripts/check.sh`. The tests include simulated network failures and real local reads. The release ZIP excludes databases, browser data, credentials and installed dependencies.

- [Local deployment and design](docs/DEPLOYMENT.md)
- [Demo narration](docs/DEMO.md)
- [Devpost draft](docs/DEVPOST.md)

## Optional AI planning

Open the dashboard on port 3000. Open the chat bubble at bottom right, select the gear and enter a provider key. Simple accessory searches also work without a key. Select **Analyze with AI** on a fictional sample. Review the extracted fields, complete missing information or enter a follow-up such as “Increase my budget to ₹3,000 and prioritize price.” Confirm sharing and select **Find repair options**.

Each analysis or follow-up uses one model request. A comparison can use up to four more. The model receives the text you enter and planning summaries including coverage and quote amounts. Never enter personal information. The coordinator does not add invoice or serial numbers to model prompts. Tool choices are restricted to eligible reads from the configured partners. The app supplies arguments, ranks results and separately asks for booking approval.

If analysis fails, review the fields and proceed in guided mode. If routing fails after consent, the activity log explains why guided reads continued. HTTP 503 indicates service unavailability. Retry later or select an available model. Automated tests use simulated model responses and require no key.

## Tested walkthrough

If a receipt is open, choose **Compare another plan** to preserve it. This preview disables booking. For a new fictional booking use **Start new request** instead. Open Saved bookings on the request form to return to a previous booking, including unverified requests.

With the Google connection configured, choose **Gemini 3.5 Flash-Lite** in Planning model. This changes only the current planning session. Select **Analyze with AI**, then try “Keep my laptop and issue. Change budget to 1500 rupees, choose the cheapest option with afternoon pickup.” Apply the follow-up and review the fields before sharing. On the Air 14 display sample the December 2026 result was ByteCare at ₹199. Expand the activity log to see model dispatches or fallback.

For conditional recovery enter “My Pro 16 screen stopped working, no physical damage. Budget 2k, afternoon pickup.” Select the backup quote checkbox and approve sharing. Standard quotes exceed the limit. Metro Fix is ₹1,999 with pickup. Revising a comparison resets sharing permission. Structured preferences persist during the active request. A page reload restores the saved booking only.

On an interrupted write, verify and resume with the same reference. If pickup explicitly declines after repair confirmation, **Cancel confirmed demo repair** releases the repair before replanning. Unverified pickup requires reconciliation first. There is one courier in this demo.

Run sh scripts/check.sh in a second terminal while the seven sites are running. The official Stage 1 checker is separate. Its local file checks passed, but its browser process exited with SIGABRT on this Mac. The Linux workflow passed the scripted page checks. Public live conformance remains unverified.

## Release verification

GitHub Actions builds the sites, runs the application tests and runs the Cognizant checker against all seven local origins with scripted model responses. The workflow also saves a dashboard screenshot using fictional data. Public URL and live model checks remain separate.

The Render Blueprint in render.yaml targets free demo instances. See [hosting notes](docs/DEPLOYMENT.md) for cold starts and storage limitations.

## Shop accessories

Expand **Shop accessories** on ResolveNet or open Orbit Store on port 3001. Try “add wired earphones under ₹1,000”. Search works without a provider. Ask AI sends the request and matching catalogue entries to the configured provider. Both agents can read stock with website_accessories and suggest a SKU. Only a shopper can approve cart changes or submit the pickup form.

Create a fictional shopping account using a disposable password of at least 10 characters. Sign in separately on each origin with the same username to see the same retailer cart. Refresh after changes in another tab. The sample laptop invoices are independent of shopping accounts.

The retailer owns inventory, carts and pickup receipts. Sessions last two hours. Prices and stock are checked on the server. The store is a demo with ephemeral SQLite storage, five units per item per cart, and no payment or physical fulfillment. Do not use real personal details. For deployment set RESOLVE_ORIGINS with the dashboard first, retailer second. Deploy both services together.
