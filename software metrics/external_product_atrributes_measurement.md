# Measuring External Product Attributes in MindFlow

## What External Quality Means

The PDF classifies software quality by observation into two types: **internal quality**, which concerns the product while it is being produced, and **external quality**, which is the final product quality as experienced by users at runtime. MindFlow targets external quality exclusively. Every measurement in the app is derived from the behaviour of the running system, matching ISO 9126 Part 2's definition of an external metric as one applicable to an executable software product during testing or operation.

---

## Quality Models Applied

### McCall's Model

McCall organises quality into three element types. **Quality Factors** describe the external view of the software as seen by users. **Quality Criteria** describe the internal view as seen by developers. **Quality Metrics** provide the scale and method for measurement.

MindFlow expresses this three-level structure directly. The user-facing tabs (Dashboard, Vibe, Scores) represent quality factors. The `VIBE_SCALE` and `ENGAGEMENT_TIERS` constants are the criteria. The actual measurement functions (`validateCheckIn`, `computeHealthScore`) are the metrics layer.

### CUPRIMDA Model

The PDF presents the CUPRIMDA model (Kan, 1995) as quality parameters for fitness: Capability, Usability, Performance, Reliability, Installability, Maintainability, Documentation, Availability. MindFlow's Health Score formula covers the measurable subset of these. Streak days track availability and reliability. Login count tracks performance engagement. Journal and check-in counts track usability and capability. These are the same CUPRIMDA attributes the PDF uses in its customer satisfaction correlation matrix example, where usability scored the highest correlation (0.61) with overall satisfaction and reliability carried the highest regression coefficient (1.216).

### ISO 9126

ISO 9126 defines six quality characteristics, each refined into sub-characteristics. The relevant ones in MindFlow are:

**Reliability** via maturity and fault tolerance. The streak counter measures continuity of correct operation. The `validateCheckIn` function implements fault detection: it catches homomorphism violations and rejects invalid mappings before they corrupt the measurement record, analogous to the fault tolerance sub-characteristic defined as maintaining performance in cases of software faults.

**Usability** defined as the effort needed for use and individual assessment of that use. The emoji selector and one-tap check-in flow are designed to minimise interaction effort. The PDF's formula `UA = (naf / nrf) × 100%`, where naf is available functions and nrf is required functions, is reflected in the Goals tab tracking whether defined metrics are being populated against their targets.

**Efficiency** covering time behaviour and resource behaviour. Login count and session frequency are direct measurements of how actively the system's resources are being used relative to the intended usage pattern.

**Maintainability** measured through system recovery time (Trc), service degradation rate (Rsd), and time to switch (Tsw). The Health Score's streak component is a proxy for Trc: a broken streak signals a recovery event. The `computeHealthScore` function normalises streak against a 30-day baseline, treating zero as the failure state the formula `Trc = τr − τf` would quantify in a production system.

---

## ISO 9126 Quality Lifecycle

The PDF states that internal metrics do not rely on software execution, external metrics are applied to running software, and quality-in-use metrics are applied when the final product is used in real conditions. It further states that internal quality determines external quality, and external quality determines quality in use.

MindFlow implements all three phases. The constants block (`VIBE_SCALE`, `MEASUREMENT_SCALES`, `GQM_CATEGORIES`) is the internal phase: static structure defined before execution. Every user interaction that writes to `checkInHistory`, `logins`, `journalsCompleted`, or `resourceViews` produces an external metric from the running product. The Health Score computed from those inputs and rendered in the Scores tab is the quality-in-use output, the aggregated view a manager would use to assess overall product engagement quality.

---

## Measuring Customer Satisfaction

The PDF dedicates a section to measuring customer satisfaction using five-point scales, sampling methods, and regression analysis. MindFlow's Vibe check-in is a direct implementation of the five-point satisfaction scale the PDF describes (very satisfied / satisfied / neutral / dissatisfied / very dissatisfied), mapped here to Great / Good / Neutral / Down / Terrible with φ values 5 through 1.

The PDF's example regression analysis ranks CUPRIMDA attributes by their regression coefficient against overall satisfaction: reliability (1.216), usability (0.701), availability (0.481). MindFlow's health score weighting reflects this ordering. Streak days, the closest proxy for reliability and availability, carry the highest weight (0.40). Average vibe, the usability signal, carries the second highest (0.35). Logins and check-ins carry lower weights (0.15, 0.10), consistent with documentation and installability ranking lowest in the PDF's regression table.

The PDF also presents Babich's market share model showing that a satisfaction advantage compounds into dominant market share over time. The Scores tab surfaces this competitive logic by showing the engagement tier alongside the numeric score, making relative performance visible rather than just the absolute count.

---

## Accuracy as a Functionality Sub-characteristic

The PDF defines accuracy as the degree to which a component produces specified outputs when given specified inputs. Its prescribed measurements include number of faults per phase, fault rate, and age of open problem reports.

`validateCheckIn` directly implements accuracy measurement for the check-in feature. It verifies that the empirical input (a selected mood label) produces exactly the specified numeric output (the correct φ value). Any deviation is reported as a fault with the message "Homomorphism violation: [label] should map to [expected], got [actual]." This is the accuracy sub-characteristic of the Functionality characteristic being measured at runtime, producing the fault count the PDF prescribes as its measurement method.

---

## Security as a Functionality Sub-characteristic

The PDF defines security as preventing unauthorised access and provides a measurement formula: `Lsc = nt / nint` where nt is successful intrusions and nint is total attempts, with values ranging from 0.1 at Level 1 (firewalls) down to 10⁻⁷ to 10⁻⁹ at Level 4 (intrusion protection).

The Support Circle forum implements nominal-scale categorisation with no persistent identity linking posts to users. The `flagged` boolean on each post models the intrusion detection component: flagged content represents a successful policy violation (nt) against the total post volume (nint), giving a direct Lsc analogue for content security measurement.

---

## Portability

The PDF defines portability using a degree of portability formula: `DP(su) = 1 − (Cport(su, e2) / Crdev(req, e2))`, where DP reaches a maximum of 1 when porting cost is zero and is cost-effective only when positive.

The React component with inline styles and no external stylesheet dependencies implements this principle structurally. All layout, colour, and spacing values are defined as JavaScript objects within the single file, meaning the porting cost to a new environment (Cport) approaches zero. The entire application runs without a build step or external asset pipeline, maximising DP as the PDF defines it.
