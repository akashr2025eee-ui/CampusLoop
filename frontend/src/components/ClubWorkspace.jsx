import { useEffect, useState } from "react";
import { Bell, CalendarDays, Check, Clock3, MessageCircle, Pencil, Plus, Send, Users, X } from "lucide-react";
import { api, getError } from "../services/api";

const initialDiscussion = { text: "" };
const initialEvent = { title: "", description: "", date: "", venue: "" };
const initialAnnouncement = { title: "", content: "" };

function initials(name = "") {
  return name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "CL";
}

function localDateTimeMinimum() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function toLocalDateTime(value) {
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

export default function ClubWorkspace({ club, user, onClose, onError, onNotice, onChanged }) {
  const [tab, setTab] = useState("discussions");
  const userId = user?.id || user?._id;
  const isAdmin = user?.role === "admin";
  const isCreator = String(club.createdBy?._id || club.createdBy) === userId;
  const [joined, setJoined] = useState(club.members?.some((member) => String(member?._id || member) === userId));
  const canParticipate = joined || isAdmin;
  const [discussions, setDiscussions] = useState([]);
  const [events, setEvents] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [discussion, setDiscussion] = useState(initialDiscussion);
  const [announcement, setAnnouncement] = useState(initialAnnouncement);
  const [editingAnnouncement, setEditingAnnouncement] = useState(null);
  const [event, setEvent] = useState(initialEvent);
  const [editingEvent, setEditingEvent] = useState(null);
  const [replyDrafts, setReplyDrafts] = useState({});
  const [replyingTo, setReplyingTo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setJoined(Boolean(club.members?.some((member) => String(member?._id || member) === userId)));
  }, [club.members, userId]);

  async function load() {
    setLoading(true);
    try {
      const [discussionResponse, eventResponse, announcementResponse] = await Promise.all([
        api.get(`/clubs/${club._id}/discussions`),
        api.get(`/clubs/${club._id}/events`),
        api.get(`/clubs/${club._id}/announcements`)
      ]);
      setDiscussions(discussionResponse.data.items);
      setEvents(eventResponse.data.items);
      setAnnouncements(announcementResponse.data.items);
    } catch (error) { onError(getError(error)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, [club._id]);

  async function join() {
    setSaving(true);
    try {
      await api.post(`/clubs/${club._id}/join`);
      setJoined(true);
      onNotice(`You joined ${club.name}. You can now join discussions and club events.`);
      await onChanged();
    } catch (error) { onError(getError(error)); }
    finally { setSaving(false); }
  }

  async function leave() {
    setSaving(true);
    try {
      await api.delete(`/clubs/${club._id}/join`);
      setJoined(false);
      onNotice(`You left ${club.name}.`);
      await onChanged();
    } catch (error) { onError(getError(error)); }
    finally { setSaving(false); }
  }

  async function createDiscussion(event) {
    event.preventDefault();
    if (!discussion.text.trim()) return;
    setSaving(true);
    try {
      await api.post(`/clubs/${club._id}/discussions`, discussion);
      setDiscussion(initialDiscussion);
      onNotice("Your discussion was posted.");
      await load();
    } catch (error) { onError(getError(error)); }
    finally { setSaving(false); }
  }

  async function createAnnouncement(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await api.post(`/clubs/${club._id}/announcements`, announcement);
      setAnnouncement(initialAnnouncement);
      onNotice("Club announcement shared with members.");
      await load();
    } catch (error) { onError(getError(error)); }
    finally { setSaving(false); }
  }

  async function updateAnnouncement(event) {
    event.preventDefault();
    if (!editingAnnouncement) return;
    setSaving(true);
    try {
      await api.patch(`/clubs/${club._id}/announcements/${editingAnnouncement.id}`, {
        title: editingAnnouncement.title,
        content: editingAnnouncement.content
      });
      setEditingAnnouncement(null);
      onNotice("Club announcement updated.");
      await load();
    } catch (error) { onError(getError(error)); }
    finally { setSaving(false); }
  }

  async function deleteAnnouncement(item) {
    if (!window.confirm("Delete this club announcement?")) return;
    setSaving(true);
    try {
      await api.delete(`/clubs/${club._id}/announcements/${item._id}`);
      onNotice("Club announcement deleted.");
      await load();
    } catch (error) { onError(getError(error)); }
    finally { setSaving(false); }
  }

  async function deleteDiscussion(item) {
    if (!window.confirm("Delete this club discussion?")) return;
    setSaving(true);
    try {
      await api.delete(`/clubs/${club._id}/discussions/${item._id}`);
      onNotice("Discussion deleted.");
      await load();
    } catch (error) { onError(getError(error)); }
    finally { setSaving(false); }
  }

  async function deleteClubEvent(item) {
    if (!window.confirm("Delete this club event?")) return;
    setSaving(true);
    try {
      await api.delete(`/clubs/${club._id}/events/${item._id}`);
      onNotice("Club event deleted.");
      await load();
    } catch (error) { onError(getError(error)); }
    finally { setSaving(false); }
  }

  async function updateClubEvent(submitEvent) {
    submitEvent.preventDefault();
    if (!editingEvent) return;
    const startsAt = new Date(editingEvent.date);
    if (!Number.isFinite(startsAt.getTime()) || startsAt <= new Date()) {
      onError("Choose a valid future date and time for the club event.");
      return;
    }
    setSaving(true);
    try {
      await api.patch(`/clubs/${club._id}/events/${editingEvent.id}`, {
        title: editingEvent.title.trim(),
        description: editingEvent.description.trim(),
        date: startsAt.toISOString(),
        venue: editingEvent.venue.trim()
      });
      setEditingEvent(null);
      onNotice("Club event updated.");
      await load();
    } catch (error) { onError(getError(error)); }
    finally { setSaving(false); }
  }

  async function reply(item, event) {
    event.preventDefault();
    const text = replyDrafts[item._id]?.trim();
    if (!text) return;
    setSaving(true);
    try {
      await api.post(`/clubs/${club._id}/discussions/${item._id}/replies`, { text });
      setReplyDrafts((drafts) => ({ ...drafts, [item._id]: "" }));
      setReplyingTo(null);
      await load();
    } catch (error) { onError(getError(error)); }
    finally { setSaving(false); }
  }

  async function createEvent(submitEvent) {
    submitEvent.preventDefault();
    const startsAt = new Date(event.date);
    if (!Number.isFinite(startsAt.getTime()) || startsAt <= new Date()) {
      onError("Choose a valid future date and time for the club event.");
      return;
    }
    setSaving(true);
    try {
      await api.post(`/clubs/${club._id}/events`, {
        ...event,
        title: event.title.trim(),
        description: event.description.trim(),
        venue: event.venue.trim(),
        date: startsAt.toISOString()
      });
      setEvent(initialEvent);
      onNotice("Your club event is on the calendar.");
      await load();
    } catch (error) { onError(getError(error)); }
    finally { setSaving(false); }
  }

  async function register(eventItem) {
    const userId = user?.id || user?._id;
    const registered = eventItem.participants?.some((person) => String(person?._id || person) === userId);
    setSaving(true);
    try {
      if (registered) await api.delete(`/clubs/${club._id}/events/${eventItem._id}/register`);
      else await api.post(`/clubs/${club._id}/events/${eventItem._id}/register`);
      onNotice(registered ? "Your event registration was cancelled." : "You're on the guest list.");
      await load();
    } catch (error) { onError(getError(error)); }
    finally { setSaving(false); }
  }

  return <section className="club-workspace">
    <header className="club-workspace-head"><div className="club-workspace-title"><div className="club-avatar">{club.logo ? <img src={club.logo} alt=""/> : club.name?.[0]}</div><div><span className="section-kicker">COMMUNITY SPACE</span><h3>{club.name}</h3></div></div><div className="club-workspace-actions">{!joined && !isAdmin ? <button className="secondary-btn compact-btn" onClick={join} disabled={saving}><Users size={14}/> Join to participate</button> : joined && !isCreator && !isAdmin && <button className="club-leave-btn" onClick={leave} disabled={saving}>Leave club</button>}<button className="icon-btn" onClick={onClose} aria-label="Close community"><X size={17}/></button></div></header>
    <div className="club-tabs"><button className={tab === "discussions" ? "selected" : ""} onClick={() => setTab("discussions")}><MessageCircle size={15}/> Discussions</button><button className={tab === "announcements" ? "selected" : ""} onClick={() => setTab("announcements")}><Bell size={15}/> Updates</button><button className={tab === "events" ? "selected" : ""} onClick={() => setTab("events")}><CalendarDays size={15}/> Club events</button></div>
    {loading ? <div className="empty-inline"><span className="spinner"/> Loading community...</div> : tab === "discussions" ? <div className="club-workspace-content">
      {canParticipate && <form className="club-compose" onSubmit={createDiscussion}><textarea aria-label={`Start a discussion in ${club.name}`} maxLength="5000" rows="2" placeholder="Start a conversation with your club..." value={discussion.text} onChange={(e) => setDiscussion({ text: e.target.value })}/><button className="primary-btn compact-btn" disabled={saving || !discussion.text.trim()}><Send size={14}/> Post</button></form>}
      {!canParticipate && <div className="club-join-hint">Join this community to start discussions and reply to members.</div>}
      {discussions.length ? discussions.map((item) => <article className="club-discussion" key={item._id}><div className="club-discussion-author"><div className="avatar avatar-tiny">{initials(item.author?.name)}</div><b>{item.author?.name || "Campus member"}</b><small>{new Date(item.createdAt).toLocaleDateString()}</small></div><p>{item.text}</p>{item.replies?.map((replyItem) => <div className="club-reply" key={replyItem._id}><b>{replyItem.author?.name || "Campus member"}</b><span>{replyItem.text}</span></div>)}{canParticipate && <>{replyingTo === item._id ? <form className="club-reply-form" onSubmit={(e) => reply(item, e)}><input aria-label="Write a reply" placeholder="Write a reply..." value={replyDrafts[item._id] || ""} onChange={(e) => setReplyDrafts({ ...replyDrafts, [item._id]: e.target.value })}/><button aria-label="Send reply" disabled={saving}><Send size={14}/></button></form> : <button className="reply-link" onClick={() => setReplyingTo(item._id)}>Reply</button>}</>}{(String(item.author?._id) === userId || isAdmin) && <button className="delete-action" disabled={saving} onClick={() => deleteDiscussion(item)}>Delete discussion</button>}</article>) : <div className="club-join-hint">No discussions yet. Start the first conversation.</div>}
    </div> : tab === "announcements" ? <div className="club-workspace-content">
      {canParticipate && <form className="club-announcement-form" onSubmit={createAnnouncement}><span className="section-kicker">SHARE A CLUB UPDATE</span><input aria-label="Announcement title" required maxLength="200" placeholder="Update title" value={announcement.title} onChange={(e) => setAnnouncement({ ...announcement, title: e.target.value })}/><textarea aria-label="Announcement details" required maxLength="5000" rows="3" placeholder="What's new with your club?" value={announcement.content} onChange={(e) => setAnnouncement({ ...announcement, content: e.target.value })}/><button className="primary-btn compact-btn" disabled={saving}><Send size={14}/> Post update</button></form>}
      {!canParticipate && <div className="club-join-hint">Join this community to post club announcements.</div>}
      {announcements.length ? announcements.map((item) => <article className="club-announcement" key={item._id}>{editingAnnouncement?.id === item._id ? <form className="club-announcement-form club-announcement-edit" onSubmit={updateAnnouncement}><input aria-label="Edit announcement title" required maxLength="200" value={editingAnnouncement.title} onChange={(e) => setEditingAnnouncement({ ...editingAnnouncement, title: e.target.value })}/><textarea aria-label="Edit announcement details" required maxLength="5000" rows="3" value={editingAnnouncement.content} onChange={(e) => setEditingAnnouncement({ ...editingAnnouncement, content: e.target.value })}/><div className="club-edit-actions"><button className="primary-btn compact-btn" disabled={saving}><Check size={14}/> Save changes</button><button type="button" className="secondary-btn compact-btn" disabled={saving} onClick={() => setEditingAnnouncement(null)}>Cancel</button></div></form> : <><div className="club-discussion-author"><div className="avatar avatar-tiny">{initials(item.author?.name)}</div><b>{item.author?.name || "Club member"}</b><small>{new Date(item.createdAt).toLocaleDateString()}</small></div><h4>{item.title}</h4><p>{item.content}</p>{(String(item.author?._id) === userId || isAdmin) && <div className="club-item-actions"><button className="delete-action" disabled={saving} onClick={() => setEditingAnnouncement({ id: item._id, title: item.title, content: item.content })}>Edit update</button><button className="delete-action" disabled={saving} onClick={() => deleteAnnouncement(item)}>Delete update</button></div>}</>}</article>) : <div className="club-join-hint">No club announcements yet.</div>}
    </div> : <div className="club-workspace-content">
      {canParticipate && <form className="club-event-form" onSubmit={createEvent}><span className="section-kicker">ADD A CLUB EVENT</span><div className="club-event-fields"><input aria-label="Event name" required maxLength="200" placeholder="Event name" value={event.title} onChange={(e) => setEvent({ ...event, title: e.target.value })}/><input aria-label="Event date and time" required type="datetime-local" min={localDateTimeMinimum()} value={event.date} onChange={(e) => setEvent({ ...event, date: e.target.value })}/><input aria-label="Event venue" required maxLength="200" placeholder="Venue" value={event.venue} onChange={(e) => setEvent({ ...event, venue: e.target.value })}/><input aria-label="Event description" maxLength="5000" placeholder="A short description (optional)" value={event.description} onChange={(e) => setEvent({ ...event, description: e.target.value })}/></div><button className="primary-btn compact-btn" disabled={saving}><Plus size={14}/> Create event</button></form>}
      {!canParticipate && <div className="club-join-hint">Join this community to register for events.</div>}
      {events.length ? events.map((item) => {
        const registered = item.participants?.some((person) => String(person?._id || person) === (user?.id || user?._id));
        const canManage = String(item.createdBy?._id || item.createdBy) === userId || isAdmin;
        return <article className="club-event-row" key={item._id}>
          <div className="club-event-date"><b>{new Date(item.date).getDate()}</b><span>{new Date(item.date).toLocaleDateString(undefined, { month: "short" }).toUpperCase()}</span></div>
          {editingEvent?.id === item._id ? <form className="club-event-form club-event-edit" onSubmit={updateClubEvent}>
            <div className="club-event-fields">
              <input aria-label="Edit event name" required maxLength="200" value={editingEvent.title} onChange={(e) => setEditingEvent({ ...editingEvent, title: e.target.value })}/>
              <input aria-label="Edit event date and time" required type="datetime-local" min={localDateTimeMinimum()} value={editingEvent.date} onChange={(e) => setEditingEvent({ ...editingEvent, date: e.target.value })}/>
              <input aria-label="Edit event venue" required maxLength="200" value={editingEvent.venue} onChange={(e) => setEditingEvent({ ...editingEvent, venue: e.target.value })}/>
              <input aria-label="Edit event description" maxLength="5000" value={editingEvent.description} onChange={(e) => setEditingEvent({ ...editingEvent, description: e.target.value })}/>
            </div>
            <div className="club-edit-actions"><button className="primary-btn compact-btn" disabled={saving}><Check size={14}/> Save changes</button><button type="button" className="secondary-btn compact-btn" disabled={saving} onClick={() => setEditingEvent(null)}>Cancel</button></div>
          </form> : <>
            <div className="club-event-copy"><h4>{item.title}</h4><p>{item.description || "A club gathering."}</p><small><Clock3 size={13}/>{new Date(item.date).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} · {item.venue} · {item.participants?.length || 0} going</small><div className="attendee-list">{item.participants?.map((person) => <span key={person._id}>{person.name}</span>)}</div></div>
            {canParticipate && new Date(item.date) > new Date() && <button className="secondary-btn compact-btn" onClick={() => register(item)} disabled={saving}>{registered ? <><Check size={14}/> Registered</> : "Attend"}</button>}
            {canManage && <div className="club-item-actions"><button className="delete-action" disabled={saving} onClick={() => setEditingEvent({ id: item._id, title: item.title, description: item.description || "", date: toLocalDateTime(item.date), venue: item.venue })}><Pencil size={13}/> Edit event</button><button className="delete-action" disabled={saving} onClick={() => deleteClubEvent(item)}>Delete event</button></div>}
          </>}
        </article>;
      }) : <div className="club-join-hint">No club events on the calendar yet.</div>}
    </div>}
  </section>;
}
