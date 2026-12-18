import { useState } from "react";
import { Card, Form, Button, Alert, Spinner, InputGroup } from "react-bootstrap";
import { Eye, EyeOff, Check, X } from "lucide-react";
import { API_BASE } from "../lib/api";

const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const NAME_REGEX = /^[A-Za-z][A-Za-z\s'.-]{1,59}$/;

function getPasswordChecks(pwd) {
  return [
    { label: "8–64 characters", ok: pwd.length >= 8 && pwd.length <= 64 },
    { label: "No spaces", ok: pwd.length > 0 && !/\s/.test(pwd) },
    { label: "Uppercase & lowercase letter", ok: /[A-Z]/.test(pwd) && /[a-z]/.test(pwd) },
    { label: "At least one number", ok: /\d/.test(pwd) },
    { label: "At least one special character (@#$!%*?&)", ok: /[^A-Za-z0-9\s]/.test(pwd) },
  ];
}

export function AuthCard({ onSuccess }) {
  const [isSignUp, setIsSignUp] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const passwordChecks = getPasswordChecks(password);

  const validateForm = () => {
    const errs = {};
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim().replace(/\s+/g, " ");

    if (isSignUp) {
      if (cleanName.length < 2 || !NAME_REGEX.test(cleanName)) {
        errs.name = "Enter a valid full name (at least 2 letters, no numbers).";
      }
    }

    if (!EMAIL_REGEX.test(cleanEmail)) {
      errs.email = "Enter a valid email address (e.g. name@example.com).";
    }

    if (!password) {
      errs.password = "Password is required.";
    } else if (/\s/.test(password)) {
      errs.password = "Password cannot contain spaces.";
    } else if (isSignUp) {
      const failed = passwordChecks.find((c) => !c.ok);
      if (failed) {
        errs.password = `Password requirement not met: ${failed.label}.`;
      }
    }

    if (isSignUp && password !== confirmPassword) {
      errs.confirmPassword = "Passwords do not match.";
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const extractApiError = (data) => {
    if (!data?.detail) return "Authentication failed. Please try again.";
    if (typeof data.detail === "string") return data.detail;
    if (Array.isArray(data.detail) && data.detail.length > 0) {
      return data.detail.map((d) => d.msg?.replace(/^Value error,\s*/i, "") || "Invalid input").join(" ");
    }
    return "Authentication failed. Please check your inputs.";
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!validateForm()) return;

    setLoading(true);
    try {
      const endpoint = isSignUp
        ? `${API_BASE}/auth/signup`
        : `${API_BASE}/auth/login`;

      const payload = isSignUp
        ? { name: name.trim(), email: email.trim().toLowerCase(), password }
        : { email: email.trim().toLowerCase(), password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(extractApiError(data));
      }

      const user = data.user || data.users;
      setSuccess(isSignUp ? "Account created successfully!" : "Signed in successfully!");
      localStorage.setItem("ats_user", JSON.stringify(user));

      setTimeout(() => {
        onSuccess?.(user);
      }, 400);
    } catch (err) {
      setError(err.message || "An unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (signUpMode) => {
    setIsSignUp(signUpMode);
    setError(null);
    setSuccess(null);
    setFieldErrors({});
    setConfirmPassword("");
  };

  return (
    <Card className="w-100 shadow-sm border">
      <Card.Body className="p-4">
        <div className="text-center mb-4">
          <h3 className="fw-bold mb-1">SiliconFriends</h3>
          <p className="text-muted small mb-0">
            {isSignUp ? "Create your new account" : "Sign in to your account"}
          </p>
        </div>

        <Form noValidate onSubmit={handleSubmit}>
          {isSignUp && (
            <Form.Group className="mb-3">
              <Form.Label className="small fw-semibold">Full Name</Form.Label>
              <Form.Control
                type="text"
                placeholder="e.g. Rohit Indurke"
                value={name}
                isInvalid={!!fieldErrors.name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
                }}
              />
              <Form.Control.Feedback type="invalid">{fieldErrors.name}</Form.Control.Feedback>
            </Form.Group>
          )}

          <Form.Group className="mb-3">
            <Form.Label className="small fw-semibold">Email address</Form.Label>
            <Form.Control
              type="email"
              placeholder="you@example.com"
              value={email}
              isInvalid={!!fieldErrors.email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
              }}
            />
            <Form.Control.Feedback type="invalid">{fieldErrors.email}</Form.Control.Feedback>
          </Form.Group>

          <Form.Group className="mb-3">
            <Form.Label className="small fw-semibold">Password</Form.Label>
            <InputGroup hasValidation>
              <Form.Control
                type={showPassword ? "text" : "password"}
                placeholder="••••••••"
                value={password}
                isInvalid={!!fieldErrors.password}
                onChange={(e) => {
                  // Block spaces directly while typing or pasting
                  const nextVal = e.target.value.replace(/\s/g, "");
                  setPassword(nextVal);
                  if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                }}
              />
              <Button
                variant="outline-secondary"
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((s) => !s)}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </Button>
              <Form.Control.Feedback type="invalid">{fieldErrors.password}</Form.Control.Feedback>
            </InputGroup>

            {isSignUp && (
              <div className="mt-2 p-2 rounded bg-light border">
                {passwordChecks.map((chk) => (
                  <div
                    key={chk.label}
                    className={`d-flex align-items-center gap-1 ${
                      chk.ok ? "text-success" : "text-muted"
                    }`}
                    style={{ fontSize: "12px" }}
                  >
                    {chk.ok ? <Check size={12} /> : <X size={12} />}
                    <span>{chk.label}</span>
                  </div>
                ))}
              </div>
            )}
          </Form.Group>

          {isSignUp && (
            <Form.Group className="mb-3">
              <Form.Label className="small fw-semibold">Confirm Password</Form.Label>
              <Form.Control
                type={showPassword ? "text" : "password"}
                placeholder="Re-enter password"
                value={confirmPassword}
                isInvalid={!!fieldErrors.confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value.replace(/\s/g, ""));
                  if (fieldErrors.confirmPassword) {
                    setFieldErrors((p) => ({ ...p, confirmPassword: undefined }));
                  }
                }}
              />
              <Form.Control.Feedback type="invalid">
                {fieldErrors.confirmPassword}
              </Form.Control.Feedback>
            </Form.Group>
          )}

          {error && (
            <Alert variant="danger" className="py-2 small">
              {error}
            </Alert>
          )}

          {success && (
            <Alert variant="success" className="py-2 small">
              {success}
            </Alert>
          )}

          <Button type="submit" variant="primary" className="w-100" disabled={loading}>
            {loading ? (
              <>
                <Spinner animation="border" size="sm" className="me-2" />
                Please wait...
              </>
            ) : isSignUp ? (
              "Create Account"
            ) : (
              "Sign In"
            )}
          </Button>

          <div className="text-center mt-3 small text-muted">
            {isSignUp ? (
              <>
                Already have an account?{" "}
                <Button
                  variant="link"
                  size="sm"
                  className="p-0 fw-semibold text-decoration-none"
                  onClick={() => switchMode(false)}
                >
                  Sign In
                </Button>
              </>
            ) : (
              <>
                Don&apos;t have an account?{" "}
                <Button
                  variant="link"
                  size="sm"
                  className="p-0 fw-semibold text-decoration-none"
                  onClick={() => switchMode(true)}
                >
                  Sign Up
                </Button>
              </>
            )}
          </div>
        </Form>
      </Card.Body>
    </Card>
  );
}
