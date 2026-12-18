import html
import json
import re
import httpx
from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from app.data.cache import DATA
from app.utils.pdf_extractor import extract_text_from_pdf
from app.utils.text_cleaner import clean_text, extract_keywords, TECH_SKILLS_DB
from app.services.ats_analyzer import validate_resume_document

router = APIRouter()


def _parse_skills_json(val) -> list[str]:
    if not val or not isinstance(val, str):
        return []
    try:
        parsed = json.loads(val)
        if isinstance(parsed, list):
            return [str(s).strip().lower() for s in parsed if str(s).strip()]
    except Exception:
        pass
    return []


def _strip_html(raw: str) -> str:
    text = re.sub(r"<[^>]+>", " ", raw or "")
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


@router.get("/")
def get_jobs(
    category: str | None = None,
    title: str | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
):
    df = DATA.get("jobs")
    if df is None:
        raise HTTPException(503, "Jobs dataset is not loaded")

    filtered = df
    if category and category != "ALL":
        filtered = filtered[
            filtered["category"].astype(str).str.contains(
                category, case=False, na=False, regex=False
            )
        ]

    if title:
        mask = filtered["job_title"].astype(str).str.contains(
            title, case=False, na=False, regex=False
        ) | filtered["job_description"].astype(str).str.contains(
            title, case=False, na=False, regex=False
        )
        filtered = filtered[mask]

    total = len(filtered)
    start = (page - 1) * limit
    end = start + limit
    result = filtered.iloc[start:end]

    records = (
        result.astype(object)
        .where(result.notna(), None)
        .to_dict(orient="records")
    )
    for rec in records:
        rec["skills"] = _parse_skills_json(rec.get("clean_skills_json"))[:12]

    return {
        "total": total,
        "page": page,
        "limit": limit,
        "jobs": records,
    }


@router.get("/categories")
def get_job_categories():
    df = DATA.get("jobs")
    if df is None:
        raise HTTPException(503, "Jobs dataset is not loaded")

    counts = df["category"].dropna().astype(str).value_counts().head(25)
    return {
        "categories": [{"name": k, "count": int(v)} for k, v in counts.items()]
    }


@router.get("/live")
async def get_live_jobs(
    search: str | None = Query(None),
    limit: int = Query(12, ge=1, le=30),
):
    """
    Fetches live remote tech jobs from Remotive's public JSON API,
    falling back gracefully to the local job.csv dataset if offline.
    """
    url = "https://remotive.com/api/remote-jobs"
    params = {"limit": limit}
    if search:
        params["search"] = search

    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
            payload = resp.json()

        raw_jobs = payload.get("jobs", [])[:limit]
        formatted = []
        for item in raw_jobs:
            desc_text = _strip_html(item.get("description", ""))
            tags = [str(t).lower() for t in (item.get("tags") or []) if t]
            extracted = sorted(
                {s for s in extract_keywords(desc_text) if s in TECH_SKILLS_DB} | set(tags)
            )[:12]
            formatted.append({
                "job_id": f"remotive_{item.get('id')}",
                "job_title": item.get("title", "Software Role"),
                "company": item.get("company_name", "Company"),
                "category": item.get("category", "Software Development"),
                "location": item.get("candidate_required_location", "Remote"),
                "job_type": item.get("job_type", "full_time"),
                "job_description": desc_text[:4000],
                "skills": extracted,
                "url": item.get("url", ""),
                "source": "Remotive Live API",
            })

        return {
            "source": "live",
            "count": len(formatted),
            "jobs": formatted,
        }
    except Exception:
        # Resilient fallback to local job.csv
        df = DATA.get("jobs")
        if df is None:
            return {"source": "offline", "count": 0, "jobs": []}
        filtered = df
        if search:
            filtered = filtered[
                filtered["job_title"].astype(str).str.contains(search, case=False, na=False, regex=False)
            ]
        sample = filtered.head(limit)
        records = sample.astype(object).where(sample.notna(), None).to_dict(orient="records")
        fallback_jobs = [
            {
                "job_id": r.get("job_id"),
                "job_title": r.get("job_title"),
                "company": "Dataset Verified Role",
                "category": r.get("category"),
                "location": "On-site / Hybrid",
                "job_type": "full_time",
                "job_description": str(r.get("job_description") or "")[:4000],
                "skills": _parse_skills_json(r.get("clean_skills_json"))[:12],
                "url": "",
                "source": "Local Dataset Fallback",
            }
            for r in records
        ]
        return {
            "source": "fallback",
            "count": len(fallback_jobs),
            "jobs": fallback_jobs,
        }


@router.post("/recommend")
async def recommend_jobs_for_resume(
    file: UploadFile | None = File(None),
    resume_text: str | None = Form(None),
    category: str | None = Form(None),
    limit: int = Form(8),
):
    """
    Ranks top matching jobs from job.csv for a candidate's resume,
    returning match score, matched skills, and missing skills to unlock each role.
    """
    text = (resume_text or "").strip()
    if file is not None:
        contents = await file.read()
        if not contents:
            raise HTTPException(400, "Uploaded PDF is empty")
        text = extract_text_from_pdf(contents)

    cleaned_resume = clean_text(text)
    if not cleaned_resume:
        raise HTTPException(422, "Could not extract readable text from the resume.")

    is_valid_resume, invalid_reason = validate_resume_document(text)
    if not is_valid_resume:
        raise HTTPException(422, invalid_reason)

    df = DATA.get("jobs")
    if df is None or df.empty:
        raise HTTPException(503, "Jobs dataset is not loaded")

    pool = df
    if category and category != "ALL":
        pool = pool[pool["category"].astype(str).str.contains(category, case=False, na=False, regex=False)]
    if pool.empty:
        pool = df

    # Sample up to 350 rows for sub-second interactive TF-IDF ranking
    pool_sample = pool.head(350).copy()
    jd_texts = [clean_text(str(d or "")) for d in pool_sample["job_description"].tolist()]

    try:
        vectorizer = TfidfVectorizer(stop_words="english", max_features=4000, sublinear_tf=True)
        matrix = vectorizer.fit_transform([cleaned_resume] + jd_texts)
        sims = cosine_similarity(matrix[0:1], matrix[1:])[0]
    except Exception:
        sims = [0.0] * len(jd_texts)

    resume_kw = extract_keywords(cleaned_resume)
    resume_lower = cleaned_resume.lower()

    recommendations = []
    for idx, (_, row) in enumerate(pool_sample.iterrows()):
        sim_pct = round(float(sims[idx]) * 100, 1)
        job_skills = _parse_skills_json(row.get("clean_skills_json"))
        if not job_skills:
            job_skills = sorted({s for s in extract_keywords(jd_texts[idx]) if s in TECH_SKILLS_DB})[:10]

        matched = [s for s in job_skills if (s in resume_kw or re.search(r"\b" + re.escape(s) + r"\b", resume_lower))]
        missing = [s for s in job_skills if s not in matched]

        skill_pct = round((len(matched) / max(len(job_skills), 1)) * 100, 1)
        composite = round((skill_pct * 0.6) + (sim_pct * 0.4), 1)

        req_years = row.get("years_required")
        try:
            req_years = float(req_years) if req_years is not None and str(req_years) != "nan" else None
            if req_years is not None and req_years > 15:
                req_years = None
        except Exception:
            req_years = None

        recommendations.append({
            "job_id": str(row.get("job_id")),
            "job_title": str(row.get("job_title") or "Role"),
            "category": str(row.get("category") or "General"),
            "years_required": req_years,
            "match_score": min(composite, 99.0),
            "skill_score": skill_pct,
            "semantic_score": sim_pct,
            "matched_skills": matched[:10],
            "missing_skills": missing[:8],
            "job_description": str(row.get("job_description") or "")[:4000],
        })

    recommendations.sort(key=lambda x: x["match_score"], reverse=True)
    top_n = recommendations[: max(1, min(limit, 20))]

    return {
        "total_evaluated": len(pool_sample),
        "resume_text": text,
        "detected_skills": sorted([s for s in resume_kw if s in TECH_SKILLS_DB])[:20],
        "recommendations": top_n,
    }
