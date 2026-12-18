import { useRef, useState } from "react";
import { Card, Form, Button, Alert, Spinner } from "react-bootstrap";
import { Upload, FileText } from "lucide-react";

export function UploadResumeCard({ onBack, onFileUploaded, analyzing, error }) {
  const [file, setFile] = useState(null);
  const fileInputRef = useRef(null);

  const handleSelectFile = (f) => {
    if (!f) return;
    const isPdf = f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      alert("Please upload a PDF file.");
      return;
    }
    setFile(f);
    onFileUploaded?.(f);
  };

  return (
    <Card className="shadow-sm border">
      <Card.Body className="p-4">
        <div className="d-flex justify-content-between align-items-center mb-4">
          <div>
            <h4 className="fw-bold mb-1">Upload Your Resume</h4>
            <p className="text-muted small mb-0">Select a PDF file to run ATS analysis</p>
          </div>
          <Button
            variant="link"
            size="sm"
            onClick={onBack}
            disabled={analyzing}
            className="text-decoration-none text-secondary p-0"
          >
            ← Back
          </Button>
        </div>

        {analyzing ? (
          <div className="py-5 text-center">
            <Spinner animation="border" variant="primary" className="mb-3" />
            <p className="fw-medium text-secondary mb-0">Analyzing resume...</p>
          </div>
        ) : (
          <>
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer.files?.[0]) handleSelectFile(e.dataTransfer.files[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              className="border border-2 border-dashed rounded-3 p-4 text-center bg-light cursor-pointer mb-3"
            >
              <Upload size={26} className="text-secondary mb-2" />
              <p className="fw-medium mb-1">Click to choose a PDF or drag it here</p>
              <p className="text-muted small mb-0">PDF format only</p>
              <Form.Control
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="d-none"
                onChange={(e) => handleSelectFile(e.target.files?.[0])}
              />
            </div>

            {file && (
              <Alert variant="light" className="border d-flex justify-content-between align-items-center py-2 px-3 small">
                <span className="d-flex align-items-center gap-2">
                  <FileText size={16} className="text-primary" />
                  <strong>{file.name}</strong>
                  <span className="text-muted">({(file.size / 1024).toFixed(0)} KB)</span>
                </span>
                <Button variant="link" size="sm" className="p-0 fw-semibold" onClick={() => onFileUploaded?.(file)}>
                  Analyze →
                </Button>
              </Alert>
            )}

            {error && (
              <Alert variant="danger" className="py-2 small mb-0">
                {error}
              </Alert>
            )}
          </>
        )}
      </Card.Body>
    </Card>
  );
}
