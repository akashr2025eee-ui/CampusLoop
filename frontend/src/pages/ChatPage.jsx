import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, MessageCircle, Search, Send, Users } from "lucide-react";
import { io } from "socket.io-client";
import { api, getError } from "../services/api";
import { useAuth } from "../context/AuthContext";

const initials = (name = "") => name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "CL";
export default function ChatPage() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [people, setPeople] = useState([]);
  const [search, setSearch] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const endRef = useRef(null);
  const currentId = useRef(null);

  async function loadConversations() {
    try { const { data } = await api.get("/messages/conversations"); setConversations(data.items); }
    catch (requestError) { setError(getError(requestError)); }
    finally { setLoading(false); }
  }
  async function openConversation(conversation) {
    setSelected(conversation); currentId.current = conversation._id;
    try { const { data } = await api.get(`/messages/conversations/${conversation._id}/messages`); setMessages(data.items); }
    catch (requestError) { setError(getError(requestError)); }
  }
  async function searchPeople(value) {
    setSearch(value);
    if (!value.trim()) { setPeople([]); return; }
    try { const { data } = await api.get("/messages/users", { params: { search: value } }); setPeople(data.items); }
    catch (requestError) { setError(getError(requestError)); }
  }
  async function beginChat(person) {
    setError("");
    try {
      const { data } = await api.post("/messages/conversations", { userId: person._id });
      await loadConversations(); await openConversation(data.item); setSearch(""); setPeople([]);
    } catch (requestError) { setError(getError(requestError)); }
  }
  async function sendMessage(event) {
    event.preventDefault();
    if (!text.trim() || !selected) return;
    const body = text.trim(); setText("");
    try {
      const { data } = await api.post(`/messages/conversations/${selected._id}/messages`, { text: body });
      setMessages((current) => [...current, data.item]);
      await loadConversations();
    } catch (requestError) { setError(getError(requestError)); setText(body); }
  }

  useEffect(() => { loadConversations(); }, []);
  useEffect(() => {
    const token = localStorage.getItem("campusloop-token");
    const socket = io(import.meta.env.VITE_SOCKET_URL || "http://localhost:5000", { auth: { token } });
    socket.on("message:new", ({ conversationId, message }) => {
      if (currentId.current === conversationId) setMessages((current) => current.some((item) => item._id === message._id) ? current : [...current, message]);
      loadConversations();
    });
    socket.on("connect_error", (socketError) => setError(socketError.message));
    return () => socket.disconnect();
  }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);
  const activePerson = selected?.participants?.find((person) => person._id !== (user?._id || user?.id));

  return <div className="chat-page"><div className="resource-heading chat-heading"><div><div className="eyebrow"><span/> YOUR PEOPLE, ONE MESSAGE AWAY</div><h1>Messages<span className="heading-period">.</span></h1><p>Pick up a conversation or start a new one with someone on campus.</p></div></div>{error && <div className="alert alert-error">{error}</div>}
    <div className="chat-window"><aside className={`chat-sidebar ${selected ? "chat-sidebar-hide" : ""}`}><div className="chat-sidebar-head"><div><span className="section-kicker">INBOX</span><h2>Your conversations</h2></div><div className="chat-head-icon"><MessageCircle size={18}/></div></div><div className="chat-person-search"><Search size={16}/><input placeholder="Find someone..." value={search} onChange={(e) => searchPeople(e.target.value)}/></div>
      {people.length > 0 && <div className="people-results">{people.map((person) => <button key={person._id} onClick={() => beginChat(person)}><div className="avatar">{initials(person.name)}</div><span><b>{person.name}</b><small>{person.department || person.role}</small></span><ArrowUpRight size={15}/></button>)}</div>}
      <div className="conversation-list">{loading ? <div className="empty-inline"><span className="spinner"/> Loading messages…</div> : conversations.length ? conversations.map((conversation) => { const person = conversation.participants?.find((participant) => participant._id !== (user?._id || user?.id)); return <button key={conversation._id} onClick={() => openConversation(conversation)} className={`conversation-row ${selected?._id === conversation._id ? "selected" : ""}`}><div className="avatar avatar-chat">{initials(person?.name)}{person?.isOnline && <i/>}</div><span><b>{person?.name || "Campus member"}</b><small>{conversation.lastMessage?.text || "Start a conversation"}</small></span>{conversation.unreadCount > 0 && <span className="unread-badge">{conversation.unreadCount}</span>}<time>{conversation.lastMessage?.createdAt ? new Date(conversation.lastMessage.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}</time></button>; }) : <div className="chat-empty"><Users size={20}/><p>No conversations yet. Search for someone to say hello.</p></div>}</div><button className="start-chat-btn" onClick={() => document.querySelector(".chat-person-search input")?.focus()}><Users size={16}/> Find someone on campus</button>
    </aside>
    <section className={`chat-thread ${selected ? "chat-thread-show" : ""}`}>{selected ? <><header className="thread-header"><button className="icon-btn thread-back" onClick={() => { setSelected(null); currentId.current = null; }} aria-label="Back"><ArrowLeft size={18}/></button><div className="avatar">{initials(activePerson?.name)}</div><div><b>{activePerson?.name || "Campus member"}</b><small><span className={`status-dot ${activePerson?.isOnline ? "online" : ""}`}/>{activePerson?.isOnline ? "Online now" : "CampusLoop community"}</small></div></header><div className="message-list">{messages.map((message) => { const mine = message.sender?._id !== activePerson?._id; return <div key={message._id} className={`message-row ${mine ? "mine" : ""}`}><div className="message-bubble">{message.text}<small>{new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small></div></div>; })}<div ref={endRef}/></div><form className="message-compose" onSubmit={sendMessage}><input aria-label="Write a message" placeholder="Write a message..." value={text} onChange={(e) => setText(e.target.value)}/><button className="primary-btn" disabled={!text.trim()} aria-label="Send message"><Send size={17}/></button></form></> : <div className="chat-placeholder"><div className="chat-placeholder-icon"><MessageCircle size={27}/></div><span className="section-kicker">A LITTLE CONNECTION GOES A LONG WAY</span><h2>Every good conversation<br/>starts somewhere.</h2><p>Select a conversation on the left or find a campus friend to get things going.</p><button className="secondary-btn" onClick={() => document.querySelector(".chat-person-search input")?.focus()}><Users size={16}/> Find someone</button></div>}</section></div>
  </div>;
}
