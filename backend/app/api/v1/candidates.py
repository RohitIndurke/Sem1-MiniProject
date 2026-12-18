import json
import re
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from app.data.cache import DATA
from app.services.ats_analyzer import analyze_resume_against_jd, _extract_jd_required_years
from app.utils.pdf_extractor import extract_text_from_pdf
from app.utils.text_cleaner import clean_text, extract_keywords, TECH_SKILLS_DB

router = APIRouter()


class ScreenPoolRequest(BaseModel):
    jd: str
    category: str | None = None
    limit: int = 15
    min_years: float = 0.0


def _parse_skills(val) -> list[str]:
    if not val or not isinstance(val, str):
        return []
    try:
        parsed = json.loads(val)
        if isinstance(parsed, list):
            return [str(s).strip().lower() for s in parsed if str(s).strip()]
    except Exception:
        pass
    return []


def _status_badge(score: float) -> str:
    if score >= 70:
        return "Shortlisted"
    if score >= 45:
        return "Review"
    return "Low Match"


@router.get("/categories")
def get_candidate_categories():
    df = DATA.get("cv")
    if df is None:
        raise HTTPException(503, "Candidate dataset is not loaded")
    counts = df["inferred_category"].dropna().astype(str).value_counts().head(25)
    return {"categories": [{"name": k, "count": int(v)} for k, v in counts.items()]}


@router.post("/screen-pool")
def screen_candidate_pool(payload: ScreenPoolRequest):
    """
    Recruiter Mode: Screens candidates in cv.csv against a single Job Description
    and returns a ranked candidate leaderboard.
    """
    cleaned_jd = clean_text(payload.jd)
    if not cleaned_jd:
        raise HTTPException(400, "Job description cannot be empty")

    df = DATA.get("cv")
    if df is None or df.empty:
        raise HTTPException(503, "Candidate dataset is not loaded")

    pool = df
    if payload.category and payload.category != "ALL":
        pool = pool[
            pool["inferred_category"].astype(str).str.contains(
                payload.category, case=False, na=False, regex=False
            )
        ]
    if payload.min_years > 0 and "years_experience" in pool.columns:
        pool = pool[pool["years_experience"].fillna(0) >= payload.min_years]

    if pool.empty:
        pool = df

    pool_sample = pool.head(350).copy()
    cv_texts = [clean_text(str(t or "")) for t in pool_sample["resume_text"].tolist()]

    try:
        vectorizer = TfidfVectorizer(stop_words="english", max_features=4000, sublinear_tf=True)
        matrix = vectorizer.fit_transform([cleaned_jd] + cv_texts)
        sims = cosine_similarity(matrix[0:1], matrix[1:])[0]
    except Exception:
        sims = [0.0] * len(cv_texts)

    jd_keywords = extract_keywords(cleaned_jd)
    jd_tech = sorted([k for k in jd_keywords if k in TECH_SKILLS_DB])
    jd_target_skills = jd_tech if jd_tech else sorted(list(jd_keywords))[:18]
    req_years = _extract_jd_required_years(payload.jd)

    ranked = []
    for idx, (_, row) in enumerate(pool_sample.iterrows()):
        sim_pct = round(float(sims[idx]) * 100, 1)
        cand_skills = set(_parse_skills(row.get("clean_skills_json")))
        cand_text_lower = cv_texts[idx].lower()

        matched = [
            s for s in jd_target_skills
            if s in cand_skills or re.search(r"\b" + re.escape(s) + r"\b", cand_text_lower)
        ]
        missing = [s for s in jd_target_skills if s not in matched]

        skill_pct = round((len(matched) / max(len(jd_target_skills), 1)) * 100, 1)

        try:
            cand_years = float(row.get("years_experience") or 0.0)
        except Exception:
            cand_years = 0.0

        if req_years <= 0:
            exp_pct = 90.0 if cand_years >= 1 else 75.0
        elif cand_years >= req_years:
            exp_pct = 100.0
        else:
            exp_pct = round(max(25.0, (cand_years / req_years) * 100.0), 1)

        composite = round((skill_pct * 0.50) + (sim_pct * 0.35) + (exp_pct * 0.15), 1)
        ranked.append({
            "candidate_id": str(row.get("candidate_id")),
            "name": f"Candidate {row.get('candidate_id')}",
            "target_position": str(row.get("target_position") or "Candidate"),
            "category": str(row.get("inferred_category") or "General"),
            "years_experience": cand_years,
            "score": min(composite, 99.5),
            "skill_score": skill_pct,
            "semantic_score": sim_pct,
            "experience_score": exp_pct,
            "matched_skills": matched[:12],
            "missing_skills": missing[:10],
            "status": _status_badge(composite),
            "resume_preview": str(row.get("resume_text") or "")[:280],
        })

    ranked.sort(key=lambda c: c["score"], reverse=True)
    return {
        "mode": "dataset_pool",
        "total_screened": len(pool_sample),
        "jd_skills_extracted": jd_target_skills[:15],
        "candidates": ranked[: max(1, min(payload.limit, 50))],
    }


@router.post("/screen-uploads")
async def screen_uploaded_resumes(
    jd: str = Form(...),
    files: list[UploadFile] = File(...),
):
    """
    Recruiter Mode: Bulk-screens multiple uploaded PDF resumes against one JD.
    """
    if not jd.strip():
        raise HTTPException(400, "Job description cannot be empty")
    if not files:
        raise HTTPException(400, "Please upload at least one PDF resume")

    leaderboard = []
    for f in files[:25]:
        filename = f.filename or "resume.pdf"
        if not filename.lower().endswith(".pdf"):
            continue
        contents = await f.read()
        if not contents:
            continue
        try:
            text = extract_text_from_pdf(contents)
        except Exception:
            continue
        if not text.strip():
            continue

        analysis = analyze_resume_against_jd(resume_text=text, jd_text=jd)
        profile = analysis.get("parsed_profile", {})
        score = analysis["score"]

        leaderboard.append({
            "candidate_id": filename,
            "name": profile.get("name") or filename,
            "email": profile.get("email") or "",
            "target_position": filename,
            "category": profile.get("education_level") or "Uploaded PDF",
            "years_experience": profile.get("estimated_years", 0.0),
            "score": score,
            "skill_score": analysis["keyword_match_score"],
            "semantic_score": analysis["similarity_score"],
            "experience_score": analysis["experience_score"],
            "quality_score": analysis["quality_score"],
            "matched_skills": analysis["matching_keywords"][:12],
            "missing_skills": analysis["missing_keywords"][:10],
            "status": _status_badge(score),
            "resume_preview": text[:280],
        })

    if not leaderboard:
        raise HTTPException(422, "No readable PDF resumes could be parsed.")

    leaderboard.sort(key=lambda c: c["score"], reverse=True)
    return {
        "mode": "uploaded_pdfs",
        "total_screened": len(leaderboard),
        "candidates": leaderboard,
    }
