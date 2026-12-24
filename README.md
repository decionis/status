# Decionis service status

[status.decionis.com](https://status.decionis.com) shows current checks and operator incident updates. HetrixTools probes six production URLs every minute from New York, Amsterdam and Singapore. Two probes cover policy distribution. GitHub Pages serves the status page independently of Decionis production.

The publishing workflow is scheduled every five minutes. If GitHub delays the schedule, a seven-minute GitHub environment timer starts a refresh using a short-lived repository token. Every newer publication replaces the previous timer. Each publication writes the same snapshot to the HTML and the public feed, including incident updates, component states, UTC check times and expiries. Without JavaScript, the page shows the last publication with those timestamps. With JavaScript, the page fetches newer snapshots and marks each reading unavailable at its 15-minute expiry, even if a refresh fails. A service disruption requires all configured locations to fail for two consecutive minutes. Monitor identifiers, contact lists and uptime percentages stay private.

## Operators

For a confirmed incident or scheduled maintenance, update `src/Incidents.json` on the default branch. Each entry has `components` (component IDs from `src/Components.json`), `state` (Investigating, Identified, Monitoring or Maintenance), `message` (a short customer-facing update), and `updatedAt` (UTC ISO 8601). Remove the entry after recovery. A push to main publishes the update. If needed, dispatch **Publish status** from Actions.

The repository Actions secret `HETRIXTOOLS_MONITOR_TOKEN` needs only the v3 GET Uptime Monitors operation and the six named assets. Keep individual report sharing off. For changes to the component list, copy the public names, descriptions and probe definitions from the Decionis `status/components.json` registry. Run `node --test` before publishing.

GitHub can disable scheduled workflows after 60 days of repository inactivity. Verify scheduling during the monthly operator check. HetrixTools Free requires an operator sign-in at least once every 90 days.

The `refresh` job in **Publish status** runs after the site deploys. The public repository environment `status-refresh-delay` must have a seven-minute wait timer. To pause automatic publication, disable **Publish status**.
