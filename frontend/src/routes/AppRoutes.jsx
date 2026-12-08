import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import AppLayout from "../layouts/AppLayout";
import ProtectedRoute from "../components/ProtectedRoute";
import { useAuth } from "../hooks/useAuth";
import AuthPage from "../pages/AuthPage";

const AdminDashboard = lazy(() => import("../pages/AdminDashboard"));
const ChatPage = lazy(() => import("../pages/ChatPage"));
const Dashboard = lazy(() => import("../pages/Dashboard"));
const ProfilePage = lazy(() => import("../pages/ProfilePage"));
const ReportsPage = lazy(() => import("../pages/ReportsPage"));
const ResourcePage = lazy(() => import("../pages/ResourcePage"));
const SettingsPage = lazy(() => import("../pages/SettingsPage"));

function LandingRedirect() {
  const { user } = useAuth();
  return <Navigate to={user?.role === "admin" ? "/admin" : "/"} replace/>;
}

export default function AppRoutes() {
  return <Suspense fallback={<div className="screen-loading"><span className="spinner"/>Opening your campus...</div>}><Routes>
    <Route path="/login" element={<AuthPage mode="login"/>}/>
    <Route path="/register" element={<AuthPage mode="register"/>}/>
    <Route path="/forgot-password" element={<AuthPage mode="forgot"/>}/>
    <Route path="/reset-password" element={<AuthPage mode="reset"/>}/>
    <Route element={<ProtectedRoute/>}><Route element={<AppLayout/>}>
      <Route index element={<Dashboard/>}/>
      <Route path="feed" element={<ResourcePage type="feed"/>}/>
      <Route path="announcements" element={<ResourcePage type="announcements"/>}/>
      <Route path="events" element={<ResourcePage type="events"/>}/>
      <Route path="clubs" element={<ResourcePage type="clubs"/>}/>
      <Route path="materials" element={<ResourcePage type="materials"/>}/>
      <Route path="lost-found" element={<ResourcePage type="lost-found"/>}/>
      <Route path="marketplace" element={<ResourcePage type="marketplace"/>}/>
      <Route path="notifications" element={<ResourcePage type="notifications"/>}/>
      <Route path="chat" element={<ChatPage/>}/>
      <Route path="profile" element={<ProfilePage/>}/>
      <Route path="settings" element={<SettingsPage/>}/>
      <Route element={<ProtectedRoute roles={["admin"]}/>}>
        <Route path="admin" element={<AdminDashboard/>}/>
        <Route path="admin/users" element={<ResourcePage type="admin-users"/>}/>
        <Route path="admin/reports" element={<ReportsPage/>}/>
      </Route>
    </Route></Route>
    <Route path="*" element={<LandingRedirect/>}/>
  </Routes></Suspense>;
}
