import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, ArrowUpRight, Bell, BookOpen, CalendarDays, Check, CircleHelp, Clock3, Heart, MapPin, MessageCircle, Plus, Search, Send, ShoppingBag, Sparkles, Users, X } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import ClubWorkspace from "../components/ClubWorkspace";
import { useAuth } from "../hooks/useAuth";
import { api, getError, uploadFile } from "../services/api";
import { formatRelativeTime as ago } from "../utils/date";

const configs = {
  feed: { endpoint: "posts", title: "Campus feed", eyebrow: "THE CAMPUS CONVERSATION", subtitle: "Ideas, moments, questions — from people right here on campus.", create: "Start a conversation", filters: [{ key: "category", label: "All topics", options: ["General", "Academic", "Technology", "Events", "Sports", "Entertainment", "Help & Support"] }, { key: "department", label: "Department" }], fields: [{ key: "content", label: "What's on your mind?", multiline: true, required: true }, { key: "category", label: "Topic", type: "select", options: ["General", "Academic", "Technology", "Events", "Sports", "Entertainment", "Help & Support"] }, { key: "department", label: "Department", placeholder: "e.g. Computer Science" }, { key: "image", label: "Add an image", type: "file", accept: "image/*" }] },
  announcements: { endpoint: "announcements", title: "Announcements", eyebrow: "CAMPUS BULLETIN", subtitle: "The latest news, notices, and important updates from your campus.", create: "Post an announcement", roles: ["admin", "faculty"], filters: [{ key: "department", label: "Department" }], fields: [{ key: "title", label: "Announcement title", required: true }, { key: "content", label: "Details", multiline: true, required: true }, { key: "department", label: "Department", placeholder: "Leave blank for campus-wide" }, { key: "pinned", label: "Pin this announcement", type: "checkbox" }, { key: "attachment", label: "Attachment (PDF or image)", type: "file", accept: ".pdf,image/*" }, { key: "expiresAt", label: "Expiry date", type: "date" }] },
  events: { endpoint: "events", title: "Events", eyebrow: "MAKE A PLAN", subtitle: "The workshops, meetups, and moments that make campus life.", create: "Create an event", filters: [{ key: "category", label: "All categories", options: ["Technical", "Cultural", "Sports", "Workshops", "Hackathons", "Seminars"] }], fields: [{ key: "title", label: "Event name", required: true }, { key: "description", label: "About the event", multiline: true, required: true }, { key: "category", label: "Category", type: "select", options: ["Technical", "Cultural", "Sports", "Workshops", "Hackathons", "Seminars"] }, { key: "date", label: "Date and time", type: "datetime-local", required: true }, { key: "venue", label: "Venue", required: true }, { key: "registrationDeadline", label: "Registration deadline", type: "datetime-local" }, { key: "maxParticipants", label: "Participant limit", type: "number" }, { key: "image", label: "Event image", type: "file", accept: "image/*" }] },
  clubs: { endpoint: "clubs", title: "Clubs & communities", eyebrow: "FIND YOUR PEOPLE", subtitle: "Shared interests make the best starting point. Find yours.", create: "Create a community", fields: [{ key: "name", label: "Community name", required: true }, { key: "description", label: "What brings you together?", multiline: true, required: true }, { key: "department", label: "Department", placeholder: "Optional" }, { key: "logo", label: "Community logo", type: "file", accept: "image/*" }] },
  materials: { endpoint: "materials", title: "Study materials", eyebrow: "SHARE WHAT YOU KNOW", subtitle: "Notes, past papers, and resources to help each other learn.", create: "Share a resource", filters: [{ key: "department", label: "Department" }, { key: "semester", label: "Semester" }, { key: "type", label: "All resource types", options: ["Notes", "Question Paper", "Assignment", "Other"] }], fields: [{ key: "title", label: "Resource name", required: true }, { key: "subject", label: "Subject" }, { key: "department", label: "Department" }, { key: "semester", label: "Semester" }, { key: "type", label: "Resource type", type: "select", options: ["Notes", "Question Paper", "Assignment", "Other"] }, { key: "fileUrl", label: "PDF or image", type: "file", accept: ".pdf,image/*", required: true }] },
  "lost-found": { endpoint: "lost-found", title: "Lost & found", eyebrow: "HELP EACH OTHER OUT", subtitle: "Lost something? Found something? Let's get it back where it belongs.", create: "Post an item", filters: [{ key: "kind", label: "Lost and found", options: ["lost", "found"] }], fields: [{ key: "title", label: "Item name", required: true }, { key: "kind", label: "I have", type: "select", options: ["lost", "found"] }, { key: "description", label: "Description", multiline: true }, { key: "location", label: "Location" }, { key: "date", label: "Date", type: "date" }, { key: "image", label: "Item photo", type: "file", accept: "image/*" }] },
  marketplace: { endpoint: "marketplace", title: "Campus marketplace", eyebrow: "GOOD FINDS, GOOD HANDS", subtitle: "Buy and sell with people in your campus community. No fees, just deals.", create: "List an item", filters: [{ key: "category", label: "All categories", options: ["Books", "Electronics", "Accessories", "Other"] }], fields: [{ key: "title", label: "What are you selling?", required: true }, { key: "description", label: "Details", multiline: true }, { key: "category", label: "Category", type: "select", options: ["Books", "Electronics", "Accessories", "Other"] }, { key: "price", label: "Price", type: "number", required: true }, { key: "image", label: "Product photo", type: "file", accept: "image/*" }] },
  notifications: { endpoint: "notifications", title: "Notifications", eyebrow: "STAY IN THE LOOP", subtitle: "A little nudge when something happens in your campus community.", create: null, fields: [] },
  "admin-users": { endpoint: "users", title: "Students & faculty", eyebrow: "CAMPUS DIRECTORY", subtitle: "Manage the people in your college community.", create: "Add a campus member", fields: [{ key: "name", label: "Full name", required: true }, { key: "email", label: "College email", type: "email", required: true }, { key: "college", label: "College name", required: true }, { key: "role", label: "Account type", type: "select", options: ["student", "faculty"] }, { key: "department", label: "Department" }, { key: "yearOfStudy", label: "Year of study" }, { key: "registerNumber", label: "Register number" }, { key: "phone", label: "Phone number" }] }
};

function initials(user) { return user?.name?.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "CL"; }
function formatPrice(value) { return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value) || 0); }
export default function ResourcePage({ type }) {
  const config = configs[type] || configs.feed;
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState(searchParams.get("search") || "");
  const [filters, setFilters] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({});
  const [commentText, setCommentText] = useState({});
  const [replyText, setReplyText] = useState({});
  const [replyingTo, setReplyingTo] = useState(null);
  const [openClub, setOpenClub] = useState(null);
  const [participantsOpen, setParticipantsOpen] = useState({});
  const [eventSearch, setEventSearch] = useState("");
  const [eventDiscovery, setEventDiscovery] = useState(null);
  const [eventDiscoveryError, setEventDiscoveryError] = useState("");
  const [discoveringEvents, setDiscoveringEvents] = useState(false);
  const canCreate = !config.roles || config.roles.includes(user?.role);
  const title = config.title;
  async function discoverEvents(event) {
    event.preventDefault();
    setDiscoveringEvents(true);
    setEventDiscoveryError("");
    setEventDiscovery(null);
    try {
      const { data } = await api.post("/events/discover", { query: eventSearch });
      setEventDiscovery(data);
    } catch (requestError) {
      setEventDiscoveryError(getError(requestError));
    } finally {
      setDiscoveringEvents(false);
    }
  }
  const fetchItems = useCallback(async (search = query, activeFilters = filters) => {
    setLoading(true); setError("");
    try {
      const params = Object.fromEntries(Object.entries({ ...activeFilters, search }).filter(([, value]) => value));
      const { data } = await api.get(`/${config.endpoint}`, { params });
      setItems(data.items || []);
    } catch (requestError) { setError(getError(requestError)); }
    finally { setLoading(false); }
  }, [config.endpoint, query, filters]);
  useEffect(() => { fetchItems(searchParams.get("search") || ""); }, [type, searchParams, fetchItems]);

  async function create(event) {
    event.preventDefault(); setSubmitting(true); setError(""); setNotice("");
    try {
      const body = { ...form };
      for (const field of config.fields) if (field.type === "file" && body[field.key] instanceof File) body[field.key] = await uploadFile(body[field.key]);
      if (type === "feed" && !body.department) body.department = user?.department;
      if (type === "marketplace") body.price = Number(body.price);
      if (type === "events" && body.maxParticipants) body.maxParticipants = Number(body.maxParticipants);
      if (type === "events") {
        if (body.date) body.date = new Date(body.date).toISOString();
        if (body.registrationDeadline) body.registrationDeadline = new Date(body.registrationDeadline).toISOString();
        else delete body.registrationDeadline;
      }
      const { data } = type === "admin-users" ? await api.post("/admin/users", body) : await api.post(`/${config.endpoint}`, body);
      setForm({}); setShowForm(false);
      setNotice(type === "admin-users" ? `Account created for ${data.user.name}. Temporary password: ${data.temporaryPassword}` : "Your post is live. Thanks for being part of campus.");
      await fetchItems();
    } catch (requestError) { setError(getError(requestError)); }
    finally { setSubmitting(false); }
  }
  async function act(request, success) {
    setError(""); setNotice("");
    try { await request(); setNotice(success); await fetchItems(); }
    catch (requestError) { setError(getError(requestError)); }
  }
  async function remove(item) {
    if (!window.confirm("Delete this item? This can't be undone.")) return;
    await act(() => api.delete(`/${config.endpoint}/${item._id}`), "Item deleted.");
  }
  async function deleteCampusAccount(item) {
    if (!window.confirm(`Permanently delete ${item.name}'s account? This can't be undone.`)) return;
    await act(() => api.delete(`/admin/users/${item._id}`), "Campus account deleted.");
  }
  async function comment(item) {
    const text = commentText[item._id]?.trim();
    if (!text) return;
    await act(() => api.post(`/posts/${item._id}/comments`, { text }), "Comment added.");
    setCommentText((current) => ({ ...current, [item._id]: "" }));
  }
  async function reply(item, commentItem) {
    const text = replyText[commentItem._id]?.trim();
    if (!text) return;
    await act(() => api.post(`/posts/${item._id}/comments/${commentItem._id}/replies`, { text }), "Reply added.");
    setReplyText((current) => ({ ...current, [commentItem._id]: "" }));
    setReplyingTo(null);
  }
  async function report(item) {
    const reason = window.prompt("Tell the campus moderators why you are reporting this post:");
    if (!reason?.trim()) return;
    await act(() => api.post("/reports", { targetType: "Post", targetId: item._id, reason: reason.trim() }), "Your report was sent to campus moderators.");
  }
  async function share(item) {
    const url = `${window.location.origin}/feed?post=${item._id}`;
    try { await navigator.clipboard.writeText(url); setNotice("Post link copied to your clipboard."); }
    catch { setNotice(`Share this campus post: ${url}`); }
  }
  async function toggleEvent(item) {
    const userId = user?.id || user?._id;
    const registered = item.participants?.some((participant) => String(participant?._id || participant) === userId);
    await act(
      () => registered ? api.delete(`/events/${item._id}/register`) : api.post(`/events/${item._id}/register`),
      registered ? "Your event registration was cancelled." : "You're on the guest list."
    );
  }
  async function markAllRead() {
    await act(() => api.patch("/notifications/read-all"), "All notifications marked as read.");
    window.dispatchEvent(new Event("campusloop:notifications-read"));
  }
  async function edit(item) {
    const updated = {};
    if (type === "feed") {
      const content = window.prompt("Edit your post", item.content);
      if (content === null) return;
      if (!content.trim()) return setError("A post cannot be empty.");
      updated.content = content.trim();
    } else {
      const titleValue = window.prompt("Edit the title", item.title);
      if (titleValue === null) return;
      const content = window.prompt("Edit the details", item.content);
      if (content === null) return;
      if (!titleValue.trim() || !content.trim()) return setError("Title and details are required.");
      updated.title = titleValue.trim();
      updated.content = content.trim();
    }
    await act(() => api.patch(`/${config.endpoint}/${item._id}`, updated), "Changes saved.");
  }
  const description = useMemo(() => config.subtitle, [config.subtitle]);

  return <div className="resource-page">
    <div className="resource-heading"><div><div className="eyebrow"><span/> {config.eyebrow}</div><h1>{title}<span className="heading-period">.</span></h1><p>{description}</p></div><div className="heading-actions">{type === "notifications" && <button className="secondary-btn" onClick={markAllRead}><Check size={15}/> Mark all as read</button>}{canCreate && config.create && <button className="primary-btn create-btn" onClick={() => { setShowForm(!showForm); setForm({}); }}><Plus size={17}/>{config.create}</button>}</div></div>
    {error && <div className="alert alert-error">{error}</div>}{notice && <div className="alert alert-success">{notice}</div>}
    {showForm && <form className="create-card" onSubmit={create}><div className="create-card-head"><div><span className="section-kicker">SHARE WITH YOUR COMMUNITY</span><h2>{config.create}</h2></div><button type="button" className="icon-btn" onClick={() => setShowForm(false)} aria-label="Close"><X size={18}/></button></div><div className="create-form-grid">
      {config.fields.map((field) => <label key={field.key} className={field.multiline ? "field-wide" : ""}>{field.label}{field.type === "select" ? <select required={field.required} value={form[field.key] ?? field.options[0]} onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}>{field.options.map((option) => <option key={option} value={option}>{option}</option>)}</select> : field.type === "checkbox" ? <span className="checkbox-input"><input type="checkbox" checked={Boolean(form[field.key])} onChange={(e) => setForm({ ...form, [field.key]: e.target.checked })}/> Pin to the top of announcements</span> : field.type === "file" ? <input type="file" accept={field.accept} required={field.required} onChange={(e) => setForm({ ...form, [field.key]: e.target.files?.[0] })}/> : field.multiline ? <textarea required={field.required} rows="4" placeholder="Share a little more..." value={form[field.key] || ""} onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}/> : <input required={field.required} type={field.type || "text"} min={field.type === "number" ? "0" : field.type === "datetime-local" ? new Date().toISOString().slice(0, 16) : undefined} placeholder={field.placeholder || ""} value={form[field.key] || ""} onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}/>}</label>)}
      </div><div className="create-card-actions"><span>Be kind. This is your community.</span><button className="primary-btn" disabled={submitting}>{submitting ? <><span className="spinner spinner-light"/> Publishing…</> : <><Send size={15}/> Publish</>}</button></div></form>}
    {type === "events" && <section className="event-discovery-card">
     <div className="event-discovery-heading"><span className="event-discovery-icon"><Sparkles size={18}/></span><div><span className="section-kicker">AI-POWERED WEB SEARCH</span><h2>Discover college events across Tamil Nadu</h2><p>Find public events by city, topic, or date. Results include links to their sources.</p></div></div>
     <form className="event-discovery-form" onSubmit={discoverEvents}><label htmlFor="event-discovery-query">What are you looking for?</label><div><input id="event-discovery-query" maxLength={300} placeholder="e.g. Hackathons in Chennai this month or cultural fests in Coimbatore" value={eventSearch} onChange={(event) => setEventSearch(event.target.value)} required/><button className="primary-btn" disabled={discoveringEvents}>{discoveringEvents ? <><span className="spinner spinner-light"/> Searching…</> : <><Search size={15}/> Find events</>}</button></div></form>
     {eventDiscoveryError && <p className="event-discovery-error" role="alert">{eventDiscoveryError}</p>}
     {discoveringEvents && <div className="event-discovery-loading" role="status"><span className="spinner"/> Searching current public listings…</div>}
     {eventDiscovery && <div className="event-discovery-result" aria-live="polite"><p>{eventDiscovery.answer}</p>{eventDiscovery.citations?.length > 0 && <div className="event-discovery-sources"><b>Sources</b>{eventDiscovery.citations.map((source) => <a href={source.url} key={source.url} target="_blank" rel="noopener noreferrer">{source.title}<ArrowUpRight size={13}/></a>)}</div>}<small>Search results may change. Confirm event details with the organizer before attending.</small></div>}
    </section>}
    <div className="resource-toolbar"><div className="resource-count">{loading ? "Gathering the latest..." : <><b>{items.length}</b> {items.length === 1 ? "update" : "updates"} from your campus</>}</div><div className="resource-toolbar-actions">{config.filters?.map((field) => field.options ? <select aria-label={field.label} key={field.key} value={filters[field.key] || ""} onChange={(e) => setFilters({ ...filters, [field.key]: e.target.value })}><option value="">{field.label}</option>{field.options.map((option) => <option value={option} key={option}>{option}</option>)}</select> : <input key={field.key} aria-label={`Filter by ${field.label.toLowerCase()}`} placeholder={field.label} value={filters[field.key] || ""} onChange={(e) => setFilters({ ...filters, [field.key]: e.target.value })}/>)}<form className="resource-search" onSubmit={(e) => { e.preventDefault(); setSearchParams(query ? { search: query } : {}); }}><Search size={16}/><input aria-label={`Search ${title}`} placeholder={`Search ${title.toLowerCase()}...`} value={query} onChange={(e) => setQuery(e.target.value)}/><button type="submit">Search</button></form></div></div>
    {loading ? <div className="resource-loading"><span className="spinner"/> Bringing your campus to you...</div> : items.length === 0 ? <div className="empty-state"><div className="empty-icon"><SparklesIcon type={type}/></div><span className="section-kicker">A LITTLE QUIET AROUND HERE</span><h2>No {title.toLowerCase()} just yet.</h2><p>{query ? "Try a different search or clear your filters." : "Be the first to share something with your campus community."}</p>{canCreate && config.create && <button className="secondary-btn" onClick={() => setShowForm(true)}><Plus size={16}/> {config.create}</button>}</div> :
      <div className={type === "feed" ? "feed-list" : "resource-grid"}>
        {items.map((item) => <article className={`resource-card ${type === "feed" ? "post-card" : ""} ${type === "announcements" ? "announcement-card" : ""}`} key={item._id}>
          {type === "feed" ? <><div className="post-author"><div className="avatar">{initials(item.author)}</div><div><b>{item.author?.name || "Campus member"}</b><small>{item.author?.department || item.department || "Campus community"} · {ago(item.createdAt)}</small></div><span className="post-tag">{item.category}</span></div><p className="post-content">{item.content}</p>{item.image && <img className="post-image" src={item.image} alt="Post attachment"/>}<div className="post-actions"><button onClick={() => act(() => api.post(`/posts/${item._id}/like`), "Reaction saved.")}><Heart size={17}/> {item.likes?.length || 0}</button><span><MessageCircle size={16}/> {item.comments?.length || 0} comments</span><button onClick={() => share(item)}>Share</button>{user?.role !== "admin" && String(item.author?._id) !== (user?.id || user?._id) && <button className="delete-action" onClick={() => report(item)}>Report</button>}{String(item.author?._id) === (user?.id || user?._id) && <button className="delete-action" onClick={() => edit(item)}>Edit</button>}{(String(item.author?._id) === (user?.id || user?._id) || user?.role === "admin") && <button className="delete-action" onClick={() => remove(item)}><X size={16}/> Delete</button>}</div><div className="comments-list">{item.comments?.slice(-3).map((comment, index) => <div className="comment-thread" key={comment._id || index}><div className="comment-row"><div className="avatar avatar-tiny">{initials(comment.author)}</div><p><b>{comment.author?.name || "Campus member"}</b> {comment.text}</p><button className="reply-link" onClick={() => setReplyingTo(replyingTo === comment._id ? null : comment._id)}>Reply</button></div>{comment.replies?.map((replyItem) => <div className="comment-row reply-row" key={replyItem._id}><div className="avatar avatar-tiny">{initials(replyItem.author)}</div><p><b>{replyItem.author?.name || "Campus member"}</b> {replyItem.text}</p></div>)}{replyingTo === comment._id && <form className="comment-form reply-form" onSubmit={(e) => { e.preventDefault(); reply(item, comment); }}><input aria-label="Write a reply" placeholder="Write a reply..." value={replyText[comment._id] || ""} onChange={(e) => setReplyText({ ...replyText, [comment._id]: e.target.value })}/><button aria-label="Send reply"><Send size={15}/></button></form>}</div>)}</div><form className="comment-form" onSubmit={(e) => { e.preventDefault(); comment(item); }}><input aria-label="Write a comment" placeholder="Add to the conversation..." value={commentText[item._id] || ""} onChange={(e) => setCommentText({ ...commentText, [item._id]: e.target.value })}/><button aria-label="Send comment"><Send size={16}/></button></form></> :
          type === "announcements" ? <><div className="announcement-top"><span className={item.pinned ? "announcement-label pinned-tag" : "announcement-label"}>{item.pinned ? "★ PINNED" : "CAMPUS UPDATE"}</span><span>{ago(item.createdAt)}</span></div><h2>{item.title}</h2><p>{item.content}</p><div className="announcement-foot"><span>{item.department || "All departments"}</span>{item.attachment && <a href={item.attachment} target="_blank" rel="noreferrer"><ArrowDownToLine size={15}/> Attachment</a>}{canCreate && <><button className="delete-action" onClick={() => edit(item)}>Edit</button><button className="delete-action" onClick={() => remove(item)}>Delete</button></>}</div></> :
          type === "events" ? <><div className="event-card-cover">{item.image ? <img src={item.image} alt=""/> : <div className="event-placeholder"><CalendarDaysIcon/><span>{item.category}</span></div>}<div className="event-date-badge"><b>{new Date(item.date).getDate()}</b><span>{new Date(item.date).toLocaleDateString(undefined,{month:"short"}).toUpperCase()}</span></div></div><div className="event-card-content"><span className="event-category">{item.category}</span><h2>{item.title}</h2><p>{item.description}</p><div className="event-detail"><Clock3 size={14}/>{new Date(item.date).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})}</div><div className="event-detail"><MapPin size={14}/>{item.venue}</div>{item.registrationDeadline && <div className="event-detail registration-deadline"><Clock3 size={14}/>Register by {new Date(item.registrationDeadline).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})}</div>}<div className="event-card-actions"><span><Users size={15}/> {item.participants?.length || 0}{item.maxParticipants ? ` / ${item.maxParticipants}` : ""} going</span>{(item.participants?.some((participant) => String(participant?._id || participant) === (user?.id || user?._id)) || (item.status === "upcoming" && (!item.registrationDeadline || new Date(item.registrationDeadline) > new Date()))) ? <button className="secondary-btn compact-btn" onClick={() => toggleEvent(item)}>{item.participants?.some((participant) => String(participant?._id || participant) === (user?.id || user?._id)) ? "Cancel registration" : <>Join event <ArrowUpRight size={15}/></>}</button> : <span className="registration-closed">Registration closed</span>}</div>{item.participants?.length > 0 && <><button className="reply-link attendee-toggle" onClick={() => setParticipantsOpen({ ...participantsOpen, [item._id]: !participantsOpen[item._id] })}>{participantsOpen[item._id] ? "Hide attendees" : "View registered attendees"}</button>{participantsOpen[item._id] && <div className="attendee-list">{item.participants.map((participant) => <span key={participant._id}>{participant.name}{participant.department ? ` · ${participant.department}` : ""}</span>)}</div>}</>}{(user?.role === "admin" || String(item.author?._id) === (user?.id || user?._id)) && <button className="delete-action" onClick={() => remove(item)}>Delete event</button>}</div></> :
          type === "clubs" ? <><div className="club-card-top">{item.logo ? <img src={item.logo} alt=""/> : <div className="club-avatar">{item.name?.[0]}</div>}<span className="club-member-count"><Users size={14}/>{item.members?.length || 0}</span></div><span className="section-kicker">{item.department || "CAMPUS COMMUNITY"}</span><h2>{item.name}</h2><p>{item.description}</p><button className="secondary-btn compact-btn join-btn" onClick={() => setOpenClub(openClub === item._id ? null : item._id)}><MessageCircle size={15}/>{openClub === item._id ? "Close community" : "Open community"}</button>{user?.role === "admin" && <button className="delete-action" onClick={() => remove(item)}>Delete community</button>}{openClub === item._id && <ClubWorkspace club={item} user={user} onClose={() => setOpenClub(null)} onError={setError} onNotice={setNotice} onChanged={fetchItems}/>}</> :
          type === "materials" ? <><div className="material-icon"><BookOpen size={20}/></div><span className="post-tag">{item.type}</span><h2>{item.title}</h2><p>{item.subject || "Study resource"} · {item.department || "All departments"}{item.semester ? ` · ${item.semester}` : ""}</p><div className="material-foot"><span>By {item.uploadedBy?.name || "Campus member"}</span><a className="secondary-btn compact-btn" href={item.fileUrl} target="_blank" rel="noreferrer" download><ArrowDownToLine size={15}/> Open resource</a></div>{user?.role === "admin" && <button className="delete-action" onClick={() => remove(item)}>Remove resource</button>}</> :
          type === "lost-found" ? <><div className="lost-image">{item.image ? <img src={item.image} alt="Item"/> : <CircleHelpIcon/>}<span className={`lost-status ${item.status}`}>{item.status === "recovered" ? "RECOVERED" : item.kind?.toUpperCase()}</span></div><h2>{item.title}</h2><p>{item.description}</p><div className="event-detail"><MapPin size={14}/>{item.location || "Location not specified"}</div><div className="material-foot"><span>{item.date ? new Date(item.date).toLocaleDateString() : ago(item.createdAt)}</span>{item.status !== "recovered" && String(item.author?._id) === (user?.id || user?._id) && <button className="secondary-btn compact-btn" onClick={() => act(() => api.patch(`/lost-found/${item._id}`, { status: "recovered" }), "Marked as recovered.")}><Check size={15}/> Recovered</button>}{item.author?.email && <a href={`mailto:${item.author.email}`} className="secondary-btn compact-btn">Contact</a>}</div></> :
          type === "marketplace" ? <><div className="product-image">{item.image ? <img src={item.image} alt={item.title}/> : <div><ShoppingBag size={30}/><span>Campus find</span></div>}<span className={`lost-status ${item.status === "sold" ? "recovered" : ""}`}>{item.status === "sold" ? "SOLD" : item.category}</span></div><div className="product-price">{formatPrice(item.price)}</div><h2>{item.title}</h2><p>{item.description}</p><div className="material-foot"><span>Listed by {item.seller?.name || "Campus member"}</span>{item.seller?.email && <a href={`mailto:${item.seller.email}`} className="secondary-btn compact-btn">Contact seller</a>}{String(item.seller?._id) === (user?.id || user?._id) && item.status !== "sold" && <button className="secondary-btn compact-btn" onClick={() => act(() => api.patch(`/marketplace/${item._id}`, { status: "sold" }), "Listing marked as sold.")}><Check size={15}/> Mark sold</button>}{user?.role === "admin" && <button className="delete-action" onClick={() => remove(item)}>Remove listing</button>}</div></> :
          type === "notifications" ? <div className={`notification-row ${item.read ? "" : "unread"}`}><div className="notification-icon"><Bell size={17}/></div><div><p>{item.message}</p><small>{ago(item.createdAt)}</small></div>{!item.read && <button aria-label="Mark as read" onClick={() => act(() => api.patch(`/notifications/${item._id}`, { read: true }), "Notification marked as read.")}><Check size={16}/></button>}</div> :
          <><div className="user-directory-avatar">{initials(item)}</div><h2>{item.name}</h2><p>{item.role} · {item.department || "Department not set"}</p><div className="material-foot"><span>{item.email}</span><span className={`user-status ${item.isActive ? "online" : ""}`}>{item.isActive ? "Active" : "Deactivated"}</span></div><select aria-label={`Set ${item.name}'s role`} value={item.role} onChange={(e) => act(() => api.patch(`/users/${item._id}`, { role: e.target.value }), "Account role updated.")}><option value="student">Student</option><option value="faculty">Faculty</option><option value="admin">Admin</option></select>{item.role !== "admin" && <button className="secondary-btn compact-btn" onClick={() => act(() => api.patch(`/users/${item._id}`, { isActive: !item.isActive }), item.isActive ? "Account deactivated." : "Account reactivated.")}>{item.isActive ? "Deactivate account" : "Reactivate account"}</button>} {item.role !== "admin" && <button className="delete-action" onClick={() => deleteCampusAccount(item)}>Delete account</button>}</>
          }
        </article>)}
      </div>}
  </div>;
}

function SparklesIcon({ type }) {
  const Icon = type === "materials" ? BookOpen : type === "marketplace" ? ShoppingBag : type === "clubs" ? Users : type === "notifications" ? Bell : Sparkles;
  return <Icon size={25}/>;
}
function CalendarDaysIcon() { return <CalendarDays size={27}/>; }
function CircleHelpIcon() { return <CircleHelp size={27}/>; }
