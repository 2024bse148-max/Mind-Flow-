# Software Test Metrics
## MindFlow

---

## 1. What is a Test Case, Applied to MindFlow

### Concept

A test case is an instance of a use case composed of a set of test inputs, execution conditions, and expected results. Direct input variables control operations directly; indirect input variables influence results through propagation.

### Implementation in Code

MindFlow has five use cases, one per navigation tab. Each has clearly defined direct input variables:

| Use Case | Direct Input Variables | Expected Result |
|---|---|---|
| Daily Vibe Check-In | `selectedMood` (value 1 to 5, label string) | `checkInHistory` updated, streak incremented |
| Forum Post | `newPost.category` (nominal), `newPost.content` (string) | Post prepended to `forumPosts` array |
| Health Score Computation | `streakDays`, `vibeCheckIns`, `avgVibeScore`, `loginCount` | Composite score in range 0 to 100 |
| Goal Definition | `purpose`, `perspective`, `type`, `object` fields | Goal stored in `goals` array |
| Measurement Result | `metricId`, `value`, `period` | Result linked to goal metric |

The `VIBE_SCALE` constant is the formal specification of the entire valid input domain for the mood use case:

```javascript
const VIBE_SCALE = [
  { value: 1, label: "Terrible", emoji: "😢", color: "#ff6b8a" },
  { value: 2, label: "Down",     emoji: "😞", color: "#ff9a6c" },
  { value: 3, label: "Neutral",  emoji: "😐", color: "#ffd166" },
  { value: 4, label: "Good",     emoji: "🙂", color: "#a8d8a8" },
  { value: 5, label: "Great",    emoji: "😄", color: "#5ec4b1" },
];
```

The indirect input variable `avgVibe` is computed from `checkInHistory` and feeds into `computeHealthScore` without being entered by the user:

```javascript
const avgVibe = state.checkInHistory.reduce((a, b) => a + b, 0) / state.checkInHistory.length;
```

---

## 2. Estimating Number of Test Cases

### Concept

Test case count is constrained by both time and cost, selecting the minimum of:

```
N_time = (available time × available staff) / (average time per test case)
N_cost = available budget / (average cost per test case)
N = min(N_time, N_cost)
```

### Implementation in Code

The vibe check-in input domain can be enumerated exactly. There are 5 valid mood values, one no-selection state, and one corrupted label-value state — giving a minimum of 7 test cases before equivalence reduction is applied.

The forum post use case has 7 nominal category values:

```javascript
const SUPPORT_CATEGORIES = [
  "Anxiety", "Depression", "Stress",
  "Burnout", "Study Tips", "Relationships", "General Wellness",
];
```

Combined with empty vs. non-empty content and the submit action, the minimum forum test suite is 9 cases: 7 categories with valid content, empty content with any category, and submit without content.

The `computeHealthScore` function accepts four independent numeric inputs, each normalised to [0,100] before weighting:

```javascript
function computeHealthScore({ streakDays, vibeCheckIns, avgVibeScore, loginCount }) {
  const normStreak   = Math.min(streakDays    / 30, 1) * 100;
  const normVibe     = ((avgVibeScore - 1) / 4) * 100;
  const normLogins   = Math.min(loginCount    / 60, 1) * 100;
  const normCheckins = Math.min(vibeCheckIns  / 30, 1) * 100;
  ...
}
```

Each normalisation introduces at least two boundary points, giving a minimum of 8 boundary-focused test cases for this function alone.

---

## 3. Equivalence Classes

### Concept

A group of test cases is equivalent if they test the same operation and share the same bug-detection likelihood. One representative from each class is sufficient to exercise the relevant code path.

### Implementation in Code

The `ENGAGEMENT_TIERS` constant defines four equivalence classes for health score output:

```javascript
const ENGAGEMENT_TIERS = [
  { label: "Low",       min: 0,  max: 25,  color: "#ff6b8a" },
  { label: "Moderate",  min: 26, max: 50,  color: "#ffd166" },
  { label: "High",      min: 51, max: 75,  color: "#a8d8a8" },
  { label: "Excellent", min: 76, max: 100, color: "#5ec4b1" },
];
```

Any input combination producing a score of 30 is equivalent to one producing 45 — both fall in the Moderate tier and exercise the same tier-assignment branch. One representative test near each tier midpoint (12, 37, 62, 88) covers all four classes without redundancy.

For mood inputs, the 5 values fall into three behavioral equivalence classes:

| Equivalence Class | Members | Representative |
|---|---|---|
| Below neutral | Terrible (1), Down (2) | Down (2) covers both |
| Neutral | Neutral (3) | Neutral (3) |
| Above neutral | Good (4), Great (5) | Good (4) covers both |

The `validateCheckIn` function treats these classes uniformly — if Down passes validation, Terrible will too, since both follow the same label-to-value mapping logic.

All 7 `SUPPORT_CATEGORIES` are in one equivalence class from the submission logic perspective: none triggers special handling in `handlePostSubmit`, so one category representative suffices for testing that path.

---

## 4. Boundary Conditions

### Concept

Programs that fail with non-boundary values also tend to fail at boundaries. Boundary testing verifies that inequality conditions and counter variables behave correctly at their exact limits.

### Implementation in Code

The `validateCheckIn` function contains the most explicit boundary enforcement in the codebase:

```javascript
function validateCheckIn({ moodValue, moodLabel }) {
  const canonical = VIBE_SCALE.find(v => v.label === moodLabel);
  if (!canonical) return { valid: false, error: `Unknown mood label: "${moodLabel}"` };
  if (canonical.value !== moodValue)
    return { valid: false, error: `Homomorphism violation...` };
  if (moodValue < 1 || moodValue > 5)
    return { valid: false, error: `Ordinal out of range [1–5]: ${moodValue}` };
  return { valid: true, error: null };
}
```

The four boundary test cases for this function are:

| Input moodValue | Expected Outcome |
|---|---|
| 0 | Fail — below lower bound |
| 1 | Pass — at lower bound |
| 5 | Pass — at upper bound |
| 6 | Fail — above upper bound |

The `computeHealthScore` function applies clamping boundaries using `Math.min`:

```javascript
const normStreak = Math.min(streakDays / 30, 1) * 100;
```

The boundary test cases here are `streakDays = 29`, `streakDays = 30`, and `streakDays = 31` — the last two should produce identical normalised values (100), verifying the clamping boundary is inclusive.

---

## 5. Visible State Transitions

### Concept

Every user interaction causes a visible program state change. Tests should cover likely paths (activity diagram) and propagation effects across state variables (statechart diagram).

### Implementation in Code

MindFlow's state machine is driven by two top-level state variables:

```javascript
const [tab, setTab] = useState("dashboard");
const [state, setState] = useState(INITIAL_STATE);
```

The full visible state transition table:

| Current State | Trigger | Next State | Side Effects Propagated |
|---|---|---|---|
| Any tab | Click nav button | Selected tab rendered | `tab` variable updated |
| Vibe tab | Click emoji button | Mood selected, badge highlighted | `selectedMood` set, `validationMsg` cleared |
| Vibe tab, mood selected | Click "Log Today's Vibe" | Same tab, toast visible | `checkInHistory`, `journalsCompleted`, `streak` all updated |
| Vibe tab, no selection | Click "Log Today's Vibe" | Same tab, error toast | No state change to `state` object |
| Forum tab | Click category button | Category highlighted | `newPost.category` updated |
| Forum tab, content entered | Click "Post Anonymously" | Same tab, post visible | `forumPosts` prepended |
| Forum tab, empty content | Click "Post Anonymously" | Same tab, error toast | No state change |
| Any tab | Successful action | Toast visible for 3500ms then hidden | `toast` set then auto-cleared |

The toast lifecycle is a time-triggered transition requiring a timer-aware test:

```javascript
const showToast = (msg, ok = true) => {
  setToast({ msg, ok });
  setTimeout(() => setToast(null), 3500);
};
```

A test case for this transition must include an execution condition specifying that the assertion on toast absence runs after 3500ms has elapsed.

---

## 6. Test Coverage Metrics

### Concept

Coverage metrics include statement coverage (CVs), branch coverage (CVb), component coverage (CVcm), and GUI coverage (CVGUI).

**CVs = (statements tested / total statements) × 100%**

**CVb = (branches tested / total branches) × 100%**

### Implementation in Code

**GUI Coverage** — interactive elements across all tabs:

| Element Type | Tab | Count |
|---|---|---|
| Navigation buttons | All | 5 |
| Emoji mood buttons | Vibe | 5 |
| Log Vibe submit button | Vibe | 1 |
| Category selector buttons | Forum | 7 |
| Post textarea | Forum | 1 |
| Post Anonymously button | Forum | 1 |
| Create New Goal button | Goals | 1 |
| Total | | 21 |

Full CVGUI requires at least one test case activating each of the 21 elements.

**Branch Coverage** — key conditional branches:

```javascript
// validateCheckIn — 4 branches
if (!canonical) ...                     // unknown label
if (canonical.value !== moodValue) ...  // homomorphism violation
if (moodValue < 1 || moodValue > 5) ... // out of range (2 sub-branches)
return { valid: true, ... }             // all checks pass

// handleVibeSubmit — 2 branches
if (!selectedMood) ...                  // no mood selected
if (result.valid) ...                   // valid vs. invalid check-in

// handlePostSubmit — 1 branch
if (!newPost.content.trim()) ...        // empty content guard
```

Full CVb requires 9 test cases covering each branch at least once.

**Component Coverage** — three named components:

```javascript
function MoodSparkline({ history }) { ... }
function CircularScore({ value, color, size }) { ... }
function App() { ... }
```

All three render during a session covering the Dashboard tab (MoodSparkline and CircularScore appear there), so CVcm reaches 100% within two tab visits.

---

## 7. Test Pass, Failure, and Pending Rates

### Concept

```
Rtp  = (test cases passed  / total test cases) × 100%
Rtf  = (test cases failed  / total test cases) × 100%
Rtpend = (test cases pending / total test cases) × 100%
```

### Implementation in Code

The `validationMsg` state directly implements a pass/fail surface within the UI:

```javascript
{validationMsg.valid
  ? <span style={styles.validOk}>✅ Formal–Empirical homomorphism satisfied.</span>
  : <span style={styles.validErr}>❌ {validationMsg.error}</span>
}
```

For automated test execution:

- A **pass** is any vibe submission where `validateCheckIn` returns `{ valid: true }` for a correctly matched label-value pair from `VIBE_SCALE`.
- A **failure** is any case where a valid emoji button produces `{ valid: false }`, indicating a regression in the label-to-value mapping.
- A **pending** outcome applies to the toast auto-dismiss test — the assertion cannot be verified until the 3500ms timer fires, making it a time-deferred verification that may be marked pending if the test runner does not support async timers.

The forum empty-content guard provides a second failure class:

```javascript
if (!newPost.content.trim()) { showToast("Write something first!", false); return; }
```

A test case submitting an empty post should register a failure of the submission operation and a pass of the guard.

---

## 8. Test Case Allocation by Operation

### Concept

Test cases are distributed across operations proportionally to their occurrence probability. Critical and infrequent operations receive additional allocation regardless of probability.

### Implementation in Code

Operational profile and recommended test case allocation for MindFlow:

| Operation | Estimated Probability | Minimum Test Cases |
|---|---|---|
| Vibe check-in submission | 0.40 | 8 (all 5 moods, no selection, invalid value, boundary) |
| Dashboard view and render | 0.25 | 3 (initial render, post check-in update, streak display) |
| Forum post submission | 0.15 | 9 (7 categories, empty content, valid post) |
| Health score computation | 0.10 | 4 (one per engagement tier) |
| Goals tab render | 0.10 | 2 (existing goal render, create button click) |

The `validateCheckIn` function is the most critical operation because it is the guardian of the formal measurement homomorphism that the entire application is built upon. It should receive 2 to 4 additional test cases beyond the probability-based allocation, covering each of its distinct error paths:

```javascript
// Error path 1: unknown label
// Error path 2: label-value mismatch (homomorphism violation)
// Error path 3a: value below 1
// Error path 3b: value above 5
// Pass path: all valid
```

---

## 9. Software Testability

### Concept

A software system is testable if built-in test mechanisms can be activated from the external interface. Test controllability (TC) of a component is the mean of its independently determinable branch control points.

### Implementation in Code

MindFlow achieves high testability because all output states are expressed through named DOM elements that can be queried by any test runner:

```javascript
const [validationMsg, setValidationMsg] = useState(null);
const [toast, setToast]                 = useState(null);
const [selectedMood, setSelectedMood]   = useState(null);
```

Each of these state variables maps directly to a visible, independently determinable output node. The `validateCheckIn` function is fully independently determinable (ID-BCS): its branch control variables (`canonical`, `moodValue`) depend only on the direct inputs `moodLabel` and `moodValue` passed in — not on any prior application state. This gives `validateCheckIn` a test controllability score of TC = 1.0, the maximum achievable value, making it trivially testable in isolation.

The `computeHealthScore` function is similarly ID-BCS: all four inputs are passed explicitly, with no dependency on external state or prior execution history.

---

## Summary Table

| Test Metric Concept | MindFlow Implementation |
|---|---|
| Test case definition | Five use cases with defined direct inputs and expected state outcomes |
| Direct input variables | `selectedMood`, `newPost.category`, `newPost.content` |
| Indirect input variables | `avgVibe` (derived from history), composite health score |
| Equivalence classes | 4 engagement tiers, 3 mood behavioral groups, 7 nominal forum categories |
| Boundary conditions | Mood range [1,5] in `validateCheckIn`; `Math.min` clamping in `computeHealthScore` |
| Visible state transitions | 5-tab navigation, vibe log flow, forum post flow, toast lifecycle (3500ms) |
| GUI coverage elements | 21 distinct interactive elements across 5 tabs |
| Branch coverage targets | 4 branches in `validateCheckIn`, 2 in `handleVibeSubmit`, 1 in `handlePostSubmit` |
| Pass/fail reporting | `validationMsg` state surfaced via `validOk` and `validErr` styled spans |
| Test controllability | TC = 1.0 for `validateCheckIn` and `computeHealthScore` (fully ID-BCS) |

---

*MindFlow — Student Mental Health Measurement Theory App*
*Course: SWE 2204 — Software Metrics*
