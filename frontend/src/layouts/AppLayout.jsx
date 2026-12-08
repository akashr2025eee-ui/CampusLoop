import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Activity, Bell, BookOpen, CalendarDays, ChevronDown, CircleHelp, Compass, GraduationCap, LayoutDashboard,
  LogOut, Menu, MessageCircle, Moon, Search, Settings, Shield, ShoppingBag, Sparkles, Sun, Users, X
} from "lucide-react";
import CampusLoopMark from "../components/CampusLoopMark";
import { useAuth } from "../hooks/useAuth";
import { api, getError } from "../services/api";

const studentLinks = [
  ["Overview", "/", LayoutDashboard], ["Campus feed", "/feed", Activity], ["Announcements", "/announcements", Bell],
  ["Events", "/events", CalendarDays], ["Clubs & communities", "/clubs", Users], ["Study materials", "/materials", BookOpen],
  ["Lost & found", "/lost-found", CircleHelp], ["Marketplace", "/marketplace", ShoppingBag], ["Messages", "/chat", MessageCircle],
  ["My profile", "/profile", GraduationCap]
];
const adminLinks = [
  ["Overview", "/admin", LayoutDashboard], ["Students & faculty", "/admin/users", Users], ["Announcements", "/announcements", Bell],
  ["Events", "/events", CalendarDays], ["Clubs", "/clubs", Users], ["Campus posts", "/feed", Activity],
  ["Study materials", "/materials", BookOpen], ["Marketplace", "/marketplace", ShoppingBag], ["Reports", "/admin/reports", Shield]
];

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [dark, setDark] = useState(localStorage.getItem("campusloop-theme") === "dark");
  const links = user?.role === "admin" ? adminLinks : studentLinks;

  useEffect(() => {
    api.get("/notifications?limit=100").then(({ data }) => setUnread(data.items.filter((item) => !item.read).length)).catch(() => {});
  }, []);
  useEffect(() => {
    const socket = io(import.meta.env.VITE_SOCKET_URL || "http://localhost:5000", { auth: { token: localStorage.getItem("campusloop-token") } });
    socket.on("notification:new", () => setUnread((count) => count + 1));
    const onRead = () => setUnread(0);
    window.addEventListener("campusloop:notifications-read", onRead);
    return () => { window.removeEventListener("campusloop:notifications-read", onRead); socket.disconnect(); };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("campusloop-theme", dark ? "dark" : "light");
  }, [dark]);

  async function signOut() {
    try { await logout(); navigate("/login"); } catch (error) { window.alert(getError(error)); }
  }

  return (
    <div className="app-shell">
      {mobileOpen && <button className="mobile-backdrop" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
        <div className="brand-lockup"><CampusLoopMark/><div><b>CampusLoop</b><small>YOUR PEOPLE. YOUR LOOP.</small></div><button className="icon-btn mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close"><X size={18}/></button></div>
        <div className="campus-switch"><div className="campus-monogram">{(user?.college || "C")[0]}</div><div className="campus-text"><b>{user?.college || "Your campus"}</b><span>{user?.department || "Campus community"}</span></div><ChevronDown size={16}/></div>
        <p className="nav-caption">WORKSPACE</p>
        <nav className="side-nav">
          {links.map(([label, to, Icon]) => <NavLink key={to} to={to} end={to === "/" || to === "/admin"} onClick={() => setMobileOpen(false)} className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}><Icon size={18}/><span>{label}</span>{label === "Messages" && <span className="nav-live-dot"/>}</NavLink>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="campus-tip"><div className="tip-icon"><Sparkles size={16}/></div><b>Make campus yours</b><p>Share what you're working on with your community.</p><NavLink to="/feed">Create a post <span>→</span></NavLink></div>
          <button className="nav-link" onClick={() => setDark(!dark)}>{dark ? <Sun size={18}/> : <Moon size={18}/>}<span>{dark ? "Light appearance" : "Dark appearance"}</span></button>
          <NavLink className="nav-link" to="/settings"><Settings size={18}/><span>Settings</span></NavLink>
          <button className="nav-link signout" onClick={signOut}><LogOut size={18}/><span>Sign out</span></button>
          <div className="sidebar-profile"><div className="avatar">{user?.name?.[0]?.toUpperCase() || "U"}</div><div className="campus-text"><b>{user?.name}</b><span>{user?.role}</span></div><button className="icon-btn" onClick={() => navigate("/profile")} aria-label="Open profile"><ChevronDown size={16}/></button></div>
        </div>
      </aside>
      <div className="main-column">
        <header className="topbar"><button className="icon-btn mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={20}/></button><div className="top-search"><Search size={17}/><input aria-label="Search CampusLoop" placeholder="Search anything on campus..." onKeyDown={(e) => { if (e.key === "Enter" && e.target.value) navigate(`/feed?search=${encodeURIComponent(e.target.value)}`); }}/><kbd>⌘ K</kbd></div><div className="top-actions"><button className="icon-btn top-theme" onClick={() => setDark(!dark)} aria-label="Toggle theme">{dark ? <Sun size={19}/> : <Moon size={19}/>}</button><NavLink className="notification-button" to="/notifications" aria-label="Notifications"><Bell size={19}/>{unread > 0 && <span>{unread}</span>}</NavLink><div className="top-divider"/><button className="top-user" onClick={() => navigate("/profile")}><div className="avatar avatar-small">{user?.name?.[0]?.toUpperCase()}</div><span>{user?.name?.split(" ")[0]}</span></button></div></header>
        <main className="page-content"><Outlet /></main>
        <footer className="app-footer"><span>© {new Date().getFullYear()} CampusLoop</span><span>Connect. Collaborate. Campus Life.</span><a href="mailto:support@campusloop.app">Help & feedback</a></footer>
      </div>
    </div>
  );
}
