# BLANKIN · IGNITE 2026 · Problem 8

[Open the seven-slide case study](https://sophiya-swiftie.github.io/Black/?brief) and use the arrow keys. Slide 3 is interactive. The case study runs independently of saved campus edits. The [PDF](BLANKIN.pdf) is an offline backup.

## Three-minute talk

**0–25 seconds · The decision**

“Imagine tomorrow is exam day. The campus team can add one backup cable. Which two buildings should it connect? And if a different cable breaks, who should get the bandwidth that remains? We built BLANKIN so a team can defend both choices before touching a live network.”

**25–50 seconds · What already exists**

“Network engineers already prioritize traffic. We wanted to make the consequences visible to someone responsible for an exam or an emergency desk. We started with BLACKOUT, an open-source simulator that already showed failures and detours. Our first question was whether a detour would still meet a service’s minimum speed and maximum delay.”

**50–100 seconds · Slide 3, Server cable cut**

“Both strategies deliver 195 megabits per second. Which would you choose? Look at the emergency desk. Our simple arrival-order baseline leaves it five. It needs fourteen. BLANKIN gives it thirty-five. The library drops from thirty-five to five, still above its minimum of four. We protected the desk by asking library users to accept slower service. A campus team needs to decide whether that trade is acceptable.”

**100–125 seconds · Select Exam hall isolated, then Backup installed**

“Now the only cable out of the exam hall breaks. Both strategies fail. This is where the team needs a physical change. The model recommends connecting the exam hall directly to the server room. Repeat the same cut and exams receive sixty megabits per second. We would check cost and physical separation before recommending installation.”

**125–150 seconds · Evidence**

“We compared the same one hundred simulated failures. Emergency services met both targets 83.5 percent of the time with BLANKIN and 77.5 percent with our baseline. Normal traffic lost more bandwidth. These results apply to this synthetic campus and workload.”

**150–180 seconds · Journey and ask**

“We learned to separate connectivity from usable service. We also had to solve a demo failure of our own. A missing Earth image could leave the globe blank, so we built an interactive fallback. Our next step is a two-week pilot with campus IT and an isolated lab. We want to find out when the simulator is wrong, especially when it says an emergency service is safe.”

## Assessment against [DARPA’s eight questions](https://www.darpa.mil/about-us/heilmeier-catechism)

| Question | Decision |
|---|---|
| Objective | Identify who loses usable service and test one backup before spending money. |
| Current practice | Contingency planning and traffic classes already exist. A total throughput figure alone cannot tell the desk whether its target is met. Compare with a clearly defined simple baseline. |
| Contribution | Combine per-service limits, an explanation of the sacrifice, a ranked cable recommendation and a replay of the identical failure. We claim no invention of priority scheduling or Dijkstra’s algorithm. |
| Beneficiaries | IT staff can challenge a proposed investment. Exam coordinators see whether exams continue. Library staff see the cost to their users and can contest the priority policy. |
| Risks | Greedy ordering can disadvantage later requests. Synthetic traffic, fixed delays and assumed independent cables can produce false confidence. A shared conduit could defeat both paths. Verify assumptions with operators. |
| Cost | Illustrative pilot labor only, 44 hours × ₹500 = ₹22,000. Replace rates with local quotes. Assumes a borrowed lab. Development costs were not recorded here. |
| Schedule | Proposed two weeks after access approval. Week one covers topology and target review. Week two covers isolated replay and a discrepancy report. |
| Tests | First agree on ten failures and reconcile all manual path and capacity checks. Then record predictions before lab replay. Require at least 90% agreement across service/failure pairs and zero cases where predicted-safe emergency services fail. Revise if either threshold is missed. These are proposed gates, not completed tests. |

## What we cut from the pitch

Keep the global view for questions about geography or the rendering challenge. Skip satellite controls, branding and the feature tour. Start with the service decision. Leave live router control, installation quotes and claims about real hospital outcomes outside the prototype.

## Reproduce the evidence

1. In a fresh browser profile, open [Campus](https://sophiya-swiftie.github.io/Black/). Select **Run outage demo → Decisions**. Check the two changed services. The table compares different policies applied to the same current network. The individual explanations below it compare successive points in time.
2. Use **Restore → Health check → Apply fix & replay** on the sample campus. This tests a different cable from the outage demo. The score prioritizes aggregate emergency bandwidth loss across single cuts, then essential and normal loss. A candidate adds 100 Mbps with 6 ms delay. The result is a candidate for investigation, with no construction cost model.
3. Before adding the fix, or after **Edit network → Reload campus**, open **Compare**. Choose **Mixed**, seed **42**, **100** trials, overload trips off. Export CSV. Each trial starts restored. Repeated conditions are possible. The reported difference is six percentage points, with no statistical or real-world guarantee.
4. For a challenge, let a judge raise the library minimum to 10 Mbps. Reapply the server cable cut using Quick cut. Inspect which target now fails. Never promise that all emergency services survive every outage.

## Build history and sources

- [Upstream BLACKOUT](https://github.com/MadB0i/BLACKOUT), MIT, © 2026 Rupjyoti Talukdar. Existing globe, outages and alternate routes provided the starting point.
- [Campus model](https://github.com/Sophiya-swiftie/Black/commit/867c3ab) and [service requirements and benchmarking](https://github.com/Sophiya-swiftie/Black/commit/c2178b8). React and TypeScript implement the interface and model. A greedy scheduler serves priority classes in order. Dijkstra searches paths with enough remaining capacity, trying lower feasible rates when necessary. This makes changes easy to replay and explain. It can miss better global allocations.
- [Rendering fallback](https://github.com/Sophiya-swiftie/Black/commit/a5b9c03). Three.js and React Three Fiber render the detailed globe. SVG keeps it interactive when WebGL or textures fail. Vite builds the site, Vitest checks model behavior and Playwright exercises browser interactions. GitHub records revisions and publishes the site through Pages.
- [NIST SP 800-34 Rev. 1](https://csrc.nist.gov/pubs/sp/800/34/r1/upd1/final) supports identifying priorities in contingency planning. It does not validate our campus model.
- [IETF RFC 4594](https://datatracker.ietf.org/doc/html/rfc4594) describes traffic classes with distinct performance needs. Our three classes and numeric targets are demo choices.
- [Liu et al., F10, USENIX NSDI 2013](https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/liu_vincent) studies the relationship between topology and rerouting in data centers. It motivates testing physical redundancy alongside routing. Its performance results do not transfer to this campus.
