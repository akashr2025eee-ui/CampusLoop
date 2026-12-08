import { useEffect, useState } from "react";
import { Check, Flag, MessageSquareText } from "lucide-react";
import { api, getError } from "../services/api";

export default function ReportsPage() {
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  async function load() {
    try { const { data } = await api.get("/admin/reports"); setItems(data.items); }
    catch (requestError) { setError(getError(requestError)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  async function resolve(item) {
    try { await api.patch(`/reports/${item._id}`, { status: "resolved" }); await load(); }
    catch (requestError) { setError(getError(requestError)); }
  }
  return <div className="resource-page"><div className="resource-heading"><div><div className="eyebrow"><span/> COMMUNITY CARE</div><h1>Community reports<span className="heading-period">.</span></h1><p>Review reports submitted by people in your campus community.</p></div></div>{error && <div className="alert alert-error">{error}</div>}{loading ? <div className="resource-loading"><span className="spinner"/> Checking reports...</div> : items.length ? <div className="feed-list">{items.map((item) => <article className="report-card" key={item._id}><div className="report-icon"><Flag size={17}/></div><div className="report-copy"><span className="section-kicker">{item.targetType} · {new Date(item.createdAt).toLocaleDateString()}</span><h2>{item.reason}</h2><p>Reported by {item.reporter?.name || "Campus member"} ({item.reporter?.email})</p><div className={`report-status ${item.status}`}>{item.status}</div></div>{item.status !== "resolved" && <button className="secondary-btn compact-btn" onClick={() => resolve(item)}><Check size={15}/> Resolve</button>}</article>)}</div> : <div className="empty-state"><div className="empty-icon"><MessageSquareText size={24}/></div><span className="section-kicker">ALL QUIET</span><h2>No community reports.</h2><p>When someone flags an issue, it will appear here for review.</p></div>}</div>;
}
