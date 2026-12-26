# Removed Claims from `knowledge/processed/`

Date: 2026-12-26  
Purpose: Record of all sections, bullets, sentences, and qualifiers removed during pre-Phase 3 cleanup (unverified seed data, conflicting claims, historical records, missing/unconfirmed sections, and reader-confirmation instructions). No personal names are included.

---

## `about-ekctc.md` (remains `verified: true`)
- **Removed (historical):** `- **Institution Type:** Affiliated, co-educational, rural, self-financing technical campus (per the 2022–23 yearly status report).`
- **Removed (historical sentence):** `The 2022 SSR notes previous affiliation to the University of Calicut.`
- **Removed (historical / dated):** `- **Accreditation (dated):** NAAC grade B+, CGPA 2.64, valid from 26 October 2022 to 25 October 2027 (per the 2022–23 yearly status report).`
- **Removed (historical):** `- **Vision (2022 SSR):** To be a world-class technological hub of excellence in rural Kerala, imbibing values and virtues and moulding students for sustainable development.`
- **Removed (historical):** `- **Mission (2022 SSR):** Provide quality and affordable engineering/technology education and prepare students with employable skills, professional responsibility, social commitment and leadership.`
- **Removed (conflicting + confirm):** `- **Leadership:** Public sources name a current Principal on the Principal Profile page and a different Principal in the 2022–23 report (individual names omitted here pending verification policy). Confirm the current office holder directly with the college office.`
- **Removed section (`Unresolved / Conflicting Details`):**
  - `- **Campus Area:** Published institutional sources disagree — the current facilities page states **40 acres**, older about/SSR wording (and backend/chatbot.db seed data) states **100 acres**, and one passage in the 2022 SSR states **11 acres**. Do not quote a single figure as confirmed until verified by the institution.`
- **Removed section (`Unverified Seed Data Note`):**
  - `backend/chatbot.db (about_ekc) describes EKCTC as the flagship project of Eranad Knowledge City managed by Al-Hind Educational and Charitable Trust on a "100-acre integrated educational campus." Treat this as unverified seed data.`

## `contact-and-location.md` (remains `verified: true`)
- **Removed (historic reports mixed into bullet):**
  - `- **Landline Numbers (historic reports / 2026 KEAM prospectus):**`
    - `0483-3013666`
    - `0483-3013301` (listed alongside `0483-3013666` in the 2026 KEAM prospectus)
- **Removed section (`Missing / Unconfirmed Details`):**
  - `- Office working hours, accounts/exam/admission office extensions, and certificate turnaround times were **not verified** in the public sources reviewed. Confirm working hours directly before visiting.`

## `ktu-overview.md` (remains `verified: true`)
- **Removed (historical):** `- **Previous Affiliation:** The 2022 SSR notes EKCTC was previously affiliated to the University of Calicut.`
- **Removed (historical):** `- **Role:** Curriculum and syllabus for EKCTC's affiliated engineering programmes are provided by KTU (per the 2022 SSR).`
- **Removed section (`Unverified Seed Data`):**
  - `The following claims come only from the legacy chatbot.db seed database and were **not independently verified** in knowledge/raw/:`
  - `- KTU is a state public university established in 2014 by the Government of Kerala.`
  - `- KTU is approved by UGC and AICTE and follows a credit-based academic system.`
  - `Verify KTU's official founding/act details, headquarters, governance, and current approval/continuation order for EKCTC before treating these as confirmed.`

## `courses-and-departments.md` (remains `verified: true`)
- **Removed qualifier (2025-labelled admission page):** `(4 years / 8 semesters per 2025-labelled admission page)` from the `B.Tech Programmes` heading.
- **Removed (historical):** `Historical note: The 2022 NAAC SSR listed five B.Tech programmes; the expanded list reflects programme growth over time.`
- **Removed (unconfirmed):** `- **Unconfirmed:** BCA intake, exact duration, fees, eligibility, admission route, and current approval/affiliation details were **not verified** in the inspected public sources. Do not infer BCA rules from B.Tech rules.`
- **Removed (incomplete extraction):** `- **Physical Education:** Listed on the current website; full details were not extracted in this research pass.`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `- Current AICTE approval letter and current KTU affiliation/continuation order covering all programme codes.`
  - `- Readable, up-to-date department descriptions for Civil Engineering, Mechanical Engineering, Cyber Security, CS & Business Systems, and Physical Education.`
  - `- Verified department directory and official department office contacts.`

## `seat-structure-and-intake.md` (remains `verified: true`)
- **Removed qualifier (confirm instruction):** `(mirror inspected; confirm against official CEE Kerala copy)` from the 2026 KEAM prospectus intro sentence.
- **Removed (advisory):** `*Note:* Intake can change by academic year and category. Do not treat these figures as permanent capacity.`
- **Removed section (`Quota Split Caution`):**
  - `- Do **not** mix the 2026 KEAM prospectus programme intake table with the quota-breakdown table on the college's admission page, which carries a **"2025" banner** and may refer to a different admission year.`
  - `- **Unverified Seed Data (backend/chatbot.db, intent: seat_structure):** States that seats are divided into Government, Management, and NRI quotas and that "major branches generally have 30 Government seats, 21 Management seats, and 9 NRI seats." This 50% / 35% / 15% split (matching a 60-seat intake) is **not verified** for 30-seat branches or for 2026–27 allotments.`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `- Verified 2026–27 Government/Merit, Management, and NRI seat splits for both 60-seat and 30-seat B.Tech branches.`
  - `- Current AICTE approval letter confirming approved intake per programme code.`
  - `- Current BCA approved intake.`

## `eligibility-and-admissions.md` (remains `verified: true`)
- **Removed (conflicting + confirm):** `*Caution:* The college's official admission page inspected during research carries a **"Admissions 2025"** banner, while the main site navigation advertises **"ADMISSION 2026"**. Verify all 2026–27 criteria against the current CEE Kerala KEAM prospectus and the college admissions office.`
- **Removed section (`B.Tech Eligibility (from 2025-labelled admission page — verify for 2026–27)`):**
  - `- Higher Secondary / VHSE Kerala or equivalent.`
  - `- **50%** in Mathematics separately, and **50%** in Mathematics, Physics, and Chemistry together (or Computer Science if Chemistry is not studied).`
  - `- **Management Quota note (2025 page):** 45% in Mathematics, Physics, and Chemistry together.`
  - `- **Lateral Entry:** A lateral-entry route is reflected in Kerala admission records, but current eligibility conditions (e.g., diploma qualification/marks) were **not verified** in the sources inspected.`
- **Removed bullets from `Admission Routes and Application Process`:**
  - `- **Online Application (2025 page):** Candidates could apply online using a linked Google Form on the official admission page.`
  - `- **Application Fee (2025 page — unverified for 2026–27):** The 2025-labelled admission page states an application fee of **₹2,500** (note: rendered as ■2,500 in the raw PDF due to a font glyph issue; confirm the exact currency/amount for 2026–27).`
  - `- **Management & NRI Admissions:** Follow applicable KTU, AICTE, and college guidelines (per unverified chatbot.db seed note). Vacancy status, application windows, and verification requirements must be confirmed directly with the admissions office.`
- **Removed section (`Unverified Seed Data`):**
  - `- eligibility: Repeats 10+2 with 50% in Maths and 50% aggregate in PCM, and 45% aggregate for Management quota "as per KTU norms." (Omits the Computer Science substitution noted on the 2025 official page and does not specify the academic year.)`
  - `- admission_process: States admissions are mainly based on KEAM ranks for Government quota and merit-based selection for Management/NRI quotas.`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `- Current 2026–27 admission notification, deadlines, and application fee.`
  - `- Authoritative document checklist required at joining.`
  - `- Current lateral-entry and BCA admission eligibility/process.`
  - `- Reservation/relaxation rules by category.`

## `fees-and-refunds.md` (set to `verified: false` — no facts remain)
- **Removed section (`Current Status`):**
  - `**No current, official, complete 2026–27 fee schedule was verified** in the inspected institutional sources.`
  - `- Do **not** rely on third-party education portals (such as Shiksha, CollegeDunia, or ProKerala) for definitive fee amounts; they disagree and may conflate government quota, management quota, hostel fees, and different academic years.`
- **Removed section (`Dated / Partial Information Found`):**
  - `- **2025 Application Fee (not verified for 2026–27):** The admission page labelled 2025 states an application fee of **₹2,500** (raw PDF shows ■2,500 due to a font glyph issue).`
  - `- **2025 Cancellation Refund Note (Management & NRI only):** The 2025-labelled admission page includes a note on refunds after cancellation for Management & NRI admissions, less application/processing charges. Complete refund terms for every quota were not established.`
- **Removed section (`Unverified Seed Data`):**
  - `States that B.Tech tuition fees vary by quota — Government quota fees are regulated by the state, while Management and NRI quota fees differ — and exact details are available during admission.`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `Contact the admissions/accounts office directly for:`
  - `- Programme-wise tuition fees (Government/Merit, Management, NRI) and BCA fees.`
  - `- University fees, special fees, and refundable caution deposit.`
  - `- Hostel, mess, and transport fees.`
  - `- Payment schedules, instructions, and complete refund policy for all quotas.`

## `scholarships-and-financial-aid.md` (remains `verified: true`)
- **Removed unconfirmed clause:** `, but the inspected public content does not provide a complete current list, award amounts, or eligibility criteria.`
- **Removed section (`Historical Schemes Listed in 2022 NAAC SSR (treat as dated, not guaranteed current)`):**
  - Meritorious / subsidized fee scholarship; Merit-cum-Means (MCM) scholarship; E-Grantz; AICTE full fee waiver; Sports scholarship; Entrance toppers fee scholarship; Excellence scholarship; Staff ward scholarship; Local panchayat excellence scholarship; Lateral-entry scholarship.
  - `*Caution:* The 2022 SSR describes historical eligibility/benefit criteria (such as academic performance and income thresholds for MCM). Treat these as historic policy text, not guaranteed 2026–27 eligibility.`
- **Removed section (`Unverified Seed Data`):**
  - `Lists Merit scholarships, AICTE Full Fee Waiver, E-Grants, Minority scholarships, Sports scholarships, and Entrance Topper scholarships. Note: "Minority scholarships" appears in chatbot.db but is not explicitly listed by that name in the raw PDF summary.`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `- Current active scholarships, award amounts, income/academic thresholds, application deadlines, and renewal rules.`
  - `- Education loan facilitation details (referenced in legacy intents.json / rules.py, not covered in the raw PDF).`

## `ktu-academics-and-grading.md` (set to `verified: false` — no facts remain)
- **Removed (confirm):** `*Scheme / Batch Caution:* Neither the raw PDF nor backend/chatbot.db specifies **which KTU regulation scheme or admission batch** (for example, 2015, 2019, or 2024 scheme; regular vs lateral entry) applies to these rules. Verify against the official KTU regulation handbook for the student's specific batch.`
- **Removed section (`Historical Institutional Evidence (2022 NAAC SSR)`):**
  - `- Curriculum and syllabus are provided by KTU.`
  - `- The institution reports following **Outcome Based Education (OBE)** from 2018.`
- **Removed section (`Unverified Seed Data`):**
  - `The following claims come only from backend/chatbot.db and are **not verified** in knowledge/raw/:`
  - `- KTU follows a credit-based system.`
  - `- Students must score **at least 50 marks** to pass a subject. *(Scheme/batch unspecified; internal vs external minimum breakup is not stated.)*`
  - `- Students must earn required credits to avoid a year-back. *(Exact credit thresholds per semester/year and scheme are not stated.)*`
  - `- Students must complete **100 activity points** for degree award. *(See activity-points.md; scheme/batch/lateral-entry applicability is not stated.)*`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `- Official grading scale (letter grades, grade points), SGPA/CGPA calculation formula, and total credits required for graduation per KTU scheme/batch.`
  - `- Scheme-specific pass criteria (internal minimum, end-semester minimum, combined minimum).`
  - `- Scheme-specific credit/promotion/year-back rules for current batches.`

## `attendance-rules.md` (set to `verified: false` — no facts remain)
- **Removed (unverified/confirm):** `*Scheme / Batch Caution:* The sources reviewed do **not** specify which KTU scheme/batch these rules apply to, nor do they provide current official condonation or medical-leave policies.`
- **Removed section (`Unverified Seed Data`):**
  - `- States that KTU mandates a **minimum of 75% attendance in each subject** to be eligible for semester examinations.`
- **Removed section (`Raw PDF Status`):**
  - `- The 2022 NAAC SSR notes attendance is part of internal assessment (historical institutional description).`
  - `- The raw PDF explicitly states that **exact current attendance thresholds and condonation rules must be sourced from current KTU regulations and current college circulars**.`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `- Exact minimum attendance threshold per KTU scheme/batch (regular, honours/minor, lateral entry).`
  - `- Attendance shortage / condonation percentages, fee/approval workflow, medical/duty leave rules, and exam debarment rules.`

## `activity-points.md` (set to `verified: false` — no facts remain)
- **Removed (unverified/confirm):** `*Scheme / Batch Caution:* The sources reviewed do **not** specify which KTU regulation scheme or entry type (regular B.Tech vs lateral entry; 2015, 2019, or 2024 scheme) this requirement applies to.`
- **Removed section (`Unverified Seed Data`):**
  - `- States that KTU requires students to earn **100 activity points** through NSS, sports, cultural activities, technical events, hackathons, or entrepreneurship initiatives.`
- **Removed section (`Raw PDF Status`):**
  - `- The research report does **not** verify activity point totals, categories, caps, or submission workflows.`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `- Scheme/batch-specific required total activity points (including lateral-entry/transfer exemptions if any).`
  - `- Approved activity categories, point allocations, maximum points per category, documentary proof rules, and submission deadlines via the college / KTU portal.`

## `exams-and-assessment.md` (remains `verified: true`)
- **Removed (historical):** `Assessment Structure (2022 NAAC SSR — historical)` and sub-bullets (theory internal assessment, laboratory assessment, project assessment).
- **Removed (historical):** `Internal Exam Grievance Escalation (2022 SSR — historical): Concerned teacher → class tutor → HOD → institutional grievance committee → university-level route if unresolved.`
- **Removed section (`Unverified Seed Data`):**
  - `- States that KTU conducts internal assessments and end-semester examinations, and internal plus external marks together determine subject results.`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `- Current internal vs external assessment weightages per KTU scheme/batch (2015 / 2019 / 2024).`
  - `- Number of internal tests per semester, exam hall rules, current exam schedules, supplementary exam procedures, and official malpractice penalties.`

## `results-and-portals.md` (remains `verified: true`)
- **Removed (unverified sentences):** `Login requirements, password-reset steps, and helpdesk contacts were **not verified**.` and `Login/support details were **not verified**.`
- **Removed section (`Unverified Seed Data`):**
  - `- results: Students can check semester examination results through the official KTU student portal using their login credentials.`
  - `- student_portal: The KTU student portal is used for exam registration, result viewing, course registration, and other academic services.`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `- Verified direct URL(s) for the KTU student portal and official instructions for login/password resets.`
  - `- Revaluation, answer-script copy, and supplementary examination registration procedures and fees.`
  - `- Certificate application workflows (Transfer Certificate, Bonafide Certificate, transcripts, marklists) and turnaround times.`

## `campus-facilities.md` (remains `verified: true`)
- **Removed (conflicting + confirm):** `- **Campus Area (conflicting sources):** Current facilities page states **40 acres**; older about/SSR wording states **100 acres**; one SSR passage states **11 acres**. Unresolved — confirm with the college office.`
- **Removed (historical):** `- **2022 SSR also describes:** Administration and academic blocks, workshops, principal/administrative offices, classrooms, staff rooms, faculty quarters, and seminar halls.`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `- Gym equipment, medical clinic/staff timings, Wi-Fi access policy, parking capacity, accessibility provisions, and security/emergency procedures.`

## `library.md` (remains `verified: true`)
- **Removed section (`Historical Note (2022 NAAC SSR)`):**
  - `- Reports that the central library was automated with **KOHA** software and uses **DDC** (Dewey Decimal Classification). Verify whether this system is still in use.`
- **Removed section (`Unverified Seed Data`):**
  - `- States the college has a well-equipped central library with textbooks, reference books, journals, and digital learning resources.`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `- Current library opening/closing hours.`
  - `- Borrowing limits, loan duration, overdue fine rules, and digital subscription/e-book access steps.`
  - `- Current automation software and library staff contact.`

## `hostel.md` (remains `verified: true`)
- **Removed (historical parenthetical):** `(men's and women's hostels also mentioned in the 2022 SSR)`
- **Removed section (`Unverified Seed Data`):**
  - `- States separate hostels are available for boys and girls with essential facilities, safety measures, and a disciplined residential environment.`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `Contact the college/hostel office for:`
  - `- Hostel capacity, room types, and current vacancy status (including for first-year students).`
  - `- Current hostel and mess fees, caution deposit, and refund terms.`
  - `- Mess menu and timings.`
  - `- Hostel rules, curfew/in-time, leave procedure, and warden office contacts.`

## `transport.md` (remains `verified: true`)
- **Removed section (`Unverified Seed Data`):**
  - `- States EKC provides transportation facilities through college buses covering major routes around Manjeri and nearby areas.`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `Contact the college office for:`
  - `- Current bus routes, pickup/drop points, and bus timings.`
  - `- Transport fares/pass fees and registration procedure.`
  - `- Transport coordinator contact details.`

## `placements.md` (remains `verified: true`)
- **Removed (policy/meta note):** `Individual Placement Officer name omitted here pending verification policy.`
- **Removed (unverified/artifact/historical):** `(no year-wise counts or verified numbers provided)`, `*(cleaned from L&T; artifact in raw PDF)*`, `Satyam Computers`, and `*Note:* Satyam Computers is a historical brand name; verify whether the recruiter list reflects older cohorts.`
- **Removed section (`Historical Placement Statistic (2022 NAAC SSR)`):**
  - `- Reports an average placement percentage of **20.56%** for outgoing students over the five-year period covered by that SSR.`
  - `- Treat this strictly as a **historic** figure — it is **not** a current placement rate.`
- **Removed section (`Unverified Seed Data`):**
  - `- Names TCS, Infosys, Wipro, and **Bosch** (note: **Bosch** does **not** appear on the recruiter list extracted in the raw PDF — verify before publishing).`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `- Current, audited placement statistics by graduating batch and branch (eligible students, placed students, offer counts).`
  - `- Highest, average, and median salary packages.`
  - `- Verified current recruiter list and year-wise placement counts.`

## `training-programs.md` (remains `verified: true`)
- **Removed section (`Unverified Seed Data`):**
  - `- States the placement cell conducts aptitude training, soft skills development, technical workshops, and career guidance programs.`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `- Current semester-wise training calendar, external trainers/partners, mandatory attendance rules for placement training, and mock-interview/resume-building schedules.`

## `internships.md` (remains `verified: true`)
- **Removed section (`Unverified Seed Data`):**
  - `- States students are encouraged to undertake internships and industrial training during vacations to gain real-world industry exposure.`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `- Formal college/KTU internship requirement per scheme/batch (mandatory credits, duration, approval workflow).`
  - `- Verified internship counts, partner companies, stipend/conversion statistics, and industrial visit schedules.`

## `research-and-innovation.md` (remains `verified: true`)
- **Removed section (`Status Note`):**
  - `This topic corresponds to the research row in backend/chatbot.db, which was **unreachable** in the legacy v2 chatbot because backend/intents.json has no research intent.`
- **Removed section (`Unverified Seed Data`):**
  - `- States EKC promotes research and innovation through faculty-led projects, student research activities, and support for higher studies.`
- **Removed (historical):** `- The **2022 NAAC SSR** lists an Innovation and Entrepreneurship Development Centre (**IEDC**) among student/institutional units.`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `- Current R&D cell details, funded projects, publication/patent metrics, seed funding, and active IEDC status/contact.`

## `campus-life-and-events.md` (remains `verified: true`)
- **Removed section (`Historical Councils, Cells, and Units (2022 NAAC SSR)`):**
  - `- Students Council, **NSS** (two active NSS Technical Cells reported in 2022 SSR, covering blood donation camps, cleaning campaigns, awareness programmes, flood relief, tree planting, hospital maintenance, and old-age-home visits)`
  - `- Students Grievance Redressal Committee, Women Development Cell, Anti-Ragging Committee`
  - `- Class Committee, Course Committee, Department Association`
  - `- Tech Fest Committee, Arts Fest, Newsletter, and **IEDC**`
- **Removed (advisory / check instruction):** `*Note:* Event announcements may become historical even while still indexed. For upcoming events, check https://ekctc.edu.in/events/ directly.`
- **Removed section (`Unverified Seed Data`):**
  - `- States EKC provides a vibrant campus life with hostels, sports facilities, student clubs, NSS activities, seminars, workshops, and cultural programs.`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `- Current active club directory (including NSS, IEDC, IEEE status), meeting schedules, joining steps, and current student council details.`

## `anti-ragging-and-grievance.md` (remains `verified: true`)
- **Removed (historical + confirm):** `- Links committee documents for **2022–23** and **2023–24** (historical — current committee membership and nodal officer contact must be confirmed).`
- **Removed (historical):** `- For internal examination grievances, the 2022 SSR describes escalation: concerned teacher → class tutor → HOD → institutional grievance committee → university-level route.`
- **Removed section (`Unverified Seed Data`):**
  - `- Repeats strict anti-ragging policy, complete prohibition, and strict disciplinary action for violations.`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `- Current Anti-Ragging Committee roster, nodal officer contact, and verified official helpline number(s).`
  - `- Current Students Grievance Redressal Committee, Women Development Cell / ICC contacts, and emergency/medical contacts.`

## `discipline-and-policies.md` (remains `verified: true`)
- **Removed (unreadable PDF note):** `- Student Code of Conduct *(linked PDF could **not** be read during the 2026-12-26 research pass)*`
- **Removed (historical 2024 + limited extraction):** `- Brochure (2024 PDF file; limited text extraction in research pass)`
- **Removed section (`Unverified Seed Data`):**
  - `- States the college maintains a strict code of conduct to ensure discipline, ethical behavior, and a safe learning environment.`
- **Removed section (`Missing / Unconfirmed Details`):**
  - `- Verified text of the Student Code of Conduct (do **not** invent dress code, mobile-phone policy, leave rules, library fines, hostel curfew, or disciplinary sanctions).`
  - `- Latest Mandatory Disclosure, Green Campus Policy, and Malpractice Punishments PDFs.`
  - `- Current AICTE approval letter and KTU affiliation/continuation order.`
