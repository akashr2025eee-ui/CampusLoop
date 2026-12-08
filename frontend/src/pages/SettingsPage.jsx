import { Bell, ChevronRight, Moon, ShieldCheck } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function SettingsPage() {
  const navigate = useNavigate();
  return <div className="resource-page"><div className="resource-heading"><div><div className="eyebrow"><span/> MAKE CAMPUSLOOP YOURS</div><h1>Settings<span className="heading-period">.</span></h1><p>A few small things to make this space feel like yours.</p></div></div><div className="settings-card"><button onClick={() => document.querySelector(".top-theme")?.click()}><div className="settings-icon"><Moon size={18}/></div><span><b>Appearance</b><small>Switch between light and dark mode</small></span><ChevronRight size={17}/></button><button onClick={() => navigate("/notifications")}><div className="settings-icon"><Bell size={18}/></div><span><b>Notifications</b><small>See what's new in your community</small></span><ChevronRight size={17}/></button><div className="settings-info"><ShieldCheck size={19}/><span><b>Your account is protected</b><small>Your profile and conversations are only available to authenticated campus members.</small></span></div></div></div>;
}
