import { useEffect, useState } from "react";
import { ArrowRight, ArrowUpRight, CalendarDays, Clock3, Plus, Sparkles, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { api, getError } from "../services/api";
import { formatCampusDate } from "../utils/date";

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState({ announcements: [], events: [], posts: [], clubs: [] });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all(["announcements", "events", "posts", "clubs"].map((name) => api.get(`/${name}?limit=4`).then(({ data: result }) => [name, result.items])))
      .then((entries) => setData(Object.fromEntries(entries)))
      .catch((requestError) => setError(getError(requestError)))
      .finally(() => setLoading(false));
  }, []);
  const now = new Date();
  const deadlines = [
    ...data.events.filter((event) => event.registrationDeadline && new Date(event.registrationDeadline) > now)
      .map((event) => ({ id: event._id, title: event.title, date: event.registrationDeadline, label: "Event registration closes", to: "/events" })),
    ...data.announcements.filter((announcement) => announcement.expiresAt && new Date(announcement.expiresAt) > now)
      .map((announcement) => ({ id: announcement._id, title: announcement.title, date: announcement.expiresAt, label: "Announcement expires", to: "/announcements" }))
  ].sort((a, b) => new Date(a.date) - new Date(b.date)).slice(0, 4);

  return <div className="dashboard-page">
    <div className="welcome-strip"><div><div className="eyebrow"><span/> YOUR CAMPUS, RIGHT NOW</div><h1>Good morning, {user?.name?.split(" ")[0] || "there"} <span className="wave">✦</span></h1><p>A fresh day to learn something, meet someone, make something.</p></div><div className="welcome-date"><CalendarDays size={16}/>{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</div></div>
    {error && <div className="alert alert-error">{error}</div>}
    <div className="dashboard-grid">
      <div className="dashboard-main">
        <section className="feature-card"><div className="feature-text"><div className="eyebrow"><Sparkles size={13}/> CAMPUSLOOP COMMUNITY</div><h2>Where campus<br/>life comes together.</h2><p>Stay in the loop. Find your people. Make the most of every day here.</p><Link className="feature-link" to="/feed">Explore your campus <ArrowRight size={16}/></Link></div><div className="feature-art"><div className="art-ring ring-large"/><div className="art-ring ring-small"/><div className="art-spark">✳</div><div className="art-card art-card-one"><span className="art-dot dot-violet"/> New ideas, every day</div><div className="art-card art-card-two"><span className="art-dot dot-blue"/> Find your people</div><div className="art-glyph">C<span>.</span></div></div></section>
        <div className="section-heading"><div><span className="section-kicker">CAMPUS BULLETIN</span><h2>Happening around you</h2></div><Link to="/announcements">All announcements <ArrowRight size={15}/></Link></div>
        <section className="bulletin-card">
        {loading ? <div className="empty-inline"><span className="spinner"/> Loading campus updates...</div> : data.announcements.length ? data.announcements.slice(0, 3).map((item, index) => <article className="bulletin-item" key={item._id}><div className={`bulletin-marker marker-${index}`}><Sparkles size={16}/></div><div className="bulletin-copy"><div className="bulletin-meta">{item.pinned && <span className="pinned-tag">PINNED</span>}<span>{item.department || "CAMPUS WIDE"}</span><span>·</span><time>{formatCampusDate(item.createdAt)}</time></div><h3>{item.title}</h3><p>{item.content}</p></div><ArrowUpRight size={17} className="bulletin-arrow"/></article>) : <div className="empty-inline">No announcements yet. Check back soon.</div>}
        </section>
        <div className="section-heading"><div><span className="section-kicker">ON YOUR RADAR</span><h2>Upcoming events</h2></div><Link to="/events">Explore events <ArrowRight size={15}/></Link></div>
        <div className="event-preview-grid">{loading ? <div className="empty-inline"><span className="spinner"/> Finding upcoming events...</div> : data.events.slice(0, 2).map((event) => <article className="event-preview" key={event._id}><div className="event-date"><b>{new Date(event.date).getDate()}</b><span>{new Date(event.date).toLocaleDateString(undefined,{month:"short"}).toUpperCase()}</span></div><div className="event-info"><span className="event-category">{event.category}</span><h3>{event.title}</h3><p><Clock3 size={14}/> {event.time || "Time TBA"} <span>·</span> {event.venue}</p><small><Users size={13}/> {event.participants?.length || 0} going</small></div><Link to="/events" aria-label="View events"><ArrowUpRight size={16}/></Link></article>)}</div>
        <div className="section-heading"><div><span className="section-kicker">DON'T MISS OUT</span><h2>Upcoming deadlines</h2></div></div>
        <section className="deadline-list">{loading ? <div className="empty-inline"><span className="spinner"/> Checking deadlines...</div> : deadlines.length ? deadlines.map((deadline) => <Link className="deadline-item" to={deadline.to} key={`${deadline.label}-${deadline.id}`}><span className="deadline-icon"><Clock3 size={15}/></span><span className="deadline-copy"><small>{deadline.label}</small><b>{deadline.title}</b></span><time>{formatCampusDate(deadline.date)}</time><ArrowRight size={14}/></Link>) : <div className="empty-inline">No upcoming deadlines right now.</div>}</section>
      </div>
      <aside className="dashboard-aside">
        <section className="profile-card"><div className="profile-card-cover"><div className="profile-orbit orbit-a"/><div className="profile-orbit orbit-b"/></div><div className="profile-card-content"><div className="profile-avatar">{user?.name?.[0]?.toUpperCase()}</div><h3>{user?.name}</h3><p>{user?.department || "Campus community"}{user?.yearOfStudy ? ` · ${user.yearOfStudy}` : ""}</p><div className="profile-campus"><span className="campus-dot"/> {user?.college}</div><div className="profile-stats"><div><b>{data.posts.length}</b><span>Recent posts</span></div><div><b>{data.clubs.length}</b><span>Communities</span></div><div><b>{data.events.length}</b><span>Events</span></div></div><Link to="/profile" className="profile-view">View your profile <ArrowRight size={15}/></Link></div></section>
        <section className="quick-card"><div className="quick-heading"><div><span className="section-kicker">JUMP RIGHT IN</span><h3>Quick actions</h3></div><div className="quick-spark"><Sparkles size={16}/></div></div><Link to="/feed" className="quick-action"><span className="quick-action-icon icon-indigo"><Plus size={17}/></span><span><b>Share a campus moment</b><small>Post to your campus feed</small></span><ArrowRight size={15}/></Link><Link to="/events" className="quick-action"><span className="quick-action-icon icon-blue"><CalendarDays size={17}/></span><span><b>Find your next thing</b><small>See what's happening</small></span><ArrowRight size={15}/></Link><Link to="/clubs" className="quick-action"><span className="quick-action-icon icon-amber"><Users size={17}/></span><span><b>Meet your people</b><small>Find a community</small></span><ArrowRight size={15}/></Link></section>
        <section className="quote-card"><span className="quote-mark">“</span><p>The best part of college isn't the classes. It's the people you meet along the way.</p><span className="quote-credit">A LITTLE CAMPUS WISDOM</span><div className="quote-decoration">✳</div></section>
      </aside>
    </div>
  </div>;
}
