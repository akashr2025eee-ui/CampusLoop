import { useState } from "react";
import { ArrowRight, Check, GraduationCap, Save, UserRound } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { getError, uploadFile } from "../services/api";

export default function ProfilePage() {
  const { user, updateProfile } = useAuth();
  const [form, setForm] = useState({ name: user?.name || "", college: user?.college || "", department: user?.department || "", yearOfStudy: user?.yearOfStudy || "", registerNumber: user?.registerNumber || "", phone: user?.phone || "", bio: user?.bio || "", avatar: user?.avatar || "" });
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  async function save(event) {
    event.preventDefault(); setBusy(true); setError(""); setSaved(false);
    try {
      const values = { ...form };
      if (file) values.avatar = await uploadFile(file);
      await updateProfile(values); setSaved(true); setFile(null);
    } catch (requestError) { setError(getError(requestError)); }
    finally { setBusy(false); }
  }
  return <div className="profile-page"><div className="resource-heading"><div><div className="eyebrow"><span/> YOUR CORNER OF CAMPUS</div><h1>My profile<span className="heading-period">.</span></h1><p>Let your campus community know a little more about you.</p></div></div>{error && <div className="alert alert-error">{error}</div>}{saved && <div className="alert alert-success"><Check size={16}/> Profile saved. Your campus can now see your updates.</div>}
    <div className="profile-edit-layout"><aside className="profile-preview-card"><div className="profile-preview-cover"><div className="profile-preview-orbit"/></div><div className="profile-preview-body"><div className="profile-edit-avatar">{form.avatar ? <img src={form.avatar} alt="Profile"/> : user?.name?.[0]?.toUpperCase()}<label aria-label="Change profile picture"><input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0])}/><span>+</span></label></div><h2>{form.name || user?.name}</h2><p>{form.department || "Your department"}{form.yearOfStudy ? ` · ${form.yearOfStudy}` : ""}</p><div className="profile-campus"><GraduationCap size={15}/>{form.college || user?.college}</div><span className="profile-role">{user?.role}</span></div><div className="profile-preview-foot"><span><span className="campus-dot"/> MEMBER SINCE {new Date(user?.createdAt || Date.now()).toLocaleDateString(undefined,{month:"short",year:"numeric"}).toUpperCase()}</span></div></aside>
      <form className="profile-form-card" onSubmit={save}><div className="profile-form-heading"><div><div className="section-kicker">A LITTLE ABOUT YOU</div><h2>Personal details</h2></div><div className="profile-form-icon"><UserRound size={18}/></div></div><div className="profile-fields"><label>Full name<input required maxLength="100" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}/></label><label>Email address<input disabled value={user?.email || ""}/><small>Email addresses can't be changed here.</small></label><label>College / university<input required value={form.college} onChange={(e) => setForm({ ...form, college: e.target.value })}/></label><div className="field-row"><label>Department<input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })}/></label><label>Year of study<input value={form.yearOfStudy} onChange={(e) => setForm({ ...form, yearOfStudy: e.target.value })}/></label></div><div className="field-row"><label>Register number<input value={form.registerNumber} onChange={(e) => setForm({ ...form, registerNumber: e.target.value })}/></label><label>Phone number<input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}/></label></div><label className="field-wide">A little about you<textarea rows="4" maxLength="500" placeholder="What are you studying, building, or interested in?" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })}/><small>{form.bio.length}/500</small></label></div><div className="profile-form-footer"><span>Your information is only shared with your campus community.</span><button className="primary-btn" disabled={busy}>{busy ? "Saving..." : <><Save size={16}/> Save changes <ArrowRight size={15}/></>}</button></div></form></div>
  </div>;
}
