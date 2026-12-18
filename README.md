# SiliconFriends — Career & ATS Resume Suite

> **Stack:** React 19 + React Router + React-Bootstrap (Frontend) · Python FastAPI + scikit-learn + pypdf + Jinja2 (Backend) · MongoDB (with automatic in-memory fallback)

An end-to-end **ATS Resume Analyzer, Job Recommender, Resume Tailor & Topic-Wise Interview Prep** platform powered by deterministic NLP (`TfidfVectorizer` + skill/structure auditing) and curated CSV datasets.

---

## Key Features

1. **Authentication & Guest Mode (`/login`)**
   - Validated **Sign Up** & **Sign In** (enforces valid full name, email format, strong password with no whitespace, confirm password, and show/hide toggle).
   - **Continue as Guest** option for quick demos (displays **Sign In** instead of **Sign Out** in the navbar).
2. **4-Step ATS Analyzer & Resume Tailor (`/analyzer/*`)**
   - **Step 1 — Target Job (`/analyzer/target-job`):** Paste a custom Job Description, search real jobs from `job.csv`, or fetch live remote tech jobs via Remotive's public API (with local dataset fallback).
   - **Step 2 — Upload Resume (`/analyzer/upload`):** Upload a PDF resume (`pypdf` text extraction + non-resume validation guard that rejects class notes or unrelated PDFs).
   - **Step 3 — Multi-Factor ATS Analysis (`/analyzer/review`):** 5-factor breakdown (**Skill Coverage**, **Semantic Relevance**, **Experience Fit**, **Education Fit**, **ATS Structure & Impact**), dataset percentile benchmark against `matches.csv`, matched vs. missing skills, and structural audit checks.
   - **Step 4 — Tailor & Export (`/analyzer/tailor`):** Pre-fills your extracted resume sections, lets you add missing skills with one click, run **Re-score Tailored Resume**, and export via **Print / Save PDF**.
3. **Best-Fit Job Recommender (`/jobs`)**
   - Upload your resume once (or reuse your current resume) to rank top matching roles from `job.csv`, view matched/missing skills per role, and jump straight into tailoring for any role.
4. **Topic-Wise Interview Question Prep (`/prep`)**
   - Backed by `backend/data/questions.csv` (48 questions across 12 topics with Easy/Medium/Hard difficulty, key points, and sample answers).
   - Filter by topic, difficulty, or search keyword, load questions matching your ATS skill gaps, and track practiced questions.
5. **Analysis History (`/history`)**
   - Lists past resume analyses and score progression via `GET /api/v1/ats/submissions`.

---

## Project Structure

```text
sem-1-MiniProject/
├── backend/
│   ├── app/
│   │   ├── main.py                      # FastAPI entry point & lifespan dataset loader
│   │   ├── config.py                    # Pydantic settings (MongoDB URI / DB name)
│   │   ├── api/v1/
│   │   │   ├── auth.py                  # POST /auth/signup, /auth/login (validated)
│   │   │   ├── ats.py                   # POST /ats/analyze, /ats/rescore, GET /ats/submissions
│   │   │   ├── jobs.py                  # GET /jobs/, /jobs/categories, /jobs/live, POST /jobs/recommend
│   │   │   ├── questions.py             # GET /questions/topics, /questions/, POST /questions/from-gaps
│   │   │   └── resume.py                # POST /resume/render, /resume/auto-optimize
│   │   ├── data/
│   │   │   ├── loder.py                 # Loads cv.csv, job.csv, matches.csv, questions.csv
│   │   │   └── cache.py                 # In-memory DataFrame cache
│   │   ├── db/
│   │   │   └── database.py              # Async Motor MongoDB client + in-memory fallback
│   │   ├── services/
│   │   │   └── ats_analyzer.py          # Resume parser, non-resume guard, multi-factor ATS scorer
│   │   ├── templates/
│   │   │   ├── minimal.html             # Classic ATS print-ready resume template
│   │   │   └── mordern.html             # Modern Blue print-ready resume template
│   │   └── utils/
│   │       ├── pdf_extractor.py         # pypdf text extractor
│   │       ├── security.py              # PBKDF2-HMAC-SHA256 password hashing
│   │       └── text_cleaner.py          # Text sanitization & canonical skill/alias matching
│   ├── data/
│   │   ├── cv.csv                       # Candidate resume dataset
│   │   ├── job.csv                      # Job postings dataset
│   │   ├── matches.csv                  # Benchmarked match score distribution
│   │   └── questions.csv                # Topic-wise interview question bank (48 questions, 12 topics)
│   └── requirements.txt
│
└── frontend/
    ├── src/
    │   ├── main.jsx                     # BrowserRouter + Bootstrap CSS entry
    │   ├── App.jsx                      # Routes, Navbar, Auth/Guest state
    │   ├── index.css                    # Base typography & page styles
    │   ├── lib/api.js                   # API_BASE helper
    │   └── component/
    │       ├── AuthCard.jsx             # Bootstrap Sign In / Sign Up with validation
    │       ├── Stepper.jsx              # 4-step wizard progress bar
    │       ├── TargetJobCard.jsx        # Custom JD / Dataset / Live Tech Jobs selector
    │       ├── UploadResumeCard.jsx     # Simple PDF resume uploader
    │       ├── ReviewInfoCard.jsx       # Multi-factor ATS breakdown & audit
    │       ├── GeneratedResumeCard.jsx  # Editable resume sections, re-score & Print/PDF export
    │       ├── JobRecommenderView.jsx   # Best-fit job matcher
    │       ├── QuestionPrepView.jsx     # Topic-wise interview question practice
    │       └── HistoryView.jsx          # Past submission history
    ├── package.json
    └── vite.config.js
```

---

## Backend API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/v1/auth/signup` | Register user with strong password & email validation |
| `POST` | `/api/v1/auth/login` | Authenticate user credentials |
| `POST` | `/api/v1/ats/analyze` | Validate PDF resume, run multi-factor ATS analysis, save submission |
| `POST` | `/api/v1/ats/rescore` | Re-score edited resume text against target JD |
| `GET` | `/api/v1/ats/submissions` | Fetch saved ATS analysis history |
| `GET` | `/api/v1/jobs/` | Search & paginate `job.csv` |
| `GET` | `/api/v1/jobs/categories` | List job categories and counts |
| `GET` | `/api/v1/jobs/live` | Fetch live jobs from Remotive API (with local `job.csv` fallback) |
| `POST` | `/api/v1/jobs/recommend` | Rank top matching jobs from `job.csv` for an uploaded resume |
| `GET` | `/api/v1/questions/topics` | List interview prep topics & difficulty counts from `questions.csv` |
| `GET` | `/api/v1/questions/` | Filter interview questions by topic, difficulty, or search keyword |
| `POST` | `/api/v1/questions/from-gaps` | Fetch questions matching ATS skill gaps |
| `POST` | `/api/v1/resume/render` | Render print-ready HTML for Save as PDF export |

---

## How to Run Locally

### 1. Start the Backend (Terminal 1)
From the project root (`sem-1-MiniProject`):

```powershell
cd backend
.\venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- API runs at: `http://127.0.0.1:8000`
- Swagger docs: `http://127.0.0.1:8000/docs`

### 2. Start the Frontend (Terminal 2)
From the project root:

```powershell
cd frontend
npm install
npm run dev
```

- App runs at: `http://localhost:5173`

### 3. Database Configuration (Optional Local MongoDB)
By default, [config.py](backend/app/config.py) connects to `mongodb://localhost:27017` (`ats_db`) if no `.env.local` overrides it. If MongoDB is unreachable, [database.py](backend/app/db/database.py) automatically activates an in-memory fallback store so authentication and analysis history continue working without errors.
