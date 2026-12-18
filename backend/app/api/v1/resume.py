import re
from pathlib import Path
from fastapi import APIRouter
from fastapi.responses import HTMLResponse
from jinja2 import Environment, FileSystemLoader, select_autoescape
from pydantic import BaseModel
from app.utils.text_cleaner import extract_keywords
from app.services.ats_analyzer import analyze_resume_against_jd

router = APIRouter()

TEMPLATES_DIR = Path(__file__).resolve().parents[2] / "templates"
jinja_env = Environment(
    loader=FileSystemLoader(str(TEMPLATES_DIR)),
    autoescape=select_autoescape(["html"]),
)

VERB_UPGRADES = [
    (r"\bworked on\b", "Engineered"),
    (r"\bresponsible for\b", "Led"),
    (r"\bhelped (?:with|in|to)\b", "Collaborated on"),
    (r"\bmade\b", "Built"),
    (r"\bcreated a\b", "Architected a"),
    (r"\bused\b", "Leveraged"),
    (r"\bdid\b", "Executed"),
    (r"\bhandled\b", "Managed"),
    (r"\bfixed\b", "Resolved"),
]


class ResumeRenderRequest(BaseModel):
    template: str = "minimal"
    name: str = "Candidate Name"
    email: str = ""
    phone: str = ""
    linkedin: str = ""
    github: str = ""
    summary: str = ""
    skills: str = ""
    experience: str = ""
    projects: str = ""
    education: str = ""


class AutoOptimizeRequest(BaseModel):
    name: str = "Candidate Name"
    email: str = ""
    phone: str = ""
    linkedin: str = ""
    github: str = ""
    summary: str = ""
    skills: str = ""
    experience: str = ""
    projects: str = ""
    education: str = ""
    jd: str = ""
    job_title: str | None = None
    years_required: float | None = None


def _upgrade_verbs(text: str) -> tuple[str, int]:
    if not text.strip():
        return text, 0
    count = 0
    updated = text
    for pattern, replacement in VERB_UPGRADES:
        updated, n = re.subn(pattern, replacement, updated, flags=re.IGNORECASE)
        count += n
    return updated, count


def _assemble_text(name: str, summary: str, skills: str, experience: str, projects: str, education: str) -> str:
    return "\n\n".join(
        part
        for part in [name, summary, skills, experience, projects, education]
        if part and part.strip()
    )


@router.post("/render", response_class=HTMLResponse)
def render_resume_html(payload: ResumeRenderRequest):
    template_name = "mordern.html" if payload.template == "modern" else "minimal.html"
    tpl = jinja_env.get_template(template_name)
    html_out = tpl.render(**payload.model_dump())
    return HTMLResponse(content=html_out)


@router.post("/auto-optimize")
def auto_optimize_resume(payload: AutoOptimizeRequest):
    """
    Pure rule-based & NLP resume optimizer (no LLM):
    - Upgrades weak passive phrases into strong ATS action verbs
    - Surfaces JD-matching core skills cleanly at the top of Skills
    - Aligns Summary with the target job title and matched JD skills
    - Guarantees non-negative score impact before returning
    """
    changes: list[str] = []

    before_text = _assemble_text(
        payload.name,
        payload.summary,
        payload.skills,
        payload.experience,
        payload.projects,
        payload.education,
    )
    before_analysis = analyze_resume_against_jd(
        resume_text=before_text,
        jd_text=payload.jd,
        job_title=payload.job_title,
        years_required=payload.years_required,
    )

    jd_skills = sorted(extract_keywords(payload.jd))
    cand_skills = extract_keywords(before_text)
    matched = [s for s in jd_skills if s in cand_skills]

    # 1. Upgrade weak action verbs in Experience and Projects
    opt_experience, exp_upgrades = _upgrade_verbs(payload.experience)
    opt_projects, proj_upgrades = _upgrade_verbs(payload.projects)
    total_verb_upgrades = exp_upgrades + proj_upgrades
    if total_verb_upgrades > 0:
        changes.append(f"Upgraded {total_verb_upgrades} passive phrase(s) to strong ATS action verbs.")

    # 2. Prioritize JD-matched skills cleanly without filler words
    opt_skills = payload.skills.strip()
    if matched:
        top_skills_line = f"Core Match: {', '.join(matched)}"
        if "core match:" not in opt_skills.lower() and "target role alignment:" not in opt_skills.lower():
            candidate_skills = f"{top_skills_line}\n{opt_skills}" if opt_skills else top_skills_line
            test_text = _assemble_text(
                payload.name, payload.summary, candidate_skills, opt_experience, opt_projects, payload.education
            )
            test_score = analyze_resume_against_jd(
                test_text, payload.jd, payload.job_title, payload.years_required
            )["score"]
            if test_score >= before_analysis["score"]:
                opt_skills = candidate_skills
                changes.append(f"Prioritized {len(matched)} JD-matched skill(s) at the top of Technical Skills.")

    # 3. Align Summary with job title and matched skills only if it improves or preserves score
    opt_summary = payload.summary.strip()
    if payload.job_title or matched:
        role_phrase = payload.job_title.strip() if payload.job_title else ""
        skills_phrase = ", ".join(matched[:6])
        addition = " ".join(p for p in [role_phrase, skills_phrase] if p).strip()
        if addition and addition.lower() not in opt_summary.lower():
            candidate_summary = (
                f"{opt_summary.rstrip('.')}. Focus: {addition}."
                if opt_summary
                else f"Focus: {addition}."
            )
            test_text = _assemble_text(
                payload.name, candidate_summary, opt_skills, opt_experience, opt_projects, payload.education
            )
            test_score = analyze_resume_against_jd(
                test_text, payload.jd, payload.job_title, payload.years_required
            )["score"]
            if test_score >= before_analysis["score"]:
                opt_summary = candidate_summary
                changes.append("Aligned Professional Summary with target role and matched skills.")

    optimized_full = _assemble_text(
        payload.name, opt_summary, opt_skills, opt_experience, opt_projects, payload.education
    )
    updated_analysis = analyze_resume_against_jd(
        resume_text=optimized_full,
        jd_text=payload.jd,
        job_title=payload.job_title,
        years_required=payload.years_required,
    )

    # Final safety guard: never return a lower score than before optimization
    if updated_analysis["score"] < before_analysis["score"]:
        opt_summary = payload.summary
        opt_skills = payload.skills
        opt_experience = payload.experience
        opt_projects = payload.projects
        updated_analysis = before_analysis
        changes = ["Resume wording is already optimized for this target JD; add missing skills you possess to raise your score."]

    if not changes:
        changes.append("Your resume already uses strong verbs and clean JD alignment.")

    return {
        "summary": opt_summary,
        "skills": opt_skills,
        "experience": opt_experience,
        "projects": opt_projects,
        "changes_applied": changes,
        "analysis": updated_analysis,
    }
