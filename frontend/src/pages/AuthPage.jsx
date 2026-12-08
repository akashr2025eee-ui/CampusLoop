import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, BookOpen, Check, Eye, EyeOff, GraduationCap, Sparkles } from "lucide-react";
import CampusLoopMark from "../components/CampusLoopMark";
import { useAuth } from "../hooks/useAuth";
import { api, getError, uploadFile } from "../services/api";

const initialForm = { name: "", email: "", password: "", college: "", department: "", yearOfStudy: "", registerNumber: "", phone: "", role: "student" };

export default function AuthPage({ mode }) {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [avatarFile, setAvatarFile] = useState(null);
  const [verificationCode, setVerificationCode] = useState("");
  const [verificationSent, setVerificationSent] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [resetToken, setResetToken] = useState(params.get("token") || "");
  const isRegister = mode === "register";

  if (user) return <Navigate to={user.role === "admin" ? "/admin" : "/"} replace />;
  const isForgot = mode === "forgot";
  const isReset = mode === "reset";

  async function sendVerificationCode() {
    if (!form.email.trim()) {
      setError("Enter your email address first.");
      return;
    }
    setError(""); setMessage(""); setSendingCode(true);
    try {
      const { data } = await api.post("/auth/send-verification-code", { email: form.email });
      setVerificationSent(true);
      setVerificationCode("");
      setMessage(data.message);
    } catch (requestError) { setError(getError(requestError)); }
    finally { setSendingCode(false); }
  }

  async function submit(event) {
    event.preventDefault();
    setError(""); setMessage(""); setBusy(true);
    try {
      if (isForgot) {
        const { data } = await api.post("/auth/forgot-password", { email: form.email });
        setMessage(data.message + (data.resetToken ? ` Development reset token: ${data.resetToken}` : ""));
      } else if (isReset) {
        if (form.password !== confirmPassword) throw new Error("Your passwords don't match.");
        const { data } = await api.post("/auth/reset-password", { token: resetToken, password: form.password });
        setMessage(data.message);
      } else if (isRegister) {
        if (form.password.length < 8) throw new Error("Use a password with at least 8 characters.");
        if (form.password !== confirmPassword) throw new Error("Your passwords don't match.");
        if (!verificationSent) throw new Error("Verify your email address before creating an account.");
        const created = await register({ ...form, verificationCode });
        if (avatarFile) {
          const avatar = await uploadFile(avatarFile);
          await api.patch("/auth/profile", { avatar });
        }
        navigate(created.role === "admin" ? "/admin" : "/", { replace: true });
      } else {
        const signedIn = await login({ email: form.email, password: form.password });
        navigate(signedIn.role === "admin" ? "/admin" : "/", { replace: true });
      }
    } catch (requestError) { setError(getError(requestError)); }
    finally { setBusy(false); }
  }

  return (
    <div className="auth-page">
      <div className="auth-visual"><Link to="/" className="auth-brand"><CampusLoopMark/> CampusLoop</Link><div className="auth-visual-copy"><div className="eyebrow"><span/> YOUR PEOPLE. YOUR PLACE.</div><h1>Find your people.<br/>Make your <em>moment.</em></h1><p>The clubs, conversations, and campus moments that make college yours.</p><div className="auth-community"><div className="avatar-stack"><span>J</span><span>M</span><span>A</span><span>+</span></div><div><b>Your campus, all connected</b><small>One place to meet, share and show up</small></div></div></div><div className="auth-visual-foot"><span>Connect. Collaborate. Campus Life.</span><span>YOUR CAMPUS, YOUR LOOP</span></div><div className="auth-orb orb-one"/><div className="auth-orb orb-two"/></div>
      <section className="auth-panel"><div className="auth-panel-inner">
        <Link to="/" className="back-home"><ArrowLeft size={16}/> Back to campus</Link>
        <div className="auth-heading">{isRegister ? <><div className="auth-icon"><GraduationCap size={21}/></div><h2>Join your campus</h2><p>Create your CampusLoop account to get started.</p></> : isForgot ? <><div className="auth-icon"><BookOpen size={20}/></div><h2>Reset your password</h2><p>We’ll help you get back into your campus community.</p></> : isReset ? <><div className="auth-icon"><BookOpen size={20}/></div><h2>Choose a new password</h2><p>Make it secure and memorable.</p></> : <><div className="auth-icon"><Sparkles size={19}/></div><h2>Welcome back</h2><p>Sign in to pick up where your campus left off.</p></>}</div>
        {error && <div className="alert alert-error">{error}</div>}{message && <div className="alert alert-success">{message}</div>}
        <form className="auth-form" onSubmit={submit}>
          {isRegister && <>
            <label>Full name<input required maxLength="100" autoComplete="name" placeholder="e.g. Maya Chen" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}/></label>
            <label>College name<input required placeholder="Your college or university" value={form.college} onChange={(e) => setForm({ ...form, college: e.target.value })}/></label>
          </>}
          {!isReset && <label>Email address<input required type="email" autoComplete="email" placeholder="you@college.edu" value={form.email} onChange={(e) => { setForm({ ...form, email: e.target.value }); setVerificationSent(false); setVerificationCode(""); setMessage(""); }}/></label>}
          {isRegister && <div className="verification-controls"><span>Verify this address before creating your account.</span><button type="button" className="secondary-btn" onClick={sendVerificationCode} disabled={sendingCode}>{sendingCode ? <><span className="spinner"/> Sending…</> : verificationSent ? "Resend code" : "Send verification code"}</button></div>}
          {isRegister && verificationSent && <label>Email verification code<input required type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength="6" placeholder="Enter the 6-digit code" value={verificationCode} onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, "").slice(0, 6))}/></label>}
          {isRegister && <div className="field-row"><label>Department<input placeholder="e.g. Computer Science" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })}/></label><label>Year of study<select value={form.yearOfStudy} onChange={(e) => setForm({ ...form, yearOfStudy: e.target.value })}><option value="">Select year</option>{["1st year","2nd year","3rd year","4th year","Graduate"].map((item) => <option key={item}>{item}</option>)}</select></label></div>}
          {isRegister && <div className="field-row"><label>Register number<input placeholder="Optional" value={form.registerNumber} onChange={(e) => setForm({ ...form, registerNumber: e.target.value })}/></label><label>Phone number<input type="tel" placeholder="Optional" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}/></label></div>}
          {isRegister && <label>Profile picture<input type="file" accept="image/*" onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}/></label>}
          {isRegister && import.meta.env.VITE_ALLOW_ADMIN_REGISTRATION === "true" && <label>Account type<select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}><option value="student">Student</option><option value="admin">Initial administrator setup</option></select><small>Initial admin creation only; disable this setting after setup.</small></label>}
          {isReset && <label>Reset token<input required value={resetToken} onChange={(e) => setResetToken(e.target.value)} placeholder="Paste your reset token"/></label>}
          {!isForgot && <label>Password<div className="password-wrap"><input required type={showPassword ? "text" : "password"} minLength="8" autoComplete={isRegister ? "new-password" : "current-password"} placeholder="At least 8 characters" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}/><button type="button" className="password-toggle" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div></label>}
          {(isRegister || isReset) && <label>Confirm password<input required type="password" autoComplete="new-password" minLength="8" placeholder="Enter your password again" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}/></label>}
          {!isRegister && !isForgot && !isReset && <div className="auth-between"><label className="check-label"><input type="checkbox"/><span>Keep me signed in</span></label><Link to="/forgot-password">Forgot password?</Link></div>}
          <button className="primary-btn auth-submit" disabled={busy}>{busy ? <><span className="spinner spinner-light"/> Please wait…</> : <>{isRegister ? "Create your account" : isForgot ? "Send reset instructions" : isReset ? "Update password" : "Sign in to CampusLoop"} <ArrowRight size={17}/></>}</button>
        </form>
        <div className="auth-switch">{isRegister ? <>Already part of CampusLoop? <Link to="/login">Sign in <ArrowRight size={14}/></Link></> : <>New to your campus community? <Link to="/register">Create an account <ArrowRight size={14}/></Link></>}</div>
        <div className="auth-terms"><Check size={14}/> Your campus community, in one thoughtful space.</div>
      </div></section>
    </div>
  );
}
