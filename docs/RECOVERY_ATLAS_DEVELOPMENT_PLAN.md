# Recovery Atlas development plan

**December 8, 2026**

Start with **“Find a meeting tonight”** on mobile. Someone deciding whether to leave home needs to know when the meeting starts, where to go and how to get in. An online visitor needs the right joining instructions before that same start time. Design the first release around these two decisions, then extend it to finding care and helping someone else.

## What the current app tells us

The production coverage endpoint returned **2,232,545 published listings**, including **71,375 AA**, **22,780 NA** and **1,223 SMART Recovery** listings on December 8. Those counts describe records. They cannot tell a visitor whether there is a suitable meeting nearby tonight. The app already offers Standard and Dark views, time filters, counted search alternatives, map highlighting, private saves, comparison, calendar export and an offline copy. The next investment should connect those features around a decision. [Live coverage](https://recoveryatlas.vercel.app/api/coverage) · [Reviewed release](https://github.com/Coding-Oafs/recovery-atlas-ma/tree/354e694b8533300dbff096438ee72cd5b22dc972)

| Observed in the released app | Why it deserves development time |
| --- | --- |
| The guided finder asks for a state, then directs nearby searchers back to the main form to enter a city or ZIP. | Someone can finish the guide and still be looking at statewide results. |
| A card uses a missing street address to label a result “Online.” An online card in the public homepage response read “Online · based in Online, US.” | Attendance format and address precision need separate labels. An addressless clinic can otherwise look like a telehealth option. |
| Card and detail links are built separately. The detail header points to the website for meetings, while a direct join link can appear farther down. The detail directions link also omits the city, state and ZIP that the card helper adds. | A clear destination label and one shared action builder can prevent an extra search or a trip to the wrong address. |
| A visitor can compare three resources, copy one listing link and print saved records. The comparison checklist clears on refresh. | A peer navigator still has to assemble a simple, portable first choice and backup for someone else. |
| A correction requires a written description of at least 15 characters. The admin review queue and source-refresh process already exist. | Reporting a wrong time or a broken joining link can be easier for both the visitor and the reviewer. |

[Guided finder](https://github.com/Coding-Oafs/recovery-atlas-ma/blob/354e694b8533300dbff096438ee72cd5b22dc972/src/components/guided-finder.tsx) · [Result cards](https://github.com/Coding-Oafs/recovery-atlas-ma/blob/354e694b8533300dbff096438ee72cd5b22dc972/src/components/directory.tsx) · [Action destinations](https://github.com/Coding-Oafs/recovery-atlas-ma/blob/354e694b8533300dbff096438ee72cd5b22dc972/src/lib/resource-links.ts) · [Details and corrections](https://github.com/Coding-Oafs/recovery-atlas-ma/blob/354e694b8533300dbff096438ee72cd5b22dc972/src/components/resource-detail.tsx) · [Comparison](https://github.com/Coding-Oafs/recovery-atlas-ma/blob/354e694b8533300dbff096438ee72cd5b22dc972/src/components/shortlist-tools.tsx)

## Delivery order

The schedule assumes one full-stack engineer, part-time design and QA, and a directory reviewer for the data pilot. Partner participation and source permissions determine the pilot's release date.

| When | Deliverable | Release decision |
| --- | --- | --- |
| Week 1 | Benchmark the current mobile journey. Fix format labels, directions and quick-action translation. | Ship the corrections independently as soon as card, detail and Spanish-language fixtures agree. |
| Weeks 2–3 | Release the “tonight” finder and redesigned meeting cards to a preview cohort. | Expand after visitors can find and explain how to attend a suitable meeting and retry a failed search without losing their place. |
| Weeks 4–5 | Bring the new action hierarchy to care listings. Add a printable or copyable first choice and backup. | Release when a recipient can use the handoff without an account, the sender's device or a map. |
| Weeks 6–8 | Pilot structured corrections, prioritized review and local coverage reporting in two contrasting areas. | Expand when a named reviewer can sustain the queue and a sample audit shows better information. |

### 1. Find a meeting tonight

Put **Find a meeting tonight** beside the existing search. Ask for a city or ZIP in the same flow, with optional device location and an equally visible online choice. Show the selected place and the actual evening window in local time. If that window has passed, offer the next morning or online options and let the visitor choose. Keep the general directory and advanced filters a tap away.

Lead each card with the name, fellowship, **next scheduled time with zone**, and attendance format. Follow with the detail that determines whether the person can go. For an in-person meeting that may be a published entrance or address. For an online meeting it may be whether a direct join link exists. Put the corresponding action immediately below. Keep Save and Compare accessible as secondary actions. Give a hybrid meeting both ways to attend. Retain the source and review date in a consistent, readable position.

**Example card using fictional data**

> **Tuesday Night Beginners** · AA
>
> **Tonight, 7:00 PM ET** · In person · 1.2 mi from your search
>
> Community center, side entrance on Oak Street
>
> **Get directions**　·　Meeting details　·　Save

**Implementation.** Reuse the location resolver, meeting occurrence calculator, search filters and directory navigation state. Define the evening interval once in the selected time zone, apply it to the list and map, and keep a stable ordering time across pages. Keep the current query visible during retry. Label approximate distances and avoid showing “0 matches” while a request is pending. Offer a counted online or wider-radius alternative when the applied query returns empty. Require an explicit choice before changing the visitor's criteria.

**Acceptance.** From the homepage a guest can enter a ZIP, select tonight, and reach a valid directions or joining action. An addressless in-person listing displays “Address not reported.” Cancelled occurrences stay excluded, hybrid listings retain one identity, and a national online meeting works without geolocation. On mobile, opening a result on page two, closing it, changing map view and retrying a failed request preserves the filters and returns to the same listing. Verify a late-evening search and a daylight-saving boundary with fixed clocks.

### 2. Help people contact care

Give care listings a different first screen from meeting listings. Lead with the service, location or reported telehealth format, and the best sourced way to contact it. Show **Call intake** only for a documented intake number, **Call listed number** for a general contact, or **Visit provider website** when that is the available path. Reuse the existing intake questions and surface the two most relevant ones, such as whether a referral is required and whether the specific service accepts the caller's plan.

Move dated payment evidence beside the contact action. Show the applicable plan, service, restriction and date when documented. A visitor who selected a plan should see which detail still needs confirmation. The current non-meeting card specifically checks for MassHealth and otherwise shows a generic payment message. Replace that branch with the same evidence rules in every state. Preserve official-source access and separate records with missing evidence from documented filter matches.

**Acceptance.** Test a facility with product-specific restrictions, a registry-only provider with a general number, and an addressless provider with no reported telehealth. A reader can distinguish the contact type, explain what still needs confirmation, and find an alternate contact when one exists. The English and Spanish controls identify the same destinations. Source-language text remains labeled.

### 3. Give someone a first choice and a backup

Extend the existing comparison tray with **Make a plan** for one to three public listings. Let the visitor choose the first option and reorder backups. Preview a plain-text or print version with the selected occurrence and time zone, address or joining instructions, contact, one practical access detail when known, and a public listing link for updates. This gives a family member something usable by text and a peer navigator something usable on paper.

Reuse public listing links, the print exporter and the occurrence calculation. Generate the handoff on demand and let the visitor choose what to copy or print. Include the preparation date. Keep account details, search origin, checklist state and personal notes out of the handoff. Label official public joining instructions clearly and omit private meeting credentials. Start with copy and print so recipients do not need an app or shared account.

**Acceptance.** A guest selects two options and prints a legible one-page handoff for the standard two-listing fixture. A recipient in another time zone can interpret the date and time, find the backup, and reopen either listing. Missing numbers, cancellations and unavailable listings produce explicit messages. Refreshing a public link resolves its current published status.

### 4. Make it easier to correct a listing and see where coverage is thin

Place **Wrong time**, **Wrong address**, **Joining link failed** and **Contact changed** beside the detail each one describes. Selecting a reason should be enough to submit a report. Offer an optional public source or note. In the existing admin queue, combine repeat reports for the same listing and field, retain the review history, and show the source and last relevant check. A reviewer decides what changes. Mark a service as closed only when a reviewer has evidence for that specific change.

Pilot a coverage table by county and fellowship that shows distinct published meetings, source dates, and the share with a usable address or joining path. Keep nationally accessible online meetings in a separate row. The current county search uses a representative center and radius. For county reporting, assign reliable physical locations to boundaries, record the boundary edition, and keep ambiguous locations unassigned. This prevents users in one county from mistaking a nearby county's listings for local coverage.

Start in Greater Boston and Alameda County, where there is already interest in validating local meeting lists. Choose one source and fellowship per area after checking the publisher's current terms, refresh method and review capacity. Use PDFs as dated comparison material when appropriate. Retain distinct meetings at the same venue and route potential duplicates to review. Show an official local finder wherever the pilot has weak coverage.

**Acceptance.** Import the same source twice without creating duplicate records. A failed refresh leaves published records intact. Reviewers can resolve repeated reports once and trace the revision. For each pilot, review 20 sampled records against the publisher and publish the denominator, unresolved cases and last check date alongside the pilot results.

## Measure value and decide what ships next

| Question | Method | Proposed target |
| --- | --- | --- |
| Can someone find a meeting they could attend? | Run the same scenario before and after with a guest on a phone using a fictional ZIP. Stop when they identify a matching time, format and correct next action. | At least 4 of 5 participants finish unaided in 60 seconds. Record misses as well as the median. |
| Can someone contact the right place for care? | Ask participants to identify whom they would call and what payment or access detail needs confirmation. | At least 4 of 5 identify both correctly. Fix any interface wording that implies guaranteed coverage. |
| Can someone use the handoff? | Give the printed or copied output to a different reader with no account or prior context. | At least 4 of 5 identify the first choice, backup and next action unaided. |
| Are listings becoming more actionable? | Compare pilot samples before and after. Count entries with a sourced next action, report age of the oldest unreviewed high-impact correction, and distinguish unresolved from corrected. | Improve the documented-action share from baseline and review at least 90% of wrong-time, address and joining-link reports within 7 days during the staffed pilot. |

Use these small rounds to find and fix friction before release. Recruit people using the app for themselves, people helping someone else, and peer navigators. Include a Spanish-language journey and a screen-reader journey. Use fictional scenarios and keep aggregate task observations. The endpoint of a test is the participant correctly identifying an action, before they contact a real service.

**Engineering release checks.** Start from current GitHub `main`. During this review the local checkout was at `768b418`, while the public deployment and GitHub matched at `354e694`. Use the existing unit suite, typecheck, data check, production build and Playwright mobile Chromium, WebKit and desktop projects. On preview, exercise the database-backed path and snapshot fallback with a failed search, blocked map tiles, denied location and Back from page two. Verify that the list stays usable, focus returns to the triggering control, and long Spanish labels fit at 320 CSS pixels in both themes. Compare search response times on the same representative queries before and after. If latency regresses, profile the query before changing pagination.

**First implementation ticket.** Unify the card and detail action builder. Derive attendance from reported format, use the full published address for directions, distinguish direct joins from publisher instructions, and translate action text and accessible labels. Cover in-person, online, hybrid and addressless fixtures. This is an independently shippable fix and the foundation for the redesign.

**Next candidates after the pilot.** If transit repeatedly blocks otherwise suitable choices, pilot an **Arrive by meeting time** transit link for venues with reliable addresses. If repeat visitors miss changes, add **What changed since I saved this?** when they open saved listings, using reviewed changes to time, venue or joining instructions. Prioritize the one that addresses the larger observed problem.
