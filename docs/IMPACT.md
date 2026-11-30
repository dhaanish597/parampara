# IMPACT.md: why Parampara matters

Frontier 04, BUILD 2036. This page makes the case in terms of who benefits. Public statistics are cited by source and are approximate; where we have no defensible number we say so. Nothing here is a measured result of Parampara itself: our own evaluation numbers live in `evals/EVAL_REPORT.md` and `docs/USAGE.md`, and pilot outcomes are still to be collected.

## The gap

- **Most Indian workers are informal.** The Periodic Labour Force Survey (PLFS, MoSPI) consistently shows that a large majority of employed Indians work outside formal contracts, and only a small share of the workforce reports any formal vocational training. Skill is learned on the job, from a senior colleague.
- **The national skilling system exists but is classroom-shaped.** Programmes run by NSDC and Skill India issue certificates after assessment, and Recognition of Prior Learning (RPL) exists for experienced workers, but reaching a dispersed, Hindi-speaking workforce on a factory floor is slow and costly.
- **Robotics needs manipulation data.** Dexterous robot policies are trained on demonstrations of hands doing real tasks. Skilled trade hands are exactly that data, and today it is collected, if at all, without the demonstrator sharing in the value.

## For workers

| Problem | What Parampara changes |
| --- | --- |
| Skill is real but unprovable | A signed Proof-of-Skill credential that any employer can check by QR, with no account and no classroom |
| Training depends on a busy master | A Hindi-first coach on an ordinary phone, available at the bench |
| Mistakes on live equipment hurt people | The coach interrupts a wrong move before it completes, on the device, and refuses live electrical advice |
| Data about you is taken, not asked for | Per-clip, per-purpose, revocable consent in a ledger you can read; nothing leaves your coaching without a grant |
| Nobody pays the demonstrator | A royalty split that gives the majority share to workers when their consented data is licensed |

Credentials are built from observed performance on a skill graph, not from a test-day snapshot, and a supervisor co-signs before issue. The credential carries a pseudonym, not an Aadhaar or phone number.

## For factories

- **Faster, more consistent onboarding.** The master demonstrates once; the compiled skill graph coaches every trainee the same way, in Hindi, without pulling the master off the line each time. We have not yet measured the time saved; the dashboard is built to report time to competency per skill once a pilot runs.
- **Safety at the point of error.** Pre-error interrupts target the moment before a wrong connection, not an after-the-fact audit.
- **Knowledge that survives attrition.** The master's tacit tips are captured by an interviewer agent and stored with the skill, not lost at retirement.
- **No surveillance.** The Factory Command Centre shows skill coverage, time to competency and where mistakes cluster by step. It deliberately has no per-worker speed, idle-time or ranking view, which also protects the trust that makes trainees willing to be coached.

## For robotics labs

- **Ethically sourced egocentric data.** Every clip in a dataset has an effective consent scope for the stated purpose, checked at export and again at licence time. Faces are blurred on the device.
- **Provenance a buyer can audit.** Hash-chained consent records and Merkle roots over dataset contents let a lab show where its data came from.
- **Task-grounded labels.** Clips come with the compiled step structure, so each segment is labelled by what the worker was doing, not just raw video.

## Worker data-dividend economics

When a lab licenses a dataset, the licence fee is split by a fixed, published rule (see D-009 in `docs/DECISIONS.md`):

| Share | Of the licence fee |
| --- | --- |
| Platform | 25% |
| Factory | 10% |
| Workers | 65% |

The worker share is then divided: master 50%, trainees 40% weighted by their episodes in the dataset, reviewer 10%; a parent master in a lineage receives 25% of the master share. The rule is deterministic code with exhaustive tests, not an LLM judgement, and each royalty event is recorded.

Limits to be honest about: payouts in this submission run in **test mode** and the UI says so; the split is a starting proposal to be revisited in a pilot; and we do not claim a market price for demonstration data. Any revenue figure would be speculation, so none is given here. Models already trained on an earlier export cannot unlearn it, and the consent notice says so plainly.

## What would count as success

- A pilot factory where trainees reach a verified competency faster than the current baseline, measured by the dashboard.
- Credentials accepted by a second employer.
- A first licence where workers receive a payout from real, consented data.

These are targets for the finale and pilot phase, not results.

## Sources named

PLFS (Ministry of Statistics and Programme Implementation); NSDC and Skill India (Ministry of Skill Development and Entrepreneurship); Digital Personal Data Protection Act, 2023. Readers should consult the latest official releases for current figures.
