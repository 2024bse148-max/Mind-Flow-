# Software Reliability Models and Metrics 
## MindFlow

---

## Overview

This document maps Software Reliability Models and Metrics (Chapter 9, SENG 421) concepts directly to the MindFlow React application. MindFlow is a student mental health tracker built on formal measurement theory. The sections below identify precisely where reliability engineering principles appear in the codebase, from the error-fault-failure chain through reliability growth models, operational profiles, availability, and release criteria.

---

## 1. Error, Fault, and Failure — The Causal Chain

### Concept

```
Error (human action) → Fault (defect in code) → Failure (observable departure from expected behavior)
```

Only failure is directly observable during operation. Among the three factors, failure is the only one measurable without code inspection.

### Implementation in Code

In MindFlow the observable failure surface is the UI output. If the priority classification logic assigns the wrong engagement tier to a given health score, the user observes an incorrect label — a **failure**. The underlying **fault** would be an off-by-one in the tier boundary comparison inside `computeHealthScore`. The originating **error** would be a developer writing `score > 25` instead of `score >= 26` when defining the Moderate tier boundary.

The `validateCheckIn` function makes the failure mode explicit and observable:

```javascript
function validateCheckIn({ moodValue, moodLabel }) {
  const canonical = VIBE_SCALE.find(v => v.label === moodLabel);
  if (!canonical) return { valid: false, error: `Unknown mood label: "${moodLabel}"` };
  if (canonical.value !== moodValue)
    return {
      valid: false,
      error: `Homomorphism violation: "${moodLabel}" should map to ${canonical.value}, got ${moodValue}`,
    };
  if (moodValue < 1 || moodValue > 5)
    return { valid: false, error: `Ordinal out of range [1–5]: ${moodValue}` };
  return { valid: true, error: null };
}
```

The three error paths each correspond to a distinct fault class. The function returns the failure signal as structured data, which the UI surfaces through the `validationMsg` state — making failure directly observable without any internal instrumentation.

---

## 2. Reliability Definition

### Concept

Reliability is the probability that a system functions without failure for a specified time in a specified environment. For exponential distribution:

```
R(t) = e^(−λt)
```

Where λ is the failure intensity (failures per natural unit) and t is the natural unit of operation.

### Implementation in Code

The natural unit of operation in MindFlow is one user session — a complete sequence of tab navigation, check-in submission, and optional forum post. Reliability is defined as the probability that a full session produces no incorrect state transitions, no failed validations on valid input, and no corrupted data in `state`.

The `INITIAL_STATE` object defines the ground truth against which reliability is measured:

```javascript
const INITIAL_STATE = {
  streak:            { currentStreak: 7, longestStreak: 14, totalActiveDays: 28 },
  logins:            23,
  journalsCompleted: 18,
  resourceViews:     { Anxiety: 12, Burnout: 8, Stress: 15 },
  checkInHistory:    [4, 3, 5, 2, 4, 5, 3],
  forumPosts:        [...],
  goals:             [...],
  measurementResults:[...],
};
```

A reliability target of R = 0.99 per session over t = 8 hours (approximately 20 sessions at a 24-minute average) would require a failure intensity of no more than λ ≈ 0.0005 failures per session — meaning no more than one incorrect computation per 2000 sessions.

---

## 3. Availability

### Concept

```
Availability = Uptime / (Uptime + Downtime)
A = MTTF / (MTTF + MTTR) = MTTF / MTBF
```

### Implementation in Code

MindFlow's architecture maximises availability by eliminating all network-dependent failure modes. The application stores all state in browser memory only:

```javascript
const [state, setState] = useState(INITIAL_STATE);
```

There is no API call, no database write, and no authentication request in the entire codebase. This means there are zero network-failure points, zero server-outage failure modes, and zero token-expiry failures.

The only downtime vectors are browser crashes and tab closures. The application's MTTR in these cases is the time to reload the tab and re-enter any unsaved session data — typically under 30 seconds. Given that the only persistent state is in React's in-memory `useState`, there is no repair beyond refreshing the browser.

This design decision is documented in the footer of the application:

```javascript
<footer>
  Local triage tool (BSOTS-aligned) • Data stored only in this browser • Kampala, 2026
</footer>
```

The deliberate choice of local-only storage is an architectural reliability decision: eliminating external dependencies eliminates the largest class of availability failures.

---

## 4. Failure Intensity

### Concept

Failure intensity (λ) is the number of failures per natural unit or time unit. For a system with n independently operating components:

```
λ_system = λ₁ + λ₂ + ⋯ + λₙ
```

### Implementation in Code

MindFlow has four independently testable functional components, each with its own failure intensity:

| Component | Primary Function | Observable Failure Mode | Failure Intensity Designation |
|---|---|---|---|
| `validateCheckIn` | Enforces ordinal homomorphism | Returns `valid: false` for a valid input | λ₁ |
| `computeHealthScore` | Derives indirect composite score | Produces score outside [0,100] or wrong tier | λ₂ |
| `handleVibeSubmit` | Updates application state | `checkInHistory` not updated after valid mood | λ₃ |
| `handlePostSubmit` | Appends forum posts | Post not visible after submission | λ₄ |

The system-level failure intensity:

```
λ_system = λ₁ + λ₂ + λ₃ + λ₄
```

This matches the additive composition formula for exponential distribution systems from the reliability models. During initial development the `validateCheckIn` component had the highest individual λ because it involves the most complex logic (three independent guard clauses). After fixing the homomorphism check, its λ decreased — a direct example of reliability growth within a component.

---

## 5. Reliability Growth Models

### Concept

Software reliability grows as bugs are found and fixed. Two standard models:

**Basic Exponential Model (B):**
```
λ(τ) = λ₀ × e^(−(λ₀/ν₀)τ)
μ(τ) = ν₀ × [1 − e^(−(λ₀/ν₀)τ)]
```

**Logarithmic Poisson Model (P):**
```
λ(τ) = λ₀ / (λ₀θτ + 1)
μ(τ) = (1/θ) × ln(λ₀θτ + 1)
```

Where λ₀ is initial failure intensity, ν₀ is total failures (Basic model), and θ is the decay parameter.

### Implementation in Code

The `checkInHistory` array records the recent history of mood values and grows with each successful check-in:

```javascript
setState(prev => {
  const newHistory = [...prev.checkInHistory.slice(-6), selectedMood.value];
  return {
    ...prev,
    checkInHistory: newHistory,
    journalsCompleted: prev.journalsCompleted + 1,
    streak: {
      ...prev.streak,
      currentStreak: prev.streak.currentStreak + 1,
      longestStreak: Math.max(prev.streak.longestStreak, prev.streak.currentStreak + 1),
      totalActiveDays: prev.streak.totalActiveDays + 1,
    },
  };
});
```

Each time a bug in the check-in submission logic is fixed and the validation correctly rejects invalid inputs while accepting valid ones, the failure intensity of the check-in use case decreases. Plotting the number of failures per test session across the development timeline would produce the characteristic decreasing curve predicted by both the Basic Exponential and Logarithmic Poisson models.

The Basic Exponential model applies if the total number of faults in the codebase is assumed finite (which is appropriate for a bounded-scope application like MindFlow). The Logarithmic Poisson model would apply if new features are continuously added, potentially introducing new faults without bound.

---

## 6. Mean Time to Failure, Mean Time to Repair, and Mean Time Between Failures

### Concept

```
MTTF = 1 / λ         (for exponential distribution)
MTBF = MTTF + MTTR
A    = MTTF / MTBF
```

### Implementation in Code

For MindFlow in a university deployment with 500 concurrent users:

Assume the `computeHealthScore` function has a failure intensity λ = 0.002 failures per session (one incorrect tier assignment per 500 sessions). Then:

```
MTTF = 1 / 0.002 = 500 sessions
```

The MTTR for a score computation failure is the time required for the development team to:
1. Receive a bug report (typically within 24 hours of deployment)
2. Identify the faulty coefficient in the weighting formula
3. Correct and redeploy

In a browser-based React application, redeployment is immediate (a new build replaces the current one). MTTR in this context is measured in hours rather than days, giving a very high MTBF and correspondingly high availability.

The `ENGAGEMENT_TIERS` lookup used inside `computeHealthScore` is the most likely site of a tier-boundary fault:

```javascript
const tier = ENGAGEMENT_TIERS.find(t => score >= t.min && score <= t.max) || ENGAGEMENT_TIERS[0];
```

If a score of exactly 25 were incorrectly classified into Moderate instead of Low (boundary fence-post error), that would be the observable failure from which MTTF, MTTR, and MTBF would be calculated.

---

## 7. Operational Profile

### Concept

An operational profile is the complete set of operations with their probabilities of occurrence. It drives test allocation and reliability measurement. Four steps to develop one: identify initiators, list operations, determine occurrence rates, compute probabilities.

### Implementation in Code

MindFlow's operational profile, derived from the tab structure and user interaction patterns:

| Operation | Initiator | Estimated Probability |
|---|---|---|
| View Dashboard | User | 0.30 |
| Submit Vibe Check-In | User | 0.25 |
| View Scores tab | User | 0.15 |
| Submit Forum Post | User | 0.12 |
| Navigate between tabs | User | 0.08 |
| View Goals | User | 0.06 |
| Dismiss a toast | System (auto-dismiss) | 0.04 |

The same operation can appear in different operational modes with different probabilities. For MindFlow, a "exam-period" operational mode would elevate the Vibe Check-In probability to 0.45 (students checking in more frequently due to stress) and elevate the Forum Post probability to 0.20.

The `GQIM_PURPOSES` and `GQIM_PERSPECTIVES` constants anticipate multiple operational contexts:

```javascript
const GQIM_PURPOSES = [
  { value: 'understand', label: 'Understand', desc: 'Learn about current state' },
  { value: 'predict',    label: 'Predict',    desc: 'Forecast future behavior' },
  { value: 'control',    label: 'Control',    desc: 'Manage and regulate processes' },
  { value: 'improve',    label: 'Improve',    desc: 'Enhance performance' },
  { value: 'reduce',     label: 'Reduce',     desc: 'Decrease negative aspects' },
];
```

Each purpose represents a distinct operational context in which the reliability requirements may differ. A user in "control" mode interacts with metrics differently than one in "understand" mode, potentially triggering different code paths with different failure probabilities.

---

## 8. Software Reliability Engineering (SRE) Process

### Concept

The five-step SRE process:

1. Define necessary reliability (Failure Intensity Objective)
2. Develop operational profiles
3. Prepare for test
4. Execute test
5. Apply failure data to guide decisions

### Implementation in Code

| SRE Step | MindFlow Artifact |
|---|---|
| Define reliability | λF = 0 for `validateCheckIn` on valid inputs (zero tolerance for homomorphism violations on valid VIBE_SCALE entries) |
| Develop operational profile | Seven-operation profile table above, derived from tab structure and `INITIAL_STATE` usage patterns |
| Prepare for test | Test cases covering all 5 mood values, all 7 forum categories, all 4 engagement tier boundaries, and all 7 branches in the three handler functions |
| Execute test | Manual or automated sessions against the React application; outcomes observed through `validationMsg`, `toast`, and `state` DOM reflections |
| Apply failure data | Each failure in `validateCheckIn` or `computeHealthScore` triggers a targeted fix; the fix is verified by re-running the triggering test case and checking that the failure intensity ratio λ/λF has decreased |

---

## 9. Failure Intensity Objective and Release Criteria

### Concept

The Failure Intensity Objective (FIO) is the target failure intensity at which the system is ready for release:

```
Setting FIO from reliability:   λ ≈ (1 − R) / t    for R ≥ 0.95
Setting FIO from availability:  λ = (1 − A) / (tm × A)
```

Release when: λ / λF ≤ 0.5 for all components.

### Implementation in Code

For MindFlow the FIO is set by safety context:

| Component | FIO (λF) | Rationale |
|---|---|---|
| `validateCheckIn` | 0 failures per session for valid inputs | Any accepted invalid mood corrupts the measurement homomorphism |
| `computeHealthScore` | ≤ 0.002 failures per session | One incorrect score per 500 sessions is acceptable for a wellness tool |
| `handleVibeSubmit` | ≤ 0.005 failures per session | Lost check-in data is recoverable by the user |
| `handlePostSubmit` | ≤ 0.01 failures per session | A failed post submission causes minor user inconvenience |

The application is ready for deployment when the observed failure intensity ratio λ/λF does not appreciably exceed 0.5 for all four components. The `validateCheckIn` component is the strictest gate: λF = 0 means the function must achieve zero failures on valid inputs before release.

The `showToast` function serves as the user-visible signal that a failure has occurred at runtime, providing implicit user-level failure reporting without a formal logging system:

```javascript
const showToast = (msg, ok = true) => {
  setToast({ msg, ok });
  setTimeout(() => setToast(null), 3500);
};
```

Every call to `showToast` with `ok = false` is a logged failure event — a primitive but functional implementation of operational failure data collection.

---

## 10. Trend Analysis and Reliability Management

### Concept

Trend tests determine whether reliability is growing, stable, or declining. The Laplace factor u(i) is the primary analytical tool:

- u(i) < −2: reliability growth (decreasing failure intensity)
- −2 < u(i) < +2: stable reliability
- u(i) > +2: reliability decreasing

### Implementation in Code

The `checkInHistory` array stores the inter-session sequence of observed mood values:

```javascript
checkInHistory: [4, 3, 5, 2, 4, 5, 3],   // last 7 days (Ordinal / Direct)
```

If failure events (invalid state transitions, incorrect tier assignments, failed submissions) are logged with their timestamps across development builds, the inter-failure times θⱼ can be computed and the Laplace factor u(i) calculated. A negative and decreasing u(i) series across builds would confirm that bug fixes are producing measurable reliability growth.

The `measurementResults` array in the application's data model is the natural container for this trend data:

```javascript
measurementResults: [
  {
    id: 1,
    metricId: 1,
    value: 3.8,
    period: "weekly",
    periodStart: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    periodEnd: new Date(),
    computedAt: new Date(),
  }
],
```

This structure already supports time-series recording of metric values, which can be extended to record failure intensity per period — directly enabling Laplace factor computation from application data.

---

## 11. Reliability Metrics Summary for MindFlow

| Metric | Value or Derivation |
|---|---|
| Natural unit | One user session (from page load to tab close) |
| λ system (estimated) | Sum of component failure intensities at current build |
| λ₁ (validateCheckIn) | Target: 0 for valid inputs |
| λ₂ (computeHealthScore) | Target: ≤ 0.002 per session |
| MTTF (computeHealthScore) | 1 / 0.002 = 500 sessions |
| MTTR | Time to identify fault in weighting formula + browser redeploy (hours) |
| MTBF | MTTF + MTTR |
| R(t) for 20 sessions at λ = 0.002 | e^(−0.002 × 20) ≈ 0.961 |
| Availability | Approaches 1.0 due to local-only storage architecture |
| Release threshold | λ / λF ≤ 0.5 for all four components |
| Trend analysis data source | `measurementResults` array with timestamped period records |

---
