import { useEffect, useState } from 'react';
import '@fontsource-variable/manrope';
import { sample, check, route, cut } from './network';
import { benchmark } from './analysis';
import './brief.css';

const risk = check(sample);
const worst = risk.risks[0].i;
const backup = risk.fix!;
const linkName = ({ a, b }: typeof backup) => sample.sites[a].name + ' – ' + sample.sites[b].name;
const cases = [
  cut(sample, 4),
  cut(sample, worst),
  cut({ ...sample, links: [...sample.links, backup] }, worst),
];
const labels = ['Server cable cut', 'Exam hall isolated', 'Backup installed'];
const rows = benchmark(sample, 42, 100, 'Mixed', false).averages;
const repo = 'https://github.com/Sophiya-swiftie/Black/commit/';
const readPage = () => Math.max(0, Math.min(6, (parseInt(location.hash.slice(1)) || 1) - 1));

export default function Brief() {
  const [page, setPage] = useState(readPage);
  const [stage, pick] = useState(0);
  const n = cases[stage];
  const results = [false, true].map((p) => route(n, p).rows);
  const total = (group: (typeof results)[number]) => group.reduce((sum, r) => sum + r.mb, 0);
  function move(i: number) {
    location.hash = String(Math.min(7, Math.max(1, i + 1)));
  }
  useEffect(() => {
    const read = () => {
      setPage(readPage());
      window.scrollTo(0, 0);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') move(page + 1);
      if (e.key === 'ArrowLeft') move(page - 1);
    };
    window.addEventListener('hashchange', read);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('hashchange', read);
      window.removeEventListener('keydown', key);
    };
  }, [page]);
  const slides = [
    <section>
      <div>
        <small>01 / The decision</small>
        <h1>Which cable would you back up before exam day?</h1>
        <p>
          A campus IT team has one spare connection. Students need a stable exam session. The
          emergency desk still needs to answer calls.
        </p>
        <p>
          We let the team rehearse a failure, see who loses service and test a fix before spending
          money.
        </p>
      </div>
      <aside className="hero">
        <strong>{total(resultsForOpening)} Mbps</strong>
        <p>
          Both policies deliver the same total after one cable breaks. Can the emergency desk still
          work?
        </p>
        <b>7 buildings · 8 cables · 5 services</b>
      </aside>
    </section>,
    <section>
      <div>
        <small>02 / Current practice and the gap</small>
        <h1>A working path can still fail a user.</h1>
        <p>
          A campus can already plan for disruptions and assign traffic different priorities. Our
          question is whether those choices protect specific services on this campus.
        </p>
        <p>
          We compare with a deliberately simple policy that serves requests in arrival order on the
          fastest available path. Real networks can already apply quality-of-service policies.
        </p>
      </div>
      <aside>
        <h2>Why test service targets?</h2>
        <p>
          <a href="https://csrc.nist.gov/pubs/sp/800/34/r1/upd1/final">NIST SP 800-34 Rev. 1</a>{' '}
          guides teams in deciding which systems and operations need contingency plans.
        </p>
        <p>
          <a href="https://datatracker.ietf.org/doc/html/rfc4594">IETF RFC 4594</a> describes
          classes of traffic with different performance needs. Our thresholds are examples chosen
          for this simulation.
        </p>
      </aside>
    </section>,
    <section>
      <div>
        <small>03 / Test the trade-off</small>
        <h1>
          {
            [
              'Who gets the last 30 Mbps?',
              'What if there is no other path?',
              'Can one cable change the result?',
            ][stage]
          }
        </h1>
        <p>
          {stage === 0
            ? 'Cut Block A – Server Room. The desk needs at least 14 Mbps within 25 ms. BLANKIN protects it by reducing library traffic. The library still meets its 4 Mbps minimum.'
            : stage === 1
              ? 'Cut the only cable out of the exam hall. Both policies lose the exam service. Priority cannot create a physical connection.'
              : 'Add a direct Exam Hall – Server Room cable, then repeat the isolation test. Both policies can now deliver 60 Mbps to exams in 6 ms.'}
        </p>
        <div className="choices">
          {labels.map((v, i) => (
            <button key={i} aria-pressed={i === stage} onClick={() => pick(i)}>
              {v}
            </button>
          ))}
        </div>
      </div>
      <aside aria-live="polite">
        <h2>{linkName(sample.links[stage === 0 ? 4 : worst])} cut</h2>
        <table>
          <thead>
            <tr>
              <th>Mbps</th>
              <th>Shortest path</th>
              <th>BLANKIN</th>
            </tr>
          </thead>
          <tbody>
            {results[1].map((r) => (
              <tr key={r.id}>
                <th>{r.f.name}</th>
                {results.map((list, i) => {
                  const v = list.find((x) => x.id === r.id)!;
                  return (
                    <td key={i} className={v.success ? '' : 'miss'}>
                      {v.mb}
                      {!v.success ? ' ✕' : ''}
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr>
              <th>Total</th>
              {results.map((list, i) => (
                <td key={i}>{total(list)}</td>
              ))}
            </tr>
          </tbody>
        </table>
        <p>✕ Below target · Same demand, same cut</p>
      </aside>
    </section>,
    <section>
      <div>
        <small>04 / The investment decision</small>
        <h1>Give the exam hall a second way out.</h1>
        <p>
          Health check tests each cable separately. Losing {linkName(sample.links[worst])} stops
          exams. The strongest candidate under our scoring rule connects {linkName(backup)}.
        </p>
        <p>
          We rank candidate links by unmet demand across single cuts, protecting emergency traffic
          first. This ranking ignores installation cost and shared conduits.
        </p>
      </div>
      <aside>
        <h2>Repeat the same exam hall cut</h2>
        <strong>0 → 60 Mbps</strong>
        <p>
          Exam traffic before and after the proposed {backup.mb} Mbps, {backup.ms} ms link. Verify
          the physical route is independent before investing.
        </p>
        <a href="./">Campus → Health check → Apply fix &amp; replay</a>
      </aside>
    </section>,
    <section>
      <div>
        <small>05 / Evidence and limits</small>
        <h1>Emergency targets met more often.</h1>
        <p>
          We replayed the same 100 mixed failures under both policies. On this sample, emergency
          success rose by six percentage points. Normal traffic lost more bandwidth and mean delay
          rose slightly.
        </p>
        <p>
          Seed 42 · Cascades off · Restored sample campus before each trial. These are simulation
          averages from one workload. Actual recovery time needs measurement.
        </p>
      </div>
      <aside>
        <h2>Paired trials</h2>
        <table>
          <thead>
            <tr>
              <th>Average</th>
              <th>Shortest path</th>
              <th>BLANKIN</th>
            </tr>
          </thead>
          <tbody>
            {[
              'Emergency success (%)',
              'Flow success (%)',
              'Normal loss (Mbps)',
              'Mean delay (ms)',
            ].map((key) => (
              <tr key={key}>
                <th>{key}</th>
                {[1, 0].map((i) => (
                  <td key={i}>{+rows.find((x) => x.key === key)!.values[i]!.toFixed(2)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          Success requires both bandwidth and delay targets. Delay covers connected services only.
        </p>
      </aside>
    </section>,
    <section>
      <div>
        <small>06 / How we built it</small>
        <h1>From broken cables to affected people.</h1>
        <p>
          We started with <a href="https://github.com/MadB0i/BLACKOUT">BLACKOUT</a>, Rupjyoti
          Talukdar’s MIT-licensed simulator. Its globe already showed link failures and detours. We
          wanted to know whether students could finish an exam.
        </p>
        <p>
          We built a <a href={repo + '867c3ab'}>campus model</a> in React and TypeScript, then added{' '}
          <a href={repo + 'c2178b8'}>service limits and repeatable comparisons</a>. GitHub tracks
          the changes.
        </p>
      </div>
      <aside>
        <h2>Two problems we hit</h2>
        <p>
          A route could exist and still be too slow. We use a capacity-filtered shortest-path search
          and allocate in priority order. This greedy rule can miss a better overall allocation.
        </p>
        <p>
          The globe could stay blank while Earth textures loaded. We added an{' '}
          <a href={repo + 'a5b9c03'}>interactive SVG fallback</a> and tested missing textures and
          unavailable WebGL in Playwright.
        </p>
      </aside>
    </section>,
    <section>
      <div>
        <small>07 / Cost, schedule and success tests</small>
        <h1>Would the recommendation survive a lab test?</h1>
        <p>
          Proposed two-week pilot with one engineer and a campus IT reviewer. Budget 40 engineering
          hours plus four reviewer hours. At an illustrative ₹500 per hour for both, labor is
          ₹22,000. Assume borrowed equipment. Cabling and deployment are excluded.
        </p>
        <p>
          We need a campus partner, an anonymized topology and a separate test environment. No
          production outages.
        </p>
      </div>
      <aside>
        <h2>Pass or revise</h2>
        <p>
          <b>Week 1</b> · Agree on service limits with IT. Check routes and capacity against hand
          calculations for ten predefined failures. Resolve every discrepancy.
        </p>
        <p>
          <b>Week 2</b> · Predict outcomes before an isolated lab replay. Require at least 90%
          agreement on service pass/fail and zero missed emergency failures. Otherwise revise and
          retest.
        </p>
        <a href="https://www.darpa.mil/about-us/heilmeier-catechism">
          Assessment framework · DARPA’s Heilmeier Catechism
        </a>
      </aside>
    </section>,
  ];
  return (
    <main className="brief">
      <header>
        <a href="./">
          <img alt="" src="./blankin.svg" /> BLANKIN
        </a>
        <span>IGNITE 2026 · 08</span>
        <button onClick={() => window.print()}>Print / PDF</button>
      </header>
      {slides.map((slide, i) => (
        <div key={i} className={i === page ? 'slide active' : 'slide'}>
          {slide}
        </div>
      ))}
      <footer>
        <button disabled={!page} onClick={() => move(page - 1)}>
          ← Back
        </button>
        <span>{page + 1} / 7 · Synthetic campus</span>
        <button onClick={() => move(page === 6 ? 0 : page + 1)}>
          {page === 6 ? 'Restart' : 'Next →'}
        </button>
      </footer>
    </main>
  );
}
const resultsForOpening = route(cases[0]).rows;
