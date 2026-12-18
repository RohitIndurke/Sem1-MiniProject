import { Badge, ProgressBar } from "react-bootstrap";
import { Check } from "lucide-react";

export function Stepper({ currentStep }) {
  const steps = [
    { number: 1, label: "Target Job" },
    { number: 2, label: "Upload Resume" },
    { number: 3, label: "ATS Analysis" },
    { number: 4, label: "Tailor & PDF" },
  ];

  const progressPct = ((currentStep - 1) / (steps.length - 1)) * 100;

  return (
    <div className="mb-4">
      <div className="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-2">
        {steps.map((step) => {
          const isCompleted = step.number < currentStep;
          const isActive = step.number === currentStep;
          return (
            <div key={step.number} className="d-flex align-items-center gap-2">
              <Badge
                pill
                bg={isCompleted || isActive ? "primary" : "secondary"}
                className="d-inline-flex align-items-center justify-content-center"
                style={{ width: "24px", height: "24px" }}
              >
                {isCompleted ? <Check size={13} /> : step.number}
              </Badge>
              <span
                className={`small ${
                  isActive ? "fw-bold text-dark" : isCompleted ? "fw-medium text-secondary" : "text-muted"
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
      <ProgressBar now={progressPct} style={{ height: "5px" }} />
    </div>
  );
}
