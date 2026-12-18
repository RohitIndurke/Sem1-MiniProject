from datetime import datetime, timezone
from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Query
from pydantic import BaseModel
from app.db.database import save_submission, fetch_submissions, is_db_connected
from app.utils.pdf_extractor import extract_text_from_pdf
from app.services.ats_analyzer import analyze_resume_against_jd, validate_resume_document

router = APIRouter()


class RescoreRequest(BaseModel):
    resume_text: str
    jd: str
    job_title: str | None = None
    years_required: float | None = None


@router.post("/analyze")
async def analyze_resume(
    file: UploadFile = File(...),
    jd: str = Form(...),
    job_title: str | None = Form(None),
    years_required: float | None = Form(None),
):
    filename = file.filename or ""
    content_type = file.content_type or ""
    if not (filename.lower().endswith(".pdf") or content_type == "application/pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported")

    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")

    try:
        resume_text = extract_text_from_pdf(contents)
    except Exception as e:
        raise HTTPException(status_code=422, detail=f"Failed to extract text from PDF: {str(e)}")

    if not resume_text.strip():
        raise HTTPException(
            status_code=422,
            detail="Could not extract readable text from this PDF. Please ensure it is not a scanned image.",
        )

    is_valid_resume, invalid_reason = validate_resume_document(resume_text)
    if not is_valid_resume:
        raise HTTPException(status_code=422, detail=invalid_reason)

    analysis = analyze_resume_against_jd(
        resume_text=resume_text,
        jd_text=jd,
        job_title=job_title,
        years_required=years_required,
    )

    doc = {
        "filename": filename,
        "file_size": len(contents),
        "job_title": job_title or "Custom Target Job",
        "jd": jd,
        "resume_text_preview": resume_text[:400],
        "analysis": analysis,
        "created_at": datetime.now(timezone.utc),
    }
    inserted_id = await save_submission(doc)

    return {
        "status": "success",
        "id": inserted_id,
        "filename": filename,
        "resume_text": resume_text,
        "analysis": analysis,
        "connected_to_atlas": is_db_connected(),
        "message": f"Resume analyzed successfully! Score: {analysis['score']}% ({analysis['match_level']})",
    }


@router.post("/rescore")
async def rescore_resume(payload: RescoreRequest):
    if not payload.resume_text.strip() or not payload.jd.strip():
        raise HTTPException(status_code=400, detail="Both resume_text and jd are required")

    analysis = analyze_resume_against_jd(
        resume_text=payload.resume_text,
        jd_text=payload.jd,
        job_title=payload.job_title,
        years_required=payload.years_required,
    )
    return {
        "status": "success",
        "analysis": analysis,
    }


@router.get("/submissions")
async def get_all_submissions(
    limit: int = Query(20, ge=1, le=50),
    skip: int = Query(0, ge=0),
):
    items, total = await fetch_submissions(limit=limit, skip=skip)
    return {
        "total": total,
        "limit": limit,
        "skip": skip,
        "submissions": items,
        "connected_to_atlas": is_db_connected(),
    }
