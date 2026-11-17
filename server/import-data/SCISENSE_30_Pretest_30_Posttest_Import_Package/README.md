# SCISENSE Science 10 — official questionnaire import package

Source: `TOS-TEST-QUESTIONNAIRE-SURVEY-QUESTIONNAIRE-PELIGRO-GROUP.docx`
SHA256: `32ddfa928dff8030c6096aff8771c0ccfd7861875f185f665b47181da30aa01c`

## Mapping
- Overall Pre-Test: source Questions **1–30** → app Questions **1–30** (30 items)
- Overall Post-Test: source Questions **31–60** → app Questions **1–30** (30 items)
- Answer keys: original Answer Key table on page 11
- Source has a *separate* 20-statement Students’ Interest Survey; **NOT included**.

## File schema
- `scisense_pretest_posttest_60_questions.json`: combined file for importer.
- `pretest_30_questions.json`: standalone pre-test bank.
- `posttest_30_questions.json`: standalone post-test bank.
- `assessment_review.csv`: review sheet with answers (TEACHER/DEVELOPER ONLY; do not expose in Student APIs).

`correct_option` is **zero-based** and maps A=0, B=1, C=2, D=3, consistent with the supplied `assessment_questions.correct_option` schema.
Each question includes `source_question_number`, `position`, `prompt`, an ordered `options` array, `correct_letter`, and `source_locator`.

## Important deployment and preservation instructions
1. Copy the JSON file into your CURRENT local `D:\EDUC` project. The older `EDUC.zip` provided in prior conversations is not guaranteed to be the current deployed code.
2. Have Codex inspect current database, import scripts, teacher and student API routes before modifying code. Avoid a naive overwrite of published post-tests and their old 16-item questions.
3. Create a **new content version** for the new 30+30 instruments; retain old versions/results if attempts exist. Do not delete old attempts or answers.
4. Import the two banks as `draft`; use normal teacher review/publish flow after validation.
5. Replace app/backend **overall** instrument counts and checks from 16 to 30. Do not change five-question session assessments or the eight-session progression.
6. Validate correct letter mapping and all 60 question/option strings before publication.
7. Backup Render database, run dry-run first, then import and audit.
8. Keep answer keys server-side; never bundle the CSV/JSON answer keys into public web assets.

## Research-methodology warning
The source Table of Specification covers different competencies in the first 30 questions and last 30 questions. The pre-test and post-test as requested therefore assess different topic ranges. Ask the EDUC/BSEd research team to verify suitability for pre/post score comparisons.

## What has NOT happened
This package is a validated source-to-JSON conversion. It is **NOT** yet imported into Render or published to students.
