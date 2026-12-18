from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from app.data.cache import DATA

router = APIRouter()

SKILL_TO_TOPIC_HINTS = {
    "python": "Python",
    "fastapi": "Python",
    "flask": "Python",
    "django": "Python",
    "javascript": "JavaScript",
    "typescript": "TypeScript",
    "react": "React",
    "redux": "React",
    "next.js": "Next.js",
    "node.js": "Node.js & REST APIs",
    "express": "Node.js & REST APIs",
    "rest api": "Node.js & REST APIs",
    "jwt": "Node.js & REST APIs",
    "sql": "SQL & Databases",
    "postgresql": "SQL & Databases",
    "mysql": "SQL & Databases",
    "sqlite": "SQL & Databases",
    "mongodb": "MongoDB",
    "docker": "Docker & DevOps",
    "kubernetes": "Docker & DevOps",
    "ci/cd": "Docker & DevOps",
    "aws": "Docker & DevOps",
    "java": "Java",
    "spring": "Java",
    "spring boot": "Java",
    "machine learning": "Machine Learning & AI",
    "deep learning": "Machine Learning & AI",
    "nlp": "Machine Learning & AI",
    "scikit-learn": "Machine Learning & AI",
    "computer vision": "Machine Learning & AI",
}


class GapQuestionsRequest(BaseModel):
    skills: list[str] = []
    limit: int = 10


@router.get("/topics")
def get_question_topics():
    df = DATA.get("questions")
    if df is None or df.empty:
        raise HTTPException(503, "Questions dataset is not loaded")

    topics = []
    for topic_name, group in df.groupby("topic", sort=False):
        diff_counts = group["difficulty"].value_counts().to_dict()
        topics.append({
            "name": str(topic_name),
            "count": int(len(group)),
            "easy": int(diff_counts.get("Easy", 0)),
            "medium": int(diff_counts.get("Medium", 0)),
            "hard": int(diff_counts.get("Hard", 0)),
        })

    return {"total_questions": int(len(df)), "topics": topics}


@router.get("/")
def get_questions(
    topic: str | None = Query(None),
    difficulty: str | None = Query(None),
    search: str | None = Query(None),
    limit: int = Query(25, ge=1, le=100),
):
    df = DATA.get("questions")
    if df is None or df.empty:
        raise HTTPException(503, "Questions dataset is not loaded")

    filtered = df
    if topic and topic != "ALL":
        filtered = filtered[
            filtered["topic"].astype(str).str.lower() == topic.strip().lower()
        ]

    if difficulty and difficulty != "ALL":
        filtered = filtered[
            filtered["difficulty"].astype(str).str.lower() == difficulty.strip().lower()
        ]

    if search and search.strip():
        q = search.strip()
        mask = (
            filtered["question"].astype(str).str.contains(q, case=False, na=False, regex=False)
            | filtered["key_points"].astype(str).str.contains(q, case=False, na=False, regex=False)
            | filtered["topic"].astype(str).str.contains(q, case=False, na=False, regex=False)
        )
        filtered = filtered[mask]

    subset = filtered.head(limit)
    records = subset.astype(object).where(subset.notna(), "").to_dict(orient="records")
    for rec in records:
        rec["key_points_list"] = [
            p.strip() for p in str(rec.get("key_points", "")).split(";") if p.strip()
        ]

    return {
        "total": int(len(filtered)),
        "questions": records,
    }


@router.post("/from-gaps")
def get_questions_from_skills(payload: GapQuestionsRequest):
    df = DATA.get("questions")
    if df is None or df.empty:
        raise HTTPException(503, "Questions dataset is not loaded")

    matched_topics: list[str] = []
    for raw_skill in payload.skills:
        s = raw_skill.strip().lower()
        mapped = SKILL_TO_TOPIC_HINTS.get(s)
        if mapped and mapped not in matched_topics:
            matched_topics.append(mapped)

    if matched_topics:
        filtered = df[df["topic"].isin(matched_topics)]
    else:
        filtered = df

    subset = filtered.head(max(1, min(payload.limit, 25)))
    records = subset.astype(object).where(subset.notna(), "").to_dict(orient="records")
    for rec in records:
        rec["key_points_list"] = [
            p.strip() for p in str(rec.get("key_points", "")).split(";") if p.strip()
        ]

    return {
        "matched_topics": matched_topics,
        "total": int(len(records)),
        "questions": records,
    }

