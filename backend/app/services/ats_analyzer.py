import re
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from app.utils.text_cleaner import clean_text, extract_keywords, TECH_SKILLS_DB
from app.data.cache import DATA

ACTION_VERBS = {
    "accelerated", "architected", "automated", "built", "configured", "created",
    "decreased", "delivered", "deployed", "designed", "developed", "drove",
    "engineered", "enhanced", "established", "executed", "expanded", "improved",
    "implemented", "increased", "integrated", "launched", "led", "managed",
    "mentored", "migrated", "optimized", "orchestrated", "reduced", "refactored",
    "scaled", "spearheaded", "streamlined", "tested", "transformed",
}

DEGREE_LEVELS = {
    "phd": 4,
    "doctorate": 4,
    "master": 3,
    "m.sc": 3,
    "msc": 3,
    "m.tech": 3,
    "mtech": 3,
    "mba": 3,
    "mca": 3,
    "bachelor": 2,
    "b.tech": 2,
    "btech": 2,
    "b.e": 2,
    "b.sc": 2,
    "bsc": 2,
    "bca": 2,
    "diploma": 1,
    "associate": 1,
}

SECTION_HEADERS = {
    "summary": [
        "summary", "profile summary", "professional summary", "career summary",
        "executive summary", "objective", "career objective", "profile",
        "about", "about me",
    ],
    "skills": [
        "skills", "technical skills", "core skills", "core competencies",
        "skills & tools", "skills and tools", "technologies", "tech stack",
        "technical stack", "key skills",
    ],
    "experience": [
        "experience", "work experience", "employment", "employment history",
        "professional experience", "work history", "internship", "internships",
        "experience & internships",
    ],
    "projects": [
        "projects", "key projects", "academic projects", "personal projects",
        "featured projects", "notable projects", "selected projects",
    ],
    "education": [
        "education", "academic background", "qualifications",
        "academic qualifications", "education & training", "academics",
    ],
    "certifications": [
        "certifications", "certificates", "licenses", "awards",
        "achievements", "honors", "honors & awards", "extracurricular",
    ],
}


def _detect_education_level(text: str) -> tuple[int, str]:
    lower = text.lower()
    best_rank = 0
    best_label = "Not Detected"
    label_map = {
        4: "Doctorate / PhD",
        3: "Master's Degree",
        2: "Bachelor's Degree",
        1: "Diploma / Associate",
    }
    for key, rank in DEGREE_LEVELS.items():
        if re.search(r"(?<![a-z0-9])" + re.escape(key) + r"(?![a-z0-9])", lower):
            if rank > best_rank:
                best_rank = rank
                best_label = label_map[rank]
    return best_rank, best_label


def _estimate_years_experience(experience_text: str, summary_text: str = "") -> float:
    """
    Estimates work experience years from experience and summary sections only
    (excluding education dates like 2023 - 2026).
    """
    combined = f"{summary_text}\n{experience_text}".strip().lower()
    if not combined:
        return 0.0

    explicit = [
        float(m)
        for m in re.findall(
            r"(\d+(?:\.\d+)?)\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:experience|exp)\b",
            combined,
        )
    ]
    if explicit:
        valid = [x for x in explicit if x <= 25.0]
        if valid:
            return max(valid)

    if not experience_text.strip():
        return 0.0

    ranges = re.findall(
        r"\b(20\d{2}|19\d{2})\s*[-–to]+\s*(20\d{2}|present|current|now)\b",
        experience_text.lower(),
    )
    total_years = 0.0
    for start_s, end_s in ranges:
        start_y = int(start_s)
        end_y = 2026 if end_s in {"present", "current", "now"} else int(end_s)
        if 1980 <= start_y <= end_y <= 2030:
            total_years += max(0.5, float(end_y - start_y))
    return round(min(total_years, 25.0), 1)


def _extract_jd_required_years(jd_text: str, explicit_years: float | None = None) -> float:
    """
    Extracts required years of experience from JD text first (e.g. '0-1 years', '2+ years'),
    falling back to explicit metadata only if reasonable (<= 10).
    """
    lower = (jd_text or "").lower()
    range_matches = re.findall(
        r"(\d+)\s*[-–to]+\s*(\d+)\s*(?:years?|yrs?)(?:\s+of\s+experience)?",
        lower,
    )
    if range_matches:
        mins = [int(a) for a, b in range_matches if int(a) <= 15]
        if mins:
            return float(min(mins))

    single_matches = re.findall(
        r"(\d+)\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:experience|exp|minimum|related|relevant)?",
        lower,
    )
    if single_matches:
        nums = [int(m) for m in single_matches if int(m) <= 15]
        if nums:
            return float(min(nums))

    if explicit_years is not None and 0 <= float(explicit_years) <= 10.0:
        return float(explicit_years)
    return 0.0


def _merge_pdf_lines(lines: list[str], preserve_lines: bool = False) -> str:
    """
    Cleans stray PDF bullets and rejoins soft-wrapped PDF lines into readable text.
    """
    cleaned: list[str] = []
    for raw in lines:
        line = re.sub(r"\s+", " ", raw).strip()
        # Drop empty/orphan bullet lines like "•" or "-"
        if not line or re.fullmatch(r"[•\-*▪·◦●|]+", line):
            continue
        cleaned.append(line)

    if not cleaned:
        return ""
    if preserve_lines:
        return "\n".join(cleaned)

    merged: list[str] = []
    for line in cleaned:
        is_bullet = bool(re.match(r"^[•\-*▪·◦●]\s*", line))
        if not merged or is_bullet:
            merged.append(line)
            continue

        prev = merged[-1]
        # Join if previous line didn't end a sentence/header and current starts lowercase or continues a phrase
        ends_sentence = prev.endswith((".", "!", "?", ":"))
        starts_continuation = line[0].islower() or (
            not ends_sentence
            and "|" not in line
            and not re.match(r"^[A-Z][a-zA-Z0-9\s/&-]{1,28}:", line)
            and len(prev) > 35
        )
        if starts_continuation:
            merged[-1] = f"{prev} {line}"
        else:
            merged.append(line)

    return "\n".join(merged)


def parse_resume_profile(resume_text: str) -> dict:
    """
    Extracts structured sections and contact metadata from raw resume text.
    """
    lines = [line.strip() for line in (resume_text or "").splitlines() if line.strip()]
    email_match = re.search(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b", resume_text or "")
    phone_match = re.search(r"(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}", resume_text or "")
    linkedin_match = re.search(r"(?:https?://)?(?:www\.)?linkedin\.com/in/[\w-]+", resume_text or "", re.I)
    github_match = re.search(r"(?:https?://)?(?:www\.)?github\.com/[\w-]+", resume_text or "", re.I)

    # Guess name from first clean non-contact line
    candidate_name = "Candidate Name"
    for line in lines[:5]:
        if "@" in line or re.search(r"\d{5,}", line) or "resume" in line.lower():
            continue
        if 2 <= len(line.split()) <= 5 and len(line) <= 50:
            candidate_name = line
            break

    buckets: dict[str, list[str]] = {
        "summary": [],
        "skills": [],
        "experience": [],
        "projects": [],
        "education": [],
        "certifications": [],
        "other": [],
    }
    current_section = "other"

    for line in lines:
        normalized = re.sub(r"[:\-_|•]+", " ", line.lower()).strip()
        normalized = re.sub(r"\s+", " ", normalized)
        matched_section = None
        if len(normalized.split()) <= 4:
            for sec, aliases in SECTION_HEADERS.items():
                if normalized in aliases:
                    matched_section = sec
                    break
        if matched_section:
            current_section = matched_section
            continue
        buckets[current_section].append(line)

    summary_text = _merge_pdf_lines(buckets["summary"][:10], preserve_lines=False).replace("\n", " ")
    skills_text = _merge_pdf_lines(buckets["skills"][:20], preserve_lines=True)
    experience_text = _merge_pdf_lines(buckets["experience"][:45], preserve_lines=False)
    projects_text = _merge_pdf_lines(buckets["projects"][:45], preserve_lines=False)
    education_text = _merge_pdf_lines(buckets["education"][:15], preserve_lines=True)

    bullets = [l for l in lines if l.startswith(("-", "•", "*", "▪", "·")) or len(l) > 40]
    quantified_bullets = [
        b for b in bullets if re.search(r"\d+%|\$\d+|\d+\+|\d+x\b|\b\d+(?:\.\d+)?/\d+\b", b.lower())
    ]
    used_verbs = sorted({w for w in ACTION_VERBS if re.search(r"\b" + w + r"\b", (resume_text or "").lower())})

    edu_rank, edu_label = _detect_education_level(resume_text or "")
    est_years = _estimate_years_experience(experience_text, summary_text)

    return {
        "name": candidate_name,
        "email": email_match.group(0) if email_match else "",
        "phone": phone_match.group(0) if phone_match else "",
        "linkedin": linkedin_match.group(0) if linkedin_match else "",
        "github": github_match.group(0) if github_match else "",
        "summary": summary_text,
        "skills_text": skills_text,
        "experience_text": experience_text,
        "projects_text": projects_text,
        "education_text": education_text,
        "detected_sections": [
            k for k in ("summary", "skills", "experience", "projects", "education") if buckets[k]
        ],
        "estimated_years": est_years,
        "education_level": edu_label,
        "education_rank": edu_rank,
        "quantified_bullet_count": len(quantified_bullets),
        "action_verbs": used_verbs,
    }


def validate_resume_document(resume_text: str, profile: dict | None = None) -> tuple[bool, str]:
    """
    Checks whether an uploaded PDF looks like an actual resume rather than
    notes, assignments, or unrelated documents.
    """
    if not resume_text or len(resume_text.split()) < 15:
        return False, "The uploaded PDF has too little text to be a resume."

    p = profile if profile is not None else parse_resume_profile(resume_text)
    has_contact = bool(p.get("email") or p.get("phone") or p.get("linkedin") or p.get("github"))
    core_sections = [
        s for s in p.get("detected_sections", [])
        if s in {"skills", "experience", "projects", "education"}
    ]

    if not has_contact and len(core_sections) < 2:
        return (
            False,
            "This PDF does not appear to be a resume (missing contact details and standard sections like Skills, Education, Experience, or Projects). Please upload a valid resume PDF.",
        )

    if len(resume_text.split()) > 2500 and not core_sections:
        return (
            False,
            "This PDF looks like a long document or notes rather than a resume. Please upload a concise resume PDF.",
        )

    return True, ""


def _compute_dataset_benchmark(score: float) -> dict:
    df = DATA.get("matches")
    if df is not None and not df.empty and "final_score" in df.columns:
        try:
            scores = df["final_score"].dropna()
            max_val = float(scores.max()) if len(scores) else 100.0
            scaled = scores * 100.0 if max_val <= 1.5 else scores
            percentile = round(float((scaled <= score).mean() * 100.0), 1)
            avg_score = round(float(scaled.mean()), 1)
            return {
                "percentile": percentile,
                "dataset_average": avg_score,
                "sample_size": int(len(scaled)),
                "summary": f"Outperforms {percentile}% of {len(scaled):,} benchmarked resume-job pairs",
            }
        except Exception:
            pass
    return {
        "percentile": round(min(max(score * 0.95, 5.0), 99.0), 1),
        "dataset_average": 58.0,
        "sample_size": 0,
        "summary": "Estimated percentile benchmark",
    }


def _generate_interview_questions(missing_skills: list[str], matched_skills: list[str], job_title: str | None) -> list[str]:
    role = job_title or "this role"
    questions: list[str] = []
    for skill in missing_skills[:3]:
        questions.append(
            f"This {role} asks for {skill}. How would you design or implement a production feature using {skill}, and what trade-offs would you watch out for?"
        )
    for skill in matched_skills[:2]:
        questions.append(
            f"Walk through a real project where you used {skill} — what bottleneck or failure did you solve and how did you measure the impact?"
        )
    if not questions:
        questions.append(
            f"Walk me through your most impactful technical project relevant to {role} and the measurable outcome you achieved."
        )
    return questions


def analyze_resume_against_jd(
    resume_text: str,
    jd_text: str,
    job_title: str | None = None,
    years_required: float | None = None,
) -> dict:
    """
    Multi-factor ATS analyzer comparing a resume against a Job Description.
    """
    cleaned_resume = clean_text(resume_text)
    cleaned_jd = clean_text(jd_text)

    if not cleaned_resume:
        return {
            "score": 0.0,
            "similarity_score": 0.0,
            "keyword_match_score": 0.0,
            "matching_keywords": [],
            "missing_keywords": [],
            "match_level": "No Content",
            "status_color": "rose",
            "message": "Resume appears to be empty or unscannable.",
        }

    if not cleaned_jd:
        return {
            "score": 0.0,
            "similarity_score": 0.0,
            "keyword_match_score": 0.0,
            "matching_keywords": [],
            "missing_keywords": [],
            "match_level": "No Job Description",
            "status_color": "rose",
            "message": "Job description is empty.",
        }

    # 1. Calibrated Semantic Relevance (TF-IDF Cosine + Meaningful JD Term Coverage)
    try:
        vectorizer = TfidfVectorizer(
            stop_words="english",
            ngram_range=(1, 1),
            sublinear_tf=True,
            min_df=1,
        )
        tfidf_matrix = vectorizer.fit_transform([cleaned_resume, cleaned_jd])
        raw_sim = float(cosine_similarity(tfidf_matrix[0:1], tfidf_matrix[1:2])[0][0])

        # Also measure coverage of top meaningful JD terms (prevents long boilerplate from crushing score)
        feature_names = vectorizer.get_feature_names_out()
        jd_vec = tfidf_matrix[1].toarray()[0]
        res_tokens = set(re.findall(r"\b[a-z0-9+#.-]{3,}\b", cleaned_resume.lower()))
        top_indices = jd_vec.argsort()[::-1][:25]
        top_jd_terms = [feature_names[i] for i in top_indices if jd_vec[i] > 0]
        term_coverage = (
            sum(1 for t in top_jd_terms if t in res_tokens) / max(len(top_jd_terms), 1)
        )

        # Calibrate 2-doc cosine (typically 0.05..0.55) onto realistic 0..100 scale
        calibrated_cos = min(100.0, (max(raw_sim, 0.0) ** 0.62) * 112.0)
        similarity_score = round(min(100.0, (calibrated_cos * 0.65) + (term_coverage * 100.0 * 0.35)), 1)
    except Exception:
        similarity_score = 0.0

    # 2. Verified Skill Coverage
    resume_skills = extract_keywords(cleaned_resume)
    jd_skills = extract_keywords(cleaned_jd)

    all_matched = resume_skills.intersection(jd_skills)
    all_missing = jd_skills - resume_skills

    def rank_skills(skill_set: set[str]) -> list[str]:
        tech = sorted([s for s in skill_set if s in TECH_SKILLS_DB])
        other = sorted([s for s in skill_set if s not in TECH_SKILLS_DB])
        return tech + other

    ranked_matched = rank_skills(all_matched)
    ranked_missing = rank_skills(all_missing)

    if jd_skills:
        keyword_match_score = round((len(all_matched) / len(jd_skills)) * 100, 1)
    else:
        # Non-technical JD without explicit skill tags: fall back gracefully to semantic score
        keyword_match_score = round(min(similarity_score * 1.4, 85.0), 1)

    # 3. Profile Parsing & Multi-Factor Checks
    profile = parse_resume_profile(resume_text)
    req_years = _extract_jd_required_years(jd_text, years_required)
    cand_years = profile["estimated_years"]

    if req_years <= 0:
        experience_score = 85.0 if cand_years >= 0.5 else 75.0
    elif cand_years >= req_years:
        experience_score = 100.0
    else:
        experience_score = round(max(30.0, (cand_years / req_years) * 100.0), 1)

    jd_edu_rank, jd_edu_label = _detect_education_level(jd_text)
    cand_edu_rank = profile["education_rank"]
    if jd_edu_rank == 0:
        education_score = 90.0 if cand_edu_rank > 0 else 70.0
    elif cand_edu_rank >= jd_edu_rank:
        education_score = 100.0
    elif cand_edu_rank > 0:
        education_score = 65.0
    else:
        education_score = 40.0

    # 4. Resume Structural & Impact Quality Audit
    word_count = len(cleaned_resume.split())
    audit_checks: list[dict] = []
    quality_points = 0

    has_contact = bool(profile["email"] and profile["phone"])
    audit_checks.append({
        "label": "Contact Information",
        "status": "pass" if has_contact else ("warn" if profile["email"] or profile["phone"] else "fail"),
        "detail": "Email and phone detected" if has_contact else "Add clear email and phone number at the top",
    })
    quality_points += 20 if has_contact else (10 if profile["email"] or profile["phone"] else 0)

    has_sections = len(profile["detected_sections"]) >= 3
    audit_checks.append({
        "label": "ATS Section Structure",
        "status": "pass" if has_sections else "warn",
        "detail": f"Detected: {', '.join(profile['detected_sections']) or 'Unstructured text'}",
    })
    quality_points += 25 if has_sections else 10

    q_count = profile["quantified_bullet_count"]
    audit_checks.append({
        "label": "Quantified Impact Metrics",
        "status": "pass" if q_count >= 3 else ("warn" if q_count >= 1 else "fail"),
        "detail": f"{q_count} bullets include measurable numbers/metrics (target: 3+)",
    })
    quality_points += 25 if q_count >= 3 else (15 if q_count >= 1 else 5)

    verb_count = len(profile["action_verbs"])
    audit_checks.append({
        "label": "Strong Action Verbs",
        "status": "pass" if verb_count >= 4 else "warn",
        "detail": f"{verb_count} strong action verbs used ({', '.join(profile['action_verbs'][:4]) or 'none detected'})",
    })
    quality_points += 15 if verb_count >= 4 else 7

    good_length = 200 <= word_count <= 950
    audit_checks.append({
        "label": "Resume Length & Density",
        "status": "pass" if good_length else "warn",
        "detail": f"{word_count} words (recommended 220–900 words for 1–2 pages)",
    })
    quality_points += 15 if good_length else 8

    quality_score = round(min(float(quality_points), 100.0), 1)

    # 5. Weighted Composite ATS Score
    composite_score = round(
        (keyword_match_score * 0.42)
        + (similarity_score * 0.28)
        + (experience_score * 0.12)
        + (education_score * 0.08)
        + (quality_score * 0.10),
        1,
    )
    composite_score = min(max(composite_score, 0.0), 100.0)

    if composite_score >= 75:
        match_level = "Strong Match"
        status_color = "emerald"
    elif composite_score >= 52:
        match_level = "Good Match"
        status_color = "blue"
    elif composite_score >= 32:
        match_level = "Moderate Match"
        status_color = "amber"
    else:
        match_level = "Needs Improvement"
        status_color = "rose"

    recommendations: list[str] = []
    if ranked_missing:
        recommendations.append(f"Add missing priority skills where applicable: {', '.join(ranked_missing[:5])}.")
    if q_count < 3:
        recommendations.append("Quantify at least 3 achievements with numbers (e.g., 'Reduced API latency by 35%').")
    if req_years > 0 and cand_years < req_years:
        recommendations.append(
            f"JD specifies {req_years:g}+ yrs experience (~{cand_years:g} yrs detected); highlight internships, freelance, or production projects."
        )
    if not profile["linkedin"] and not profile["github"]:
        recommendations.append("Include a GitHub or LinkedIn URL so recruiters and ATS parsers verify your portfolio.")

    return {
        "score": composite_score,
        "similarity_score": similarity_score,
        "keyword_match_score": keyword_match_score,
        "experience_score": experience_score,
        "education_score": education_score,
        "quality_score": quality_score,
        "factor_scores": {
            "skills": keyword_match_score,
            "semantic": similarity_score,
            "experience": experience_score,
            "education": education_score,
            "quality": quality_score,
        },
        "experience_summary": {
            "candidate_years": cand_years,
            "required_years": req_years,
        },
        "education_summary": {
            "candidate_level": profile["education_level"],
            "required_level": jd_edu_label,
        },
        "matching_keywords": ranked_matched[:20],
        "missing_keywords": ranked_missing[:16],
        "total_matched": len(all_matched),
        "total_missing": len(all_missing),
        "match_level": match_level,
        "status_color": status_color,
        "resume_word_count": word_count,
        "jd_word_count": len(cleaned_jd.split()),
        "audit_checks": audit_checks,
        "recommendations": recommendations,
        "benchmark": _compute_dataset_benchmark(composite_score),
        "interview_questions": _generate_interview_questions(ranked_missing, ranked_matched, job_title),
        "parsed_profile": profile,
    }
