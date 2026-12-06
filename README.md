<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="frontend/public/brand/lockup-dark.svg" />
    <img src="frontend/public/brand/lockup-light.svg" alt="ResumeIQ" width="320" />
  </picture>
</p>

<p align="center">
  <strong>See how well your resume matches a job, why, and what to change.</strong><br />
  An explainable resume parser and job-match analyzer built with FastAPI and React.
</p>

<p align="center">
  <img src="docs/screenshots/report.png" alt="ResumeIQ match report: an overall score of 81 out of 100, with a breakdown showing how each weighted measure adds up" width="100%" />
</p>

ResumeIQ reads a PDF or DOCX resume, compares it with a job description and returns a score out of 100. Every point is explained: which skills were found and on which line, which roles counted toward experience, and which bullets lack numbers. Recommendations quote the job and the resume line they refer to, and only ask you to surface experience you already have.

> The score estimates how well a document matches a job. It is not a prediction of hiring outcomes.

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [How scoring works](#how-scoring-works)
- [Privacy and data handling](#privacy-and-data-handling)
- [Project structure](#project-structure)
- [API](#api)
- [Testing](#testing)
- [Status and roadmap](#status-and-roadmap)

## Features

| | |
|---|---|
| **Match analysis** | Scores a resume against a job on five weighted measures, with the evidence behind each one. |
| **Improvements** | Ranked by impact, each with an estimated point gain, the job sentence it answers and the resume line it refers to. |
| **ATS check** | Ten checks for formatting that makes applicant tracking systems drop or scramble text, each with a fix. |
| **Job analyzer** | Pulls required and preferred skills, seniority, years and responsibilities from a job description. |
| **Compare** | Shows how two resume versions or two target roles differ, score by score and skill by skill. |
| **Resume builder** | Section-by-section editor with a live preview, four templates, a live ATS score and a bullet coach that flags achievements without numbers. |
| **Optimize for a job** | A tailoring plan: skills to surface, keyword gaps and bullet rewrites. |
| **Cover letter** | A letter drafted from your matched skills, in English, Spanish, French or German, edited directly on the page. |
| **Clean PDF export** | Resumes, letters, ATS checks and match reports print as A4 documents without app chrome, with a sensible file name. |
| **Optional AI drafting** | NVIDIA NIM writes summaries, bullets, tailoring and letters, only after the user opts in. Template drafts work without it. |
| **Optional accounts** | Sign up to save reports. Email verification, password reset and account deletion are included. |

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/overview.png" alt="Overview dashboard with the latest match score, top improvements and recent reports" /></td>
    <td width="50%"><img src="docs/screenshots/new-analysis.png" alt="New analysis, step one: the uploaded resume and its extracted text" /></td>
  </tr>
  <tr>
    <td><strong>Overview.</strong> Latest score, recurring gaps and the highest-impact fixes.</td>
    <td><strong>New analysis.</strong> Upload, check the extracted text, add the job, run.</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/report-improvements.png" alt="Improvements tab: each recommendation quotes the job description and the resume line it refers to" /></td>
    <td><img src="docs/screenshots/ats-check.png" alt="ATS check with a score of 95 and one issue with a suggested fix" /></td>
  </tr>
  <tr>
    <td><strong>Improvements.</strong> Each suggestion shows its evidence and estimated gain.</td>
    <td><strong>ATS check.</strong> Issues first, each with how to fix it.</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/resume-builder.png" alt="Resume builder with section tabs, an open role card and a live Classic template preview" /></td>
    <td><img src="docs/screenshots/cover-letter.png" alt="Cover letter editor with settings on the left and the letter on a page with letterhead" /></td>
  </tr>
  <tr>
    <td><strong>Resume builder.</strong> Edit by section and watch the page update.</td>
    <td><strong>Cover letter.</strong> Letterhead, date and subject line, editable in place.</td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/mobile-report.png" alt="Match report on a phone" width="280" /><br />
  <sub>Every page works on a phone.</sub>
</p>

## Quick start

You need **Python 3.9+** and **Node.js 20.19+ or 22.12+**. The frontend calls the API for every number and draft, so run both.

**1. Backend** on http://localhost:8000 (interactive API docs at `/docs`):

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn main:app --reload
```

**2. Frontend** on http://localhost:5173 (it proxies `/api` to the backend):

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173, choose **New analysis**, upload a resume and paste a job description.

## Configuration

Settings are read from `backend/.env`. Everything is optional; the defaults run the app locally with AI and email turned off.

| Variable | Default | Purpose |
|---|---|---|
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated frontend origins allowed to call the API. |
| `MAX_UPLOAD_MB` | `5` | Largest resume file accepted. |
| `NVIDIA_API_KEY` | empty | Turns on AI drafting. Get a key at [build.nvidia.com](https://build.nvidia.com). |
| `NVIDIA_MODEL` | `nvidia/nemotron-3.5-lightning-30b-a3b` | Model used for drafting. |
| `NVIDIA_BASE_URL` | `https://integrate.api.nvidia.com/v1` | OpenAI-compatible endpoint. |
| `NVIDIA_DISABLE_THINKING` | `true` | Set to `false` only for models that reject `chat_template_kwargs`. |
| `AI_RATE_LIMIT` | `20` | AI requests per client address per 10 minutes. |
| `DATABASE_PATH` | `data/resumeiq.db` | SQLite file for accounts and saved reports, created on first start. |
| `COOKIE_SECURE` | `false` | Set to `true` behind HTTPS. |
| `SESSION_DAYS` | `14` | Sign-in session length. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | empty, `587` | Mail server for verification and reset emails. |
| `MAIL_FROM` | `ResumeIQ <no-reply@localhost>` | Sender address. |
| `PUBLIC_URL` | `http://localhost:5173` | Site address used in email links. |

<details>
<summary><strong>AI setup notes</strong></summary>

Put `NVIDIA_API_KEY` in `backend/.env`. NVIDIA retires models, so if calls fail with HTTP 410, list the current ones from `GET https://integrate.api.nvidia.com/v1/models` and set `NVIDIA_MODEL`.

Guards: resume and job text go to the model as tagged data. Rewrites that add a number the resume does not contain, or that grow much longer than the original, are dropped. Requests are rate limited per client address.
</details>

<details>
<summary><strong>Email notes</strong></summary>

With no `SMTP_HOST`, the server prints each email, including its one-time link, to its log instead of sending it. That is for development only.

Links are single-use, stored only as hashes, and expire (verification after 24 hours, reset after 60 minutes). A password reset signs the user out everywhere. Accounts created before verification existed are marked unverified and can verify from the Account page.
</details>

## How scoring works

The overall score is a weighted sum of five measures:

| Measure | Weight | What it looks at |
|---|---:|---|
| Skills compatibility | 40% | Job skills found in the resume. A skill used in a role or project earns full credit; one that only appears in a skills list earns 40%. A framework implies its language (Django implies Python). |
| Experience relevance | 30% | `relevance x (50% + 50% x years factor)`. Relevance is the share of required skills used in the work history. Only dated roles whose own lines use a skill from the job count toward years, and overlapping roles count once. |
| Content similarity | 15% | How closely the wording of the resume follows the job description. |
| Keyword coverage | 10% | Important job terms found in the resume. Keywords never include skills, which are scored above. |
| Resume structure | 5% | Five core sections, length, and bullets that state a quantity. Dates, phone numbers and links are not quantities. Layout can move the overall score by 5 points at most. |

Each report returns, for every measure, its score, weight, points, a plain-language method and the inputs used, plus evidence from the resume.

**How experience is read.** Professional roles and internships count toward both skills and years. Projects and volunteering count toward skills only. Dates in Education are ignored.

**How the weights were chosen.** They are judgement calls, checked so that clearly better matches score higher across seven very different test resumes in `backend/tests/fixtures/resumes/`: a strong match, a polished but irrelevant resume, a relevant but unformatted one, a keyword-stuffed one, a junior one, a senior one in a different stack, and a near-empty one. They have not been validated against hiring outcomes.

<details>
<summary><strong>Tools for checking scores</strong></summary>

Explain why a real resume scored the way it did. Nothing is stored.

```bash
cd backend
python scripts/explain_resume.py path/to/resume.pdf path/to/job.txt
python scripts/explain_resume.py path/to/resume.pdf --job-index 0   # use a sample job
```

It prints the skills found with the resume lines that prove them, the skills not found with every spelling searched and the closest text in the resume, how each role, internship and project was read, the keywords and why each was chosen, and what each score does not measure.

See how the weights treat the seven test resumes:

```bash
python scripts/score_matrix.py [job 0-2]
```
</details>

## Privacy and data handling

- **Uploads** are processed in memory. They are never written to disk or logged.
- **Reports** stay in the browser tab and clear when it closes, unless a signed-in user with a verified email chooses *Save this report to my account*. That stores the report and resume text in the local SQLite database until the user deletes the report or the account.
- **AI drafting** is off until the user opts in. Then the resume and job text for that request go to NVIDIA NIM. The server requires `consent: true` on every AI call, never logs the text and does not store results.
- **Accounts:** passwords are hashed with Argon2id. Sessions are random tokens in an httpOnly, SameSite=Lax cookie, and only a hash of the token is stored. Sign-in is rate limited.
- **Backups:** data lives in `backend/data/resumeiq.db` (git-ignored). Back up that file before upgrades.

## Project structure

```
backend/                 FastAPI
├── api/                 Routes: analysis, writing, AI, auth, saved reports
├── modules/             Matching, ATS checks, job insight, tailoring, LLM client, auth, mail
├── utils/               File handling and text preprocessing
├── data/                Skills dictionary, stopwords, cover letter copy, SQLite database
├── scripts/             Score explanation and maintenance tools
└── tests/               pytest suite, fixtures and golden files
frontend/                Vite + React 19 + TypeScript + Tailwind CSS 4
├── src/pages/           One file per screen
├── src/components/      UI primitives, builder parts, print documents
├── src/lib/             API client, accounts, AI consent, i18n, resume model
└── public/brand/        Logo files for light and dark backgrounds
docs/screenshots/        Images used in this README
```

The interface uses design tokens adapted from Airbnb's public design language (`frontend/src/styles/tokens.css`). It is available in English, Spanish, French and German.

## API

Interactive docs are served at http://localhost:8000/docs.

<details>
<summary><strong>Endpoints</strong></summary>

| Endpoint | Purpose |
|---|---|
| `GET /api/health` | Health check |
| `POST /api/upload` | Extract text from a PDF or DOCX |
| `POST /api/analyze` | Score a resume against a job description |
| `POST /api/job/analyze` | Skills, seniority and responsibilities from a job description |
| `POST /api/ats` | ATS readability checks on resume text |
| `GET /api/skills` | The skills dictionary |
| `GET /api/scoring` | The five measures, their weights and what each looks at |
| `POST /api/optimize/plan` | Tailoring plan from a report (rule-based, no AI) |
| `POST /api/cover-letter/template` | Template cover letter in four languages (rule-based, no AI) |
| `POST /api/builder/summary`, `/api/builder/strengthen` | Template summary and bullet strengthening for the builder |
| `GET /api/ai/status` | Whether AI drafting is configured |
| `POST /api/ai/tailor` | Tailored summary, bullet rewrites and tips for one job |
| `POST /api/ai/cover-letter` | Cover letter in English, Spanish, French or German |
| `POST /api/ai/bullets` | Rewrite resume bullets |
| `POST /api/ai/summary` | Write a professional summary |
| `POST /api/auth/register`, `/login`, `/logout` | Accounts and sessions |
| `GET`, `PATCH`, `DELETE /api/auth/me` | Current user: read, rename, delete |
| `POST /api/auth/verify-email`, `/resend-verification` | Email verification |
| `POST /api/auth/forgot-password`, `/reset-password`, `/change-password` | Password management |
| `GET`, `POST /api/reports`, `DELETE /api/reports/{id}` | Saved reports for the signed-in user |
</details>

## Testing

```bash
cd backend && pytest          # 199 tests
cd frontend && npm run lint && npm run build
```

- `tests/test_scoring.py` holds hand-computed checks and the ordering rules across the test resumes.
- `tests/test_regression.py` pins current scores. After a deliberate scoring change, run `python scripts/make_regression_golden.py` and review the diff.
- `tests/test_parity.py` and `tests/test_writing.py` pin output against reference files in `tests/golden/`, captured from the original in-browser engine. If scoring or wording rules change on purpose, update the golden files in the same commit.

## Status and roadmap

**Done**

- Upload and text extraction for PDF and DOCX, with validation.
- Server-side analysis engine: skills, job analysis, scoring, ATS checks.
- AI drafting with NVIDIA NIM: tailoring, bullets, summaries, cover letters.
- Accounts and saved history, with email verification, password reset and account deletion.
- Real data only: the frontend has no mock data and no copy of the scoring logic.
- Resume builder, cover letter editor and print-ready PDF export.

**Not built yet**

- Embeddings-based content similarity (Sentence Transformers).
- OCR for scanned PDFs. They are detected and flagged, but not read.
- Billing. Premium is a demo switch.
- Two-factor sign-in.
