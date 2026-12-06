# ResumeIQ

AI-powered resume parser and job compatibility analyzer.
Scores are estimates of document-to-job alignment, not predictions of hiring outcomes.

## Structure

```
backend/    FastAPI: api/ (routes), modules/ (NLP and matching), utils/, data/, tests/
frontend/   Vite + React + TypeScript + Tailwind CSS
```

## Run locally

Backend (http://localhost:8000, docs at /docs):

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn main:app --reload
pytest
```

Frontend (http://localhost:5173, proxies /api to the backend):

```bash
cd frontend
npm install
npm run dev
```

## Scoring
The overall score is `0.40 x skills + 0.30 x experience + 0.15 x content similarity + 0.10 x keywords + 0.05 x structure`. Each report returns, for every measure, its score, weight, points, a plain-language method and the inputs used, plus evidence from the resume (the lines that show each skill, the roles and dates read, the bullets with and without numbers).

- Skills: a job skill used in a role or project earns full credit; one that only appears in a skills list earns 40%. A framework implies its language (Django implies Python).
- Experience: `relevance x (50% + 50% x years factor)`. Relevance is the share of required skills used in the work history. Only dated roles whose own lines use a skill from the job count toward the years factor, and overlapping roles are counted once.
- Structure: five core sections, length, and bullets that state a quantity. Dates, phone numbers and links are not quantities. Layout can move the overall score by 5 points at most.

The weights are judgement calls, checked so that clearly better matches score higher across seven very different test resumes (`backend/tests/fixtures/resumes/`): a strong match, a polished but irrelevant resume, a relevant but unformatted one, a keyword-stuffed one, a junior one, a senior one in a different stack, and a near-empty one. They have not been validated against hiring outcomes.

To check why a real resume scored the way it did, run `cd backend && python scripts/explain_resume.py path/to/resume.pdf path/to/job.txt` (or `--job-index 0` for a sample job). It prints the skills found with the resume lines that prove them, the skills not found with every spelling searched and the closest text in the resume, how each role, internship and project was read, the keywords and why each was chosen, and what each score does not measure. Nothing is stored.

How experience is read: professional roles and internships count toward both skills and years; projects and volunteering count toward skills only; a role's years count only if its own lines use a skill from the job; dates in Education are ignored. Keywords never include skills (those are scored under Skills).

To see how the weights treat those resumes: `cd backend && python scripts/score_matrix.py [job 0-2]`. `tests/test_scoring.py` holds the hand-computed checks and the ordering rules. `tests/test_regression.py` pins current scores; after a deliberate scoring change, run `python scripts/make_regression_golden.py` and review the diff.

## Data handling

Uploaded resumes are processed in memory. They are not written to disk or logged.
Accounts are optional. Reports stay in the browser tab unless a signed-in user chooses "Save this report to my account"; that stores the report and resume text in the local SQLite database until the user deletes the report or the account.
AI drafting is optional. When a user turns it on, the resume and job text for that request are sent to NVIDIA NIM. The server requires `consent: true` on every AI call, never logs the text, and does not store results.

## Status
- Phase 1 (foundation and upload): done. PDF/DOCX validation, text extraction and preview.
- Phase 2 (analysis engine on the server): done. Skills extraction, job analysis, scoring, ATS checks.
- Phase 3 (AI drafting with NVIDIA NIM): done. Tailoring, bullets, summaries, cover letters.
- Phase 4 (accounts and saved history): done. Sign up and sign in, saved reports, account deletion.
- Phase 5 (real data only): done. The frontend has no mock data and no copy of the scoring logic; every number and draft comes from the API, so the backend must be running.
- Phase 4b (account safety): done. Email verification (required to save reports), password reset, change password.

API (docs at http://localhost:8000/docs):

| Endpoint | Purpose |
|---|---|
| `POST /api/upload` | Extract text from a PDF or DOCX |
| `POST /api/analyze` | Score a resume against a job description |
| `POST /api/job/analyze` | Skills, seniority and responsibilities from a job description |
| `POST /api/ats` | ATS readability checks on resume text |
| `GET /api/skills` | The skills dictionary |
| `GET /api/scoring` | The five score measures, their weights and what each looks at |
| `POST /api/optimize/plan` | Tailoring plan from a report (rule-based, no AI) |
| `POST /api/cover-letter/template` | Template cover letter in four languages (rule-based, no AI) |
| `POST /api/builder/summary`, `/api/builder/strengthen` | Template summary and bullet strengthening for the builder |
| `GET /api/ai/status` | Whether AI drafting is configured |
| `POST /api/ai/tailor` | Tailored summary, bullet rewrites and tips for one job |
| `POST /api/ai/cover-letter` | Cover letter in English, Spanish, French or German |
| `POST /api/ai/bullets` | Rewrite resume bullets (builder) |
| `POST /api/ai/summary` | Write a professional summary (builder) |

Accounts (`/api/auth/*`, `/api/reports`): passwords are hashed with Argon2id; sessions are random tokens in an httpOnly, SameSite=Lax cookie and only a hash of the token is stored; sign-in is rate limited. Data lives in `backend/data/resumeiq.db` (git-ignored, created on first start). Behind HTTPS set `COOKIE_SECURE=true`. Back up that file before upgrades.

Email: set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` and `MAIL_FROM` to send verification and reset emails, and `PUBLIC_URL` to the site address used in the links. With no `SMTP_HOST`, the server prints each email, including its one-time link, to its log instead. That is for development only. Links are single-use, stored only as hashes, and expire (verification 24 hours, reset 60 minutes). A reset signs the user out everywhere. Existing accounts from before verification existed are marked unverified and can verify from the Account page.

AI setup: put `NVIDIA_API_KEY` in `backend/.env` (key from build.nvidia.com). The default model is `nvidia/nemotron-3.5-lightning-30b-a3b`; change it with `NVIDIA_MODEL`. NVIDIA retires models, so if calls fail with 410, list current ones from `GET https://integrate.api.nvidia.com/v1/models`.
Guards: resume and job text go to the model as tagged data; rewrites that add a number the resume does not contain, or that grow much longer than the original, are dropped; requests are rate limited per client address.

`backend/tests/test_parity.py` and `test_writing.py` check the server against reference output captured from the original in-browser engine (`tests/golden/`). That engine has been removed from the frontend, so these files now pin the current behavior: if scoring or wording rules change on purpose, update the golden files in the same commit.
Not built yet: embeddings-based similarity, billing (Premium is a demo switch), two-factor sign-in.
