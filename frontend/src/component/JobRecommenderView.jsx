import { useEffect, useRef, useState } from "react";
import { Card, Row, Col, Form, Button, Badge, Alert, Spinner } from "react-bootstrap";
import { Upload, Sparkles, ArrowRight, Check, Plus, Briefcase } from "lucide-react";
import { API_BASE } from "../lib/api";

export function JobRecommenderView({ existingResumeText, onTailorForJob }) {
  const [category, setCategory] = useState("ALL");
  const [categories, setCategories] = useState([]);
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const fileRef = useRef(null);

  useEffect(() => {
    fetch(`${API_BASE}/jobs/categories`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.categories && setCategories(d.categories))
      .catch(() => {});
  }, []);

  const runRecommend = async (selectedFile = file) => {
    if (!selectedFile && !existingResumeText) {
      setError("Upload a resume PDF first.");
      return;
    }
    setLoading(true);
    setError("");

    const fd = new FormData();
    if (selectedFile) {
      fd.append("file", selectedFile);
    } else if (existingResumeText) {
      fd.append("resume_text", existingResumeText);
    }
    if (category && category !== "ALL") fd.append("category", category);
    fd.append("limit", "8");

    try {
      const res = await fetch(`${API_BASE}/jobs/recommend`, { method: "POST", body: fd });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.detail || "Failed to recommend jobs");
      }
      const data = await res.json();
      setResult(data);
    } catch (e) {
      setError(e.message || "Error matching jobs");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-100 mx-auto d-flex flex-column gap-3" style={{ maxWidth: "900px" }}>
      <Card className="shadow-sm border">
        <Card.Body className="p-4">
          <h4 className="fw-bold mb-1">Best-Fit Job Recommender</h4>
          <p className="text-muted small mb-3">
            Upload your resume once to rank the best matching job roles from the dataset.
          </p>

          <Row className="g-2 align-items-center">
            <Col sm={4}>
              <Form.Select size="sm" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="ALL">All Job Categories</option>
                {categories.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name} ({c.count})
                  </option>
                ))}
              </Form.Select>
            </Col>

            <Col sm="auto">
              <Button
                size="sm"
                variant="outline-secondary"
                onClick={() => fileRef.current?.click()}
                className="d-inline-flex align-items-center gap-1"
              >
                <Upload size={14} />
                <span>{file ? file.name : "Upload Resume PDF"}</span>
              </Button>
              <Form.Control
                ref={fileRef}
                type="file"
                accept=".pdf,application/pdf"
                className="d-none"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setFile(f);
                    runRecommend(f);
                  }
                }}
              />
            </Col>

            {existingResumeText && !file && (
              <Col sm="auto">
                <Button
                  size="sm"
                  variant="primary"
                  disabled={loading}
                  onClick={() => runRecommend(null)}
                  className="d-inline-flex align-items-center gap-1"
                >
                  <Sparkles size={14} /> Match Current Resume
                </Button>
              </Col>
            )}

            {file && (
              <Col sm="auto">
                <Button
                  size="sm"
                  variant="primary"
                  disabled={loading}
                  onClick={() => runRecommend(file)}
                  className="d-inline-flex align-items-center gap-1"
                >
                  <Sparkles size={14} /> Find Matching Jobs
                </Button>
              </Col>
            )}
          </Row>

          {error && (
            <Alert variant="danger" className="py-2 small mt-3 mb-0">
              {error}
            </Alert>
          )}
        </Card.Body>
      </Card>

      {loading && (
        <Card className="shadow-sm border text-center py-5">
          <Spinner animation="border" variant="primary" className="mx-auto mb-2" />
          <div className="small text-muted">Scoring your resume against job postings...</div>
        </Card>
      )}

      {!loading && result && (
        <>
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 px-1 small text-muted">
            <span>
              Evaluated {result.total_evaluated} job descriptions • Top {result.recommendations?.length || 0} matches
            </span>
            {result.detected_skills?.length > 0 && (
              <span>
                Detected: <strong>{result.detected_skills.slice(0, 6).join(", ")}</strong>
              </span>
            )}
          </div>

          {result.recommendations?.map((job, idx) => (
            <Card key={`${job.job_id}-${idx}`} className="shadow-sm border">
              <Card.Body className="p-3 p-sm-4">
                <div className="d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3 mb-3">
                  <div>
                    <div className="d-flex align-items-center gap-2 flex-wrap">
                      <Badge bg="primary">#{idx + 1}</Badge>
                      <h6 className="fw-bold mb-0">{job.job_title}</h6>
                      <Badge bg="secondary">{job.category}</Badge>
                    </div>
                    <div className="small text-muted mt-1">
                      Skill Match: <strong>{job.skill_score}%</strong> • Semantic Fit:{" "}
                      <strong>{job.semantic_score}%</strong>
                      {job.years_required != null && (
                        <> • Exp Req: <strong>{job.years_required} yrs</strong></>
                      )}
                    </div>
                  </div>

                  <div className="d-flex align-items-center gap-3">
                    <div className="text-end">
                      <div className="fs-5 fw-bold text-primary">{job.match_score}%</div>
                      <div className="text-muted" style={{ fontSize: "10px" }}>OVERALL FIT</div>
                    </div>
                    <Button
                      size="sm"
                      variant="dark"
                      onClick={() => onTailorForJob(job, result.resume_text)}
                      className="d-inline-flex align-items-center gap-1"
                    >
                      <Briefcase size={13} /> Tailor <ArrowRight size={13} />
                    </Button>
                  </div>
                </div>

                <Row className="g-2 pt-2 border-top small">
                  <Col md={6} className="d-flex flex-wrap gap-1 align-items-center">
                    <span className="fw-bold text-success me-1">Matched:</span>
                    {job.matched_skills?.length ? (
                      job.matched_skills.slice(0, 6).map((s) => (
                        <Badge key={s} bg="success-subtle" text="success" className="border fw-normal">
                          <Check size={10} /> {s}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-muted">General domain overlap</span>
                    )}
                  </Col>
                  <Col md={6} className="d-flex flex-wrap gap-1 align-items-center">
                    <span className="fw-bold text-warning me-1">Missing:</span>
                    {job.missing_skills?.length ? (
                      job.missing_skills.slice(0, 5).map((s) => (
                        <Badge key={s} bg="warning-subtle" text="warning-emphasis" className="border fw-normal">
                          <Plus size={10} /> {s}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-success">All key skills covered</span>
                    )}
                  </Col>
                </Row>
              </Card.Body>
            </Card>
          ))}
        </>
      )}
    </div>
  );
}
