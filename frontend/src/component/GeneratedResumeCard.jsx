import { useMemo, useState } from "react";
import { Card, Row, Col, Form, Button, Badge, Alert } from "react-bootstrap";
import { Check, RotateCcw, Plus, RefreshCw, Printer, TrendingUp } from "lucide-react";
import { API_BASE } from "../lib/api";

export function GeneratedResumeCard({
  analysis,
  jdText,
  resumeText,
  selectedJobMeta,
  onReset,
  onBack,
}) {
  const profile = analysis?.parsed_profile || {};
  const initialSkills = useMemo(() => {
    if (profile.skills_text) return profile.skills_text;
    return analysis?.matching_keywords?.join(", ") || "";
  }, [profile.skills_text, analysis?.matching_keywords]);

  const hasStructuredSections = Boolean(
    profile.summary || profile.skills_text || profile.experience_text || profile.projects_text
  );

  const [form, setForm] = useState({
    name: profile.name || "Candidate Name",
    email: profile.email || "",
    phone: profile.phone || "",
    linkedin: profile.linkedin || "",
    github: profile.github || "",
    summary:
      profile.summary ||
      `Results-oriented professional skilled in ${
        analysis?.matching_keywords?.slice(0, 5).join(", ") || "software development"
      }, focused on delivering reliable, high-impact solutions.`,
    skills: initialSkills,
    experience:
      profile.experience_text ||
      (!hasStructuredSections && resumeText ? resumeText.slice(0, 1200) : ""),
    projects: profile.projects_text || "",
    education: profile.education_text || "",
  });

  const [rescoring, setRescoring] = useState(false);
  const [updatedScore, setUpdatedScore] = useState(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const missingList = analysis?.missing_keywords || [];

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleAddSkill = (skill) => {
    const current = form.skills || "";
    if (current.toLowerCase().includes(skill.toLowerCase())) return;
    const next = current.trim() ? `${current.trim()}, ${skill}` : skill;
    updateField("skills", next);
  };

  const buildPlainText = () => {
    return [
      form.name,
      [form.email, form.phone, form.linkedin, form.github].filter(Boolean).join(" | "),
      "",
      form.summary ? `PROFESSIONAL SUMMARY\n${form.summary}` : "",
      form.skills ? `TECHNICAL SKILLS\n${form.skills}` : "",
      form.experience ? `EXPERIENCE\n${form.experience}` : "",
      form.projects ? `PROJECTS\n${form.projects}` : "",
      form.education ? `EDUCATION\n${form.education}` : "",
    ]
      .filter((block) => block !== "")
      .join("\n\n");
  };

  const handleRescore = async () => {
    setRescoring(true);
    try {
      const res = await fetch(`${API_BASE}/ats/rescore`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resume_text: buildPlainText(),
          jd: jdText,
          job_title: selectedJobMeta?.job_title || null,
          years_required: selectedJobMeta?.years_required ?? null,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setUpdatedScore(data.analysis);
      }
    } catch (err) {
      console.error("Rescore error:", err);
    } finally {
      setRescoring(false);
    }
  };

  const handlePrintPdf = async () => {
    setExportingPdf(true);
    try {
      const res = await fetch(`${API_BASE}/resume/render`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template: "minimal", ...form }),
      });
      if (!res.ok) throw new Error("Render failed");
      const html = await res.text();
      const win = window.open("", "_blank", "width=900,height=700");
      if (win) {
        win.document.open();
        win.document.write(html);
        win.document.close();
        win.focus();
        setTimeout(() => win.print(), 300);
      }
    } catch (err) {
      console.error("PDF print error:", err);
    } finally {
      setExportingPdf(false);
    }
  };

  const originalScore = analysis?.score ?? 0;
  const currentScore = updatedScore?.score ?? originalScore;
  const delta = Number((currentScore - originalScore).toFixed(1));

  return (
    <Card className="shadow-sm border">
      <Card.Body className="p-4">
        <div className="d-flex justify-content-between align-items-center pb-3 mb-4 border-bottom">
          <div>
            <h4 className="fw-bold mb-1">Tailor &amp; Export Resume</h4>
            <p className="text-muted small mb-0">
              Edit your sections, add missing skills, re-score, and save as PDF
            </p>
          </div>
          <Button variant="link" size="sm" onClick={onBack} className="text-decoration-none text-secondary p-0">
            ← Back
          </Button>
        </div>

        {/* Live Score Banner */}
        <Card bg="light" className="border mb-4">
          <Card.Body className="py-3 d-flex flex-wrap justify-content-between align-items-center gap-3">
            <div className="d-flex align-items-center gap-3">
              <div>
                <div className="text-muted text-uppercase fw-bold" style={{ fontSize: "10px" }}>
                  Original
                </div>
                <div className="fs-5 fw-bold text-secondary">{originalScore}%</div>
              </div>
              <TrendingUp size={18} className="text-primary" />
              <div>
                <div className="text-muted text-uppercase fw-bold" style={{ fontSize: "10px" }}>
                  Current
                </div>
                <div className="fs-5 fw-bold text-primary">
                  {currentScore}%{" "}
                  {delta !== 0 && (
                    <Badge bg={delta > 0 ? "success" : "danger"} className="ms-1 align-middle">
                      {delta > 0 ? `+${delta}%` : `${delta}%`}
                    </Badge>
                  )}
                </div>
              </div>
            </div>

            <Button
              variant="dark"
              size="sm"
              onClick={handleRescore}
              disabled={rescoring}
              className="d-inline-flex align-items-center gap-1"
            >
              <RefreshCw size={14} className={rescoring ? "spin" : ""} />
              <span>{rescoring ? "Re-scoring..." : "Re-score Tailored Resume"}</span>
            </Button>
          </Card.Body>
        </Card>

        {/* Missing Skill Chips */}
        {missingList.length > 0 && (
          <Alert variant="warning" className="py-3 mb-4">
            <div className="small fw-bold mb-2">
              Click a missing skill to add (only add skills you know):
            </div>
            <div className="d-flex flex-wrap gap-1">
              {missingList.slice(0, 12).map((skill) => {
                const added = form.skills.toLowerCase().includes(skill.toLowerCase());
                return (
                  <Button
                    key={skill}
                    size="sm"
                    variant={added ? "success" : "outline-secondary"}
                    disabled={added}
                    onClick={() => handleAddSkill(skill)}
                    className="d-inline-flex align-items-center gap-1 bg-white text-dark"
                  >
                    {added ? <Check size={12} /> : <Plus size={12} />}
                    {skill}
                  </Button>
                );
              })}
            </div>
          </Alert>
        )}

        {/* Editable Fields */}
        <Form>
          <Row className="g-3 mb-3">
            <Col sm={4}>
              <Form.Label className="small fw-bold text-muted text-uppercase">Full Name</Form.Label>
              <Form.Control
                size="sm"
                type="text"
                value={form.name}
                onChange={(e) => updateField("name", e.target.value)}
              />
            </Col>
            <Col sm={4}>
              <Form.Label className="small fw-bold text-muted text-uppercase">Email</Form.Label>
              <Form.Control
                size="sm"
                type="text"
                value={form.email}
                onChange={(e) => updateField("email", e.target.value)}
              />
            </Col>
            <Col sm={4}>
              <Form.Label className="small fw-bold text-muted text-uppercase">Phone</Form.Label>
              <Form.Control
                size="sm"
                type="text"
                value={form.phone}
                onChange={(e) => updateField("phone", e.target.value)}
              />
            </Col>
          </Row>

          <Form.Group className="mb-3">
            <Form.Label className="small fw-bold text-muted text-uppercase">Professional Summary</Form.Label>
            <Form.Control
              size="sm"
              as="textarea"
              rows={2}
              value={form.summary}
              onChange={(e) => updateField("summary", e.target.value)}
            />
          </Form.Group>

          <Form.Group className="mb-3">
            <Form.Label className="small fw-bold text-muted text-uppercase">Technical Skills</Form.Label>
            <Form.Control
              size="sm"
              as="textarea"
              rows={2}
              value={form.skills}
              onChange={(e) => updateField("skills", e.target.value)}
            />
          </Form.Group>

          <Form.Group className="mb-3">
            <Form.Label className="small fw-bold text-muted text-uppercase">
              Experience <span className="fw-normal text-lowercase">(optional)</span>
            </Form.Label>
            <Form.Control
              size="sm"
              as="textarea"
              rows={3}
              value={form.experience}
              placeholder="Optional: Add internships, work roles, and achievements..."
              onChange={(e) => updateField("experience", e.target.value)}
            />
          </Form.Group>

          <Row className="g-3 mb-4">
            <Col sm={6}>
              <Form.Label className="small fw-bold text-muted text-uppercase">Projects</Form.Label>
              <Form.Control
                size="sm"
                as="textarea"
                rows={3}
                value={form.projects}
                onChange={(e) => updateField("projects", e.target.value)}
              />
            </Col>
            <Col sm={6}>
              <Form.Label className="small fw-bold text-muted text-uppercase">Education</Form.Label>
              <Form.Control
                size="sm"
                as="textarea"
                rows={3}
                value={form.education}
                onChange={(e) => updateField("education", e.target.value)}
              />
            </Col>
          </Row>
        </Form>

        {/* Simple Footer */}
        <div className="d-flex justify-content-between align-items-center pt-3 border-top">
          <Button
            variant="outline-secondary"
            size="sm"
            onClick={onReset}
            className="d-inline-flex align-items-center gap-1"
          >
            <RotateCcw size={14} />
            <span>Start Over</span>
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={handlePrintPdf}
            disabled={exportingPdf}
            className="d-inline-flex align-items-center gap-1"
          >
            <Printer size={14} />
            <span>{exportingPdf ? "Rendering..." : "Print / Save PDF"}</span>
          </Button>
        </div>
      </Card.Body>
    </Card>
  );
}
