import { useEffect, useState } from "react";
import { Activity, ArrowRight, Bell, CalendarDays, MessageSquareText, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, getError } from "../services/api";

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { api.get("/admin/stats").then(({ data }) => setStats(data)).catch((requestError) => setError(getError(requestError))); }, []);
  const metrics = stats ? [
    ["Total students", stats.students, Users, "indigo"], ["Faculty members", stats.faculty, GraduationIcon, "blue"],
    ["Campus posts", stats.posts, Activity, "amber"], ["Upcoming events", stats.events, CalendarDays, "mint"],
    ["Communities", stats.clubs, Users, "rose"], ["Announcements", stats.announcements, Bell, "violet"]
  ] : [];
  return <div className="admin-dashboard"><div className="resource-heading"><div><div className="eyebrow"><span/> CAMPUS AT A GLANCE</div><h1>Admin overview<span className="heading-period">.</span></h1><p>Your community, in the numbers that matter.</p></div><Link to="/admin/users" className="primary-btn"><Users size={16}/> Manage people</Link></div>{error && <div className="alert alert-error">{error}</div>}
    <div className="stats-grid">{stats ? metrics.map(([label, value, Icon, color]) => <div className="stat-card" key={label}><div className={`stat-icon ${color}`}><Icon size={18}/></div><span>{label}</span><b>{value.toLocaleString()}</b><small><span className="stat-dot"/> Current total</small></div>) : <div className="resource-loading"><span className="spinner"/> Gathering campus stats...</div>}</div>
    <div className="admin-bottom-grid"><section className="admin-chart-card"><div className="admin-card-heading"><div><span className="section-kicker">COMMUNITY OVERVIEW</span><h2>Campus activity</h2></div><span>Current totals</span></div>{stats && <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={[{ name: "People", students: stats.students, faculty: stats.faculty }, { name: "Content", students: stats.posts, faculty: stats.announcements }, { name: "Activities", students: stats.events, faculty: stats.clubs }]} barGap={9}><CartesianGrid vertical={false} strokeDasharray="3 5" stroke="var(--line)"/><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 12 }}/><YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 12 }}/><Tooltip cursor={{ fill: "var(--surface-alt)" }} contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 12 }}/><Bar dataKey="students" fill="#4f46e5" radius={[5,5,0,0]} name="Students / posts / events"/><Bar dataKey="faculty" fill="#60a5fa" radius={[5,5,0,0]} name="Faculty / notices / clubs"/></BarChart></ResponsiveContainer></div>}</section>
      <section className="admin-tools-card"><span className="section-kicker">QUICK MANAGEMENT</span><h2>Keep things moving.</h2><p>Jump into the areas that keep your campus community humming.</p><Link to="/announcements"><span className="admin-tool-icon icon-indigo"><Bell size={17}/></span><span><b>Campus announcements</b><small>Share an important update</small></span><ArrowRight size={15}/></Link><Link to="/events"><span className="admin-tool-icon icon-blue"><CalendarDays size={17}/></span><span><b>Events & activities</b><small>Make something happen</small></span><ArrowRight size={15}/></Link><Link to="/admin/reports"><span className="admin-tool-icon icon-amber"><MessageSquareText size={17}/></span><span><b>Community reports</b><small>See what needs attention</small></span><ArrowRight size={15}/></Link></section></div>
  </div>;
}
function GraduationIcon(props) { return <Users {...props}/>; }
