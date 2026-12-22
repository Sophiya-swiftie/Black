# LifeLine Net

**IGNITE 2026 · Problem statement 8**
Autonomous Internet Outage Survival and Network Intelligence Simulator

[Open the campus simulator](https://sophiya-swiftie.github.io/Black/) · [Open the global simulator](https://sophiya-swiftie.github.io/Black/?globe)

LifeLine Net tests the network you draw. It never connects to campus equipment.

## Show the failure in one minute

1. Choose **Edit network → Reload campus** for a fresh demonstration.
2. Open **Health check**. The Exam Hall has a single route through Block A.
3. Choose **Test worst cut**. Online exams lose 60 Mbps. Select the service to inspect the reason.
4. Open **Health check → Apply fix & replay**. Watch the same failure with a direct backup to the Server Room. Exams retain 60 Mbps at 6 ms.
5. Choose **Restore** and let a judge cut a cable or fail a router. Restore repairs connections while keeping the design and demand.
6. Reload campus, turn **Cascade** on and select **Guest Wi-Fi → Surge ×3** to see three overload trips. Scrub the timeline to inspect each step.

## Build a network

Use **Edit network → Start empty**, add buildings, then cables and services. Pick a service to adjust priority and demand. Cable percentages on the map show utilization. In the cable controls, percentages set remaining capacity. **History** stores the last 100 simulation frames in this browser. Editing an earlier frame replaces later frames. Use invented names and values only.

## What the numbers mean

- Bidirectional links share one bandwidth budget. LifeLine allocates emergency, essential and normal traffic in order, breaking ties by creation order. Each flow takes the lowest-delay path with room for the request, or accepts partial bandwidth on the fastest available route. Ordinary routing uses creation order and the fastest path with any free bandwidth.
- Delay sums configured one-way milliseconds. Mean delay excludes offline flows. One simulation step equals one second. The timeline measures outages in steps, independent of playback speed. These are model values, not observations of real hardware.
- In cascade mode, the first cable with more requested traffic than capacity trips each step. With cascade off, excess demand is throttled. The campus model uses one path per flow. The separate global view retains BLACKOUT's multipath model, ten scenarios and scenario sharing.
- Health check starts from restored links and routers. It ranks all single and double cuts by lost Mbps, comparing emergency first, then essential, then normal. It tries every missing direct connection at 100 Mbps and 6 ms, minimizing summed loss across single cuts including the proposed connection. It skips candidates that worsen intact routing. This heuristic ignores construction cost and physical feasibility.
- Compare uses the same 100 seeded pairs of distinct cable cuts for both algorithms. On the original campus with seed 42, mean emergency shortfall is 15.30 Mbps with priority versus 42.95 Mbps with ordinary routing. Normal shortfall increases from 7.45 to 35.35 Mbps. Both analyses exclude cascade trips.
- This prototype targets small, synthetic networks. It has not been validated against a live deployment.

## Global network

Open **Global view** for 44 synthetic sites and 90 routes across nine regions. Drag to rotate and scroll or pinch to zoom. Select **Explore** and search for Nairobi, Kolkata or another city to inspect local connections. Take a site offline, send a traffic surge through a route, or start a scenario. **Activity** shows the affected regions and events as the simulation runs. **Settings** contains layer filters, motion preferences and a link to the separate advanced console.

The added links change how failures propagate. Replaying older shared scenarios on this topology may give different results. Regional links and demand values are illustrative. Geographic labels are approximate.

## Run locally

Use Node 22.12+ and npm.

```sh
npm ci
npm run dev
```

Run `npm test`, `npm run lint` and `npm run build` for checks. Install Chromium with `npx playwright install chromium` and run `npm run test:e2e -- life.spec.ts` for campus browser tests or `npm run test:e2e` for both views. GitHub Actions publishes the static build from main.

## Credits

Includes [BLACKOUT](https://github.com/MadB0i/BLACKOUT), © 2026 Rupjyoti Talukdar, under the [MIT license](LICENSE). [Original project documentation](BLACKOUT.md).

## Try the global cable demo

Open **Global view → Cut cable**. New York loses its direct 62 ms connection to Dublin. The two surviving paths carry 60% through Ashburn (66 ms) and 40% through London (75 ms). Select **Repair cable** to return to the original route. The global model counts baseline demand once per interrupted link, regardless of the number of backup hops. A site outage prevents delivery of traffic terminating there. Surges stress links but are excluded from the baseline delivery percentage. [Imagery and model notes](docs/DATA_SOURCES.md).
