# Knowledge Base Issues Report (Phase 1)

Generated: 2026-12-26  
Sources audited:
- `knowledge/raw/Eranad_Knowledge_City_Technical_Campus_Research_Report.pdf` (12 pages, research snapshot dated 2026-12-26)
- `backend/chatbot.db` (28 rows in `responses` table — **UNVERIFIED seed data**)
- `backend/intents.json` (27 intents, 366 patterns) and `backend/rules.py`

> All 24 files in `knowledge/processed/` currently carry `verified: false`. No college fact should be treated as approved for production RAG answers until confirmed by the user / official EKCTC documents. Note: conversational intents (`greeting`, `goodbye`, `fallback`) were intentionally excluded from `knowledge/processed/` because they are UI/assistant behaviours, not knowledge-base facts.

---

## 1. Conflicts Across Sources

| Topic | Raw PDF (`knowledge/raw/`) | Legacy Seed DB (`backend/chatbot.db`) | Status / Action |
| --- | --- | --- | --- |
| **Campus area** | Current facilities page: **40 acres**; older about/SSR text: **100 acres**; one SSR passage: **11 acres**. | `about_ekc`: **100-acre** integrated educational campus. | **Unresolved conflict.** Confirm whether 40/100/11 refer to EKCTC campus, the larger Eranad Knowledge City estate, or a developed parcel. |
| **Principal** | Current Principal Profile page names one Principal; 2022–23 yearly status report names a different Principal. | Not named. | Likely time-separated; confirm current office holder and appointment date. (Individual names omitted from both `knowledge/processed/` and `reports/`.) |
| **Course inventory** | 2022 SSR: **5 B.Tech branches**. Current website & 2026 KEAM prospectus: **8 B.Tech programmes**. Website also has a **BCA** department page. | `courses_offered`: Lists the **8 B.Tech** programmes (no BCA). | Expansion over time; confirm BCA approval/affiliation, intake, duration, fees, and admission route. |
| **Seat structure & intake** | 2026 KEAM prospectus: **360 total B.Tech seats** (Civil 60, CSE 60, ECE 60, Mech 30, S&F 30, AI&DS 30, CSBS 30, Cyber Security 60). 2025-labelled admission page has a separate quota table. | `seat_structure`: "Major branches generally have **30 Government, 21 Management, 9 NRI**." | **Do not mix.** 30/21/9 sums to 60 and does not cover 30-seat branches (Mech, S&F, AI&DS, CSBS) or prove 2026–27 splits. |
| **B.Tech eligibility** | 2025-labelled admission page: 50% Maths separately, 50% PCM (**or Computer Science if Chemistry is not studied**); Management quota 45% PCM. | `eligibility`: 50% Maths, 50% PCM; Management quota 45% aggregate. Omits CS substitution and year. | Confirm 2026–27 CEE Kerala prospectus criteria, CS substitution, and category relaxations. |
| **Recruiters** | Official placement page: IBM, Infosys, L&T, Wipro Technologies, TCS, CTS, HCL, Satyam Computers, Accenture, IBS, SunTech, Procsys, Avalon Technologies. | `placements`: TCS, Infosys, Wipro, **Bosch**. | **Bosch** is not in the raw PDF list. Verify active/recent recruiters and remove obsolete brands if needed. |
| **Scholarships** | 2022 SSR lists 10 categories (meritorious/subsidized, MCM, E-Grantz, AICTE full fee waiver, sports, entrance toppers, excellence, staff ward, local panchayat, lateral-entry). Current page speaks generally. | `scholarships`: Merit, AICTE Full Fee Waiver, E-Grants, **Minority**, Sports, Entrance Topper. | "Minority scholarships" appears in `chatbot.db` but is not explicitly named in the raw PDF summary. Verify current active schemes. |
| **Official contacts** | Mobiles: `+91 9744 50 00 40`, `+91 9446 00 98 24`, `+91 8086 33 11 55`. Landlines: `0483-3013666`, `0483-3013301`. Emails: `office@ekc.edu.in`, `gm@ekc.edu.in`. | `contact`: Only `+91 9744 500040`, `+91 9446 009824`, `office@ekc.edu.in`. | Confirm which numbers/emails are current public helpdesk contacts and add office hours. |
| **Unreachable intent** | PDF mentions research/IEDC briefly on department pages and SSR. | `research` row exists in `chatbot.db` (**28 rows**) but is **missing** from `intents.json` (**27 intents**). | Legacy bug; preserved as `knowledge/processed/research-and-innovation.md` (unverified). |

---

## 2. Outdated Items & Data-Quality Artifacts

- **Admission page labelled "Admissions 2025"** (while site nav advertises "ADMISSION 2026"): eligibility, quota split, Google Form route, cancellation refund note, and application fee (`₹2,500`) may be outdated for 2026–27.
- **2022–23 Yearly Status Report / AQAR**: past Principal, 60 full-time teachers headcount, and NAAC B+ (CGPA 2.64) validity window `26 Oct 2022 to 25 Oct 2027` (verify upcoming renewal/cycle status before Oct 2027).
- **2022 NAAC SSR**: five-branch inventory, historical scholarship criteria, **20.56% 5-year average placement rate**, KOHA/DDC library software description, and two NSS Technical Cells.
- **Anti-ragging committee PDFs**: linked documents are dated **2022–23** and **2023–24** (outdated for 2026–27).
- **EKC Brochure PDF**: 2024 upload; limited text extraction in the research pass.
- **Satyam Computers** listed on the placement page: historic brand name (acquired/merged years ago); confirm whether recruiter list is historical.
- **2026 event feed items** (ATHLON '26, Onam 2026, Origo 2K26, etc.): already past/historical relative to future queries.
- **Raw PDF formatting artifacts**:
  - `■2,500` on page 4 & 8: broken glyph for `₹` (`₹2,500` used in processed files with a note).
  - `L&T;` on page 5 & 8: HTML entity artifact (cleaned to `L&T`).
  - `https://ekctc.edu.in/approvel-letters/` on page 11: typo in the actual college website URL path.
  - Several official pages/PDFs were unreadable or inaccessible during the research pass (Student Code of Conduct PDF; Civil, Mechanical, Cyber Security, CSBS, Physical Education department pages).
  - **Low-reliability third-party sources** listed in PDF Section N (`shiksha.com`, `collegedunia.com`, `mrtruant.com`, `prokerala.com`, and a student-review site whose URL embeds a student's name): must **not** be ingested as authoritative policy.

---

## 3. Missing Topics (Not Verified in Either Source)

High-priority gaps before production chatbot launch:
1. **Official 2026–27 fee schedule**: programme-wise tuition (Gov/Merit, Management, NRI), BCA fees, university/special fees, refundable caution deposit, payment schedule, full refund rules for every quota.
2. **Hostel details**: capacity, room types, current vacancy (including 1st-year), hostel & mess fees, mess timings/menu, curfew/in-time, leave rules, warden office contact.
3. **Transport details**: bus routes, pickup/drop stops, timings, fares/pass fees, coordinator contact.
4. **BCA operational details**: affiliation/approval, duration, intake, eligibility, fees, admission route.
5. **Admissions operational details**: 2026–27 deadlines, notification, document checklist, reservation rules, lateral-entry criteria, current application fee.
6. **Academic calendar & exam operations**: official current calendar, KTU student portal direct URL(s), exam schedule, internal/external split, revaluation/answer-script/supplementary procedures and fees, official malpractice penalties.
7. **Office operations & certificates**: office working hours, accounts/exam/admission extensions, TC/bonafide/transcript application process, fees, turnaround times.
8. **Current regulatory approvals**: latest Mandatory Disclosure, AICTE approval letter (all 8 B.Tech codes + BCA if applicable), KTU affiliation/continuation order.
9. **Placement data**: audited batch-wise & branch-wise stats (eligible, placed, offers, highest/average/median package), verified active recruiter list, internship counts.
10. **Student Code of Conduct & policies**: actual text of Code of Conduct, Green Campus Policy, dress code, mobile-phone policy, leave rules, library timings/borrowing limits/fines, Wi-Fi/medical/accessibility/security procedures.
11. **Current student life & safety committees**: active clubs (NSS, IEDC, IEEE), meeting/joining steps, Anti-Ragging nodal officer & helpline, Students Grievance Committee, Women Development Cell / ICC, emergency contacts.
12. **Portal helpdesk**: Campus ERP (Linways) and EKC Connect login/password-reset steps.
13. **Education loans**: referenced in `backend/intents.json` / `rules.py`, completely absent from raw PDF and `chatbot.db`.

---

## 4. Personal Data Found in Raw Sources

Per `PROJECT_RULES.md` ("No personal data of students or staff in the knowledge base, except officially published office contacts"), **all individual personal names and student-name URLs below were excluded from `knowledge/processed/`**:

| Location in Raw PDF | Item Found | Category | Action Taken |
| --- | --- | --- | --- |
| Page 2 | 1 individual name (redacted) | Management / Chairman name | Omitted from processed KB and reports |
| Page 2, 5, 7, 9 | 1 individual name (redacted) | Current Principal name | Omitted from processed KB and reports (role referenced generically) |
| Page 2, 5, 7, 9 | 1 individual name (redacted) | Historical 2022–23 Principal name | Omitted from processed KB and reports |
| Page 4, 5 | 5 individual names (redacted) — CSE, AI & DS, ECE, Safety & Fire, Science & Humanities | Department HOD names | Omitted from processed KB and reports |
| Page 4 | 3 individual names (redacted) (+ note mentioning live individual faculty emails) | Individual faculty names | Omitted from processed KB and reports; do not scrape personal faculty emails |
| Page 5 | 1 individual name (redacted) | Placement Officer name | Omitted from processed KB and reports (unit/role referenced generically) |
| Page 11 | Third-party student review URL containing a student's full name (redacted) | **Student personal data** | **Completely excluded** from processed KB and reports; must never be ingested |

> **Decision confirmed (Phase 1 approval):** All personal names remain omitted from both `knowledge/processed/` and `reports/` for now; refer only to role titles and officially published office contacts.

Also note: `backend/main.py` logs raw user chat queries to `logs.db` with no PII scrubbing or retention limit. Phase 2+ must address privacy notice + minimizing/scrubbing personal data in query logs.

---

## 5. Claims You Must Confirm Before Phase 2 Verification

- [ ] **Courses:** Confirm all 8 B.Tech programmes are active for 2026–27, confirm BCA status (affiliation, intake, duration, eligibility, fees, admission route), and supply AICTE approval & KTU affiliation orders.
- [ ] **Seats:** Confirm 2026–27 approved intake (360 total? 60/60/60/30/30/30/30/60?) and exact Government / Management / NRI splits for **both** 60-seat and 30-seat branches (replacing the unverified 30/21/9 claim).
- [ ] **Fees:** Provide official 2026–27 tuition (by quota + BCA), application fee (still ₹2,500?), university/special fees, caution deposit, hostel/mess/transport charges, and complete refund policy.
- [ ] **Eligibility:** Confirm 2026–27 KEAM prospectus criteria (50% Maths + 50% PCM/CS? 45% Management? category relaxations?) and lateral-entry diploma eligibility.
- [ ] **Pass marks & grading:** Confirm exact internal minimum, external minimum, combined pass mark, grade table, SGPA/CGPA formula, credits, and year-back rules **per KTU scheme/batch** (see Section 6).
- [ ] **Activity points:** Confirm required total activity points, categories, caps, and lateral-entry exemptions **per KTU scheme/batch** (see Section 6).
- [ ] **Recruiters & placements:** Confirm current active recruiter list (including whether **Bosch** recruits and whether **Satyam Computers** should be removed), and supply audited batch/branch placement counts and salary stats (do not rely on the historic 20.56% SSR average).
- [ ] **Contacts & campus info:** Confirm active official phone numbers (`+91 9744 50 00 40`, `+91 9446 00 98 24`, `+91 8086 33 11 55`, `0483-3013666`, `0483-3013301`), emails (`office@ekc.edu.in`, `gm@ekc.edu.in`), office working hours, anti-ragging helpline/nodal officer, and official campus area (**40 vs 100 vs 11 acres**).

---

## 6. KTU Scheme / Batch Applicability (Academic Rules)

Neither `knowledge/raw/` nor `backend/chatbot.db` tags **any** academic rule with a KTU regulation scheme (e.g., **2015**, **2019**, or **2024** scheme) or student cohort (regular B.Tech vs lateral entry vs honours/minor vs BCA). This is critical because students from different batches follow different KTU ordinances simultaneously.

| Academic Rule | Claim Found (Source) | KTU Scheme / Batch Tagged? | What Must Be Confirmed |
| --- | --- | --- | --- |
| Minimum attendance | 75% per subject (`chatbot.db`, unverified) | **No — unspecified** | Exact threshold, condonation range, medical/duty leave rules for each active batch/scheme (2019, 2024, etc.). |
| Pass marks | "At least 50 marks to pass a subject" (`chatbot.db`, unverified) | **No — unspecified** | Internal/CIE minimum, end-semester/ESE minimum, combined pass mark, and lab pass criteria per scheme (2019 vs 2024 vs legacy 2015). |
| Credits & year-back / promotion | "Earn required credits to avoid year-back" (`chatbot.db`, unverified) | **No — unspecified** | Total degree credits, semester-to-semester promotion thresholds, and year-back rules per scheme & regular vs lateral entry. |
| Activity points | "100 activity points for degree award" (`chatbot.db`, unverified) | **No — unspecified** | Exact total required for **regular vs lateral-entry** students under 2019 vs 2024 schemes, plus category caps and proof submission rules. |
| Internal / external assessment | Attendance + assignments + internal tests; lab record/viva/exam (2022 SSR, historic) | **No — historical / unspecified** | Exact CIE:ESE ratio, number of series tests, and lab/project weightages per scheme. |
| Outcome Based Education (OBE) | Followed from 2018 (2022 SSR) | Historical (2018+) | Confirm continuity with current curriculum. |
| Grading scale & SGPA/CGPA | Mentioned in `intents.json`, absent from `chatbot.db` & PDF | **No — missing** | Official grade letters, grade points, and calculation formula per scheme. |
| Internships | Encouraged during vacations (`chatbot.db`, unverified) | **No — unspecified** | Mandatory internship/credit requirements per scheme (e.g., 2019 vs 2024). |
| Revaluation / supplementary | Mentioned in `intents.json`, absent from `chatbot.db` & PDF | **No — missing** | Procedures, eligibility, and timelines per current KTU exam regulations. |
