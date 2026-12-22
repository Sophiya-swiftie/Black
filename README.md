# BLANKIN

## Connected HTTP routers

Run `npm ci` once with Node 24, then `npm run lab`. Open [Connected routers](http://127.0.0.1:4178/?lab&mesh). The [public preview](https://sophiya-swiftie.github.io/Black/?lab&mesh) calculates paths locally. Live requests require the local lab.

The **Hands-on lab** previews one batch. Click any link to block or restore it, choose **Stop A** to schedule a temporary process outage, or select a route to highlight its hops. Each click on **Send live requests** runs four batches with the displayed settings. The dashboard keeps the two latest runs in the current view. Expand the log to inspect request IDs, process IDs and times or download the comparison.

For a priority experiment, select **Stop A**, set 20 requests and keep B and C at five slots each. Run once with **Normal first**, then repeat with **Emergency first**. Compare how many emergency reads reached a server at the same total throughput. The two local reads always go first.

For the original four phases, choose **Guided test → Run connected test**. The isolation and connected tests share A, B and C. Only one can run at a time. Restart an older lab once to load the new forwarding code.

Each phase has 16 batches of 12 scheduled reads. B and C each reserve one local read. Two emergency and two essential reads require specific destinations. Six normal reads can use any replica. The gateway searches shortest available routes, breaks ties using spare capacity and reserves one slot at every hop before forwarding. A slot is a configured admission limit per batch. It does not measure physical bandwidth.

1. **Connected** sends traffic via A. Requests for B or C use direct links.
2. **A–C cut** blocks that hop in both directions. After an HTTP 503 probe, requests for C pass through A and B. Try lowering B to three slots to see the cost of a constrained detour.
3. **A stopped** terminates the lab's own A process and checks for connection refusal. The gateway has independent access to B and C. It sends eligible reads directly to those servers and refuses excess work before sending it. The client must be able to reach the gateway independently of A.
4. **Recovered** starts A on the original port and checks that the direct route works again.

Select a completed phase to inspect verified paths. **Download all hop records** includes the route assigned to each read, actual process IDs returned by each HTTP hop, timing and outcome. Each successful read must match the built HTML bytes and expected process chain. The runs use actual loopback HTTP, a controlled application-level link rule and automated workload labels. They do not modify IP routes. Run `node --test tests/mesh.test.mjs` after building for an independent check with temporary servers.

## Live A / B / C isolation test

Run `npm ci` once with Node 24, then `npm run lab`. Open [the live monitor](http://127.0.0.1:4178/?lab&sites). The first visit starts three site servers on separate loopback ports. Each card links to the BLANKIN site served by that process. GitHub Pages can link to the lab but cannot run the servers. An older running lab must be stopped once before loading updated server code.

Select **Run isolation test**. The lab checks 100 responses per server before injecting a fault. It terminates its own A process and checks for connection refusal. A circuit breaker suppresses the next 99 scheduled A requests. B and C continue their own independent checks without inheriting A's traffic. The lab starts a new A process on the original port and checks recovery. **Download request log** saves the last run, including timestamps, PIDs, bytes, status and request duration.

Requests alternate between the built HTML page and the logo. A valid response must come from the expected PID and replica, return HTTP 200 and match the actual file bytes. The pass criterion covers response correctness, B/C process continuity and recovery. Compare p95 times separately. The requests are automated and local. A deliberate process stop tests isolation, with no assumption that B and C would survive a shared host failure or that A's users remain served. Stop the supervisor with Ctrl+C to close its child servers.

## One million requests · controlled chaos experiment

[Replay the recorded run](https://sophiya-swiftie.github.io/Black/?lab&chaos). Select **Primary stopped** to inspect how much traffic stayed off the backup, then **Corrupt readings** to see why an HTTP 200 from a server can still be unsafe to use.

To reproduce on one computer, install Node 24 and run `npm ci`. Start `npm run lab` in one terminal, open [the local dashboard](http://127.0.0.1:4178/?lab&chaos), then run `npm run chaos` in a second terminal. Keep both open while the experiment finishes. The dashboard reads a snapshot every two seconds. Replay selects phases from a recording without sending more load. Use `npm run test:chaos` for a 5,000-request check that leaves the recorded results untouched.

**Hypothesis** — when A fails, the gateway can keep B at eight or fewer simultaneous requests while protecting emergency reads. We count denials as unserved, even when intentional. We check B again after each phase. The data integrity test expects no invalid reading to be returned as a successful response.

The client and gateway share a process. A and B are independent Node HTTP server processes. All connections use fixed loopback destinations. The workload contains 1,000,000 HTTP GETs to the gateway in five groups of 200,000, with 5% emergency, 15% essential and 80% normal requests. Each client waits for a response before sending another. The busiest phase uses 64 concurrent clients. Forwarded requests and health probes are additional internal calls.

| Phase | Controlled change | Evidence to inspect |
|---|---|---|
| Healthy | 16 clients, A has 24 slots | Baseline delivery and delay |
| Traffic surge | 64 clients, no overflow to B | Extra work gets HTTP 429 with a retry hint |
| Primary stopped | Shut down A and verify connection refusal before the burst | B accepts only emergency and essential traffic. Two of eight slots are reserved for emergencies. Check each class for rejections |
| Corrupt readings | Restart A, inflate capacity from 100 to 1,000 Mbps for IDs divisible by seven | The gateway validates the known specification and rejects mismatches with 502. No retry is sent to B |
| Restored | Restart A with clean records and 16 clients | Compare with the healthy phase and inspect the fresh B probe |

The gateway enforces these caps before forwarding. They are experiment settings, not measured hardware limits. Both the fault schedule and service mix are deterministic. Timing and admission counts vary. Response time includes fast rejections. The run demonstrates application admission control, not a guarantee against hardware failure, a million simultaneous users or a public internet benchmark.

The lab writes `chaos-progress.local` during a full run and replaces `public/chaos-example.json` only on completion. The JSON contains class counts, high-water marks, per-phase timing, samples, and health checks. A lock prevents overlapping runs.

## Live HTTP failover demo

Run `npm ci` once with Node.js 22.12+ or Node.js 24. Run `npm run lab` and open [the local lab](http://127.0.0.1:4178/?lab). Leave the terminal running. Stop with Ctrl+C. [GitHub Pages](https://sophiya-swiftie.github.io/Black/?lab) shows a saved run. The ordinary Vite dev server does not start the lab.

1. Choose **Failover & overload → Run failover test**. Each of two passes starts two HTTP forwarding servers and one origin on separate loopback ports. A real GET through A must succeed. The lab closes A's listener. A refused connection triggers failover to B.
2. The local gateway sends ten background lookups and two critical lookups about 18 ms apart. Each origin lookup holds one of two slots for 600 ms. The unrestricted relay forwards everything. The origin returns 503 for excess work. In the protected pass B admits two requests at once, reserves two waiting places for critical reads and returns 429 with Retry-After of two seconds for excess work. Rejected requests remain unserved.
3. Expand **Inspect 12 requests and failover log**. Check the two last responses and the fresh desk request after the burst. Download the JSON or show the terminal log. The browser sends one control POST per test. The 12 GETs per pass run inside the local gateway.
4. Choose **Priority queue → Run 10 requests** to see individual browser requests in Developer Tools → Network. Compare arrival order and non-preemptive priority order. Check **Stop primary for both passes** to exercise a separate pair of local lookup servers. Uncheck and rerun to restore the primary. Keep the tab visible. The fixed 400 ms work delay and 1,400 ms target belong only to this demonstration.

The servers share a Node.js process and one computer. The requests are real, the service records are fictional and the limits are deliberately small. This demonstrates application admission control, queueing and failover. It does not test hardware routers, bandwidth at the IP layer or independent machine failures. Even the unrestricted relay can answer after the burst. Compare the service failures during it. A larger critical burst can exhaust the protected queue too.

Run `npm run test:lab` for a loopback integration test. The deliberately timed example assumes an otherwise responsive machine. The lab uses fixed destinations and does not send traffic to external systems.

[Present the interactive case study](https://sophiya-swiftie.github.io/Black/?brief) · [Slides PDF](docs/BLANKIN.pdf) · [Speaker notes and assessment](docs/JUDGES.md)

**IGNITE 2026 · Problem statement 8**
Autonomous Internet Outage Survival and Network Intelligence Simulator

[Open the campus simulator](https://sophiya-swiftie.github.io/Black/) · [Open the global simulator](https://sophiya-swiftie.github.io/Black/?globe)

BLANKIN tests the network you draw. It never connects to campus equipment.

## Try the interactive tools

- Open **What-if lab** on the campus map. Adjust capacity and service demand, then expand a service to see why its rate changes. **Apply test** adds the experiment to history. The preview covers the initial allocation before any cascading trips.
- Enable **Quick cut** and select a cable to cut it. Select it again to restore full capacity.
- On the [lightweight globe](https://sophiya-swiftie.github.io/Black/?globe&lite), choose **Routes**. Cut the highlighted New York–Dublin link and compare the new path with the original 62 ms. The planner sums link delays before congestion and only uses working links in enabled layers.
- Jump to a city with its shortcut. Use **Focus mode** to expand the globe and Escape to return.

## Demonstrate automatic rerouting

Choose **Run outage demo**. The simulator adds two frames to local history, starting with the sample campus. It cuts Block A – Server Room. The numbered green path carries Online exams through the Health Centre and Library. The 60 Mbps exam flow now takes 16 ms instead of 9 ms. Library access drops from 35 to 5 Mbps as the shared cable fills. **Decisions** explains which service took the space first. Hover over a service or choose **Trace on map** in its details to follow individual hops.

Select Online exams, set its maximum delay to 10 ms and save. The detour no longer meets the requirement, so exams go offline. Choose **Restore** to bring back the original 9 ms path. Fail a service endpoint in its individual panel to demonstrate an application outage independently of a router outage. Restoring links cannot make a failed application work, so **Restore** also restores service endpoints.

## Show preventive planning in one minute

1. Choose **Edit network → Reload campus** for a fresh demonstration.
2. Open **Health check**. The Exam Hall has a single route through Block A.
3. Choose **Test worst cut**. Online exams lose 60 Mbps. Select the service to inspect the reason.
4. Open **Health check → Apply fix & replay**. Watch the same failure with a direct backup to the Server Room. Exams retain 60 Mbps at 6 ms.
5. Choose **Restore** and let a judge cut a cable or fail a router. Restore repairs connections while keeping the design and demand.
6. Reload campus, turn **Cascade** on and select **Guest Wi-Fi → Surge ×3** to see four overload trips. Scrub the timeline to inspect each step.

## Build a network

Use **Edit network → Start empty**, add buildings, then cables and services. Pick a service to adjust priority and demand. Cable percentages on the map show utilization. In the cable controls, percentages set remaining capacity. **History** stores the last 100 simulation frames in this browser. Editing an earlier frame replaces later frames. Use invented names and values only.

## What the numbers mean

- Bidirectional links share one bandwidth budget. BLANKIN allocates emergency, essential and normal traffic in order, breaking ties by creation order. Each flow takes the lowest-delay path with room for the request, subject to the delay limit. If full delivery fails, it maximizes the usable rate meeting both limits and takes the fastest path at that rate. Ordinary routing uses creation order and the fastest path with any free bandwidth.
- Delay sums configured one-way milliseconds. Mean delay excludes offline flows. One simulation step equals one second. The timeline measures outages in steps, independent of playback speed. These are model values, not observations of real hardware.
- In cascade mode, the first cable with more requested traffic than capacity trips each step. With cascade off, excess demand is throttled. The campus model uses one path per flow. The separate global view retains BLACKOUT's multipath model, ten scenarios and scenario sharing.
- Health check starts from restored links and routers. It ranks all single and double cuts by lost Mbps, comparing emergency first, then essential, then normal. It tries every missing direct connection at 100 Mbps and 6 ms, minimizing summed loss across single cuts including the proposed connection. It skips candidates that worsen intact routing. This heuristic ignores construction cost and physical feasibility.
- Compare uses the same 100 seeded pairs of distinct cable cuts for both algorithms. On the original campus with seed 42, mean emergency shortfall is 15.30 Mbps with priority versus 42.95 Mbps with ordinary routing. Normal shortfall increases from 7.45 to 34.90 Mbps. Mean emergency target success rises from 56.5% to 86%. These are the default results with overload trips off.

## Interpreting campus measurements

- The simulator derives minimum rates from requested Mbps, rounded up. Emergency requires 40% within 25 ms, essential 30% within 60 ms and normal 10% within 150 ms. These are configurable demonstration assumptions. Enter explicit thresholds on any service to override its class defaults. Blank limits restore defaults.
- Flow success requires both minimum rate and maximum path delay. A slowed service can still pass. Full-rate delivery is shown separately. The resilience percentage divides the weighted bandwidth delivered within targets by weighted requested bandwidth. Emergency, essential and normal have weights 4, 2 and 1. Shortest path is scored against the same targets even when it uses a path outside those limits.
- For a successful route change, modeled switch time equals 150 ms for detection, 20 ms per new hop and one round-trip confirmation. The demo calculates 150 + 4 × 20 + 2 × 16 = 262 ms. The dashboard shows the longest successful switch in the current step. The animation slows down the stages for visibility. A service left offline has no successful switch time. Offline duration uses timeline steps.
- Compare runs 10 to 500 trials starting from restored connections. Choose double cuts, single cuts, routers, service endpoints, partial bandwidth, surges, combined cuts and surges or a reproducible mix. Both strategies receive identical initial faults. Optional overload trips evolve separately. Recovery in a benchmark measures successful changes from the intact state to the settled state and includes one second per cascade step. The report averages per-trial means, omitting undefined observations. Use the trial slider to replay a priority-routing case. CSV export includes means and the individual observations for both strategies.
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
