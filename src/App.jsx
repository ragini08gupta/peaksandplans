import { useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ProjectProvider } from './context/ProjectContext'
import { TasksProvider } from './context/TasksContext'
import AuthPage  from './components/auth/AuthPage'
import Sidebar   from './components/layout/Sidebar'
import Topbar    from './components/layout/Topbar'
import Dashboard from './components/dashboard/Dashboard'
import Board     from './components/board/Board'
import Timeline  from './components/gantt/Timeline'
import DPR       from './components/dpr/DPR'
import Files     from './components/files/Files'
import Materials from './components/materials/Materials'
import Team      from './components/team/Team'

function AppLayout() {
  const [showNewTask, setShowNewTask] = useState(false)
  return (
    <div className="flex h-screen overflow-hidden bg-dark-500">
      <Sidebar/>
      <div className="flex flex-col flex-1 overflow-hidden">
        <Topbar onNewTask={()=>setShowNewTask(true)}/>
        <main className="flex-1 overflow-y-auto bg-zinc-950">
          <Routes>
            <Route path="/"          element={<Navigate to="/dashboard" replace/>}/>
            <Route path="/dashboard" element={<Dashboard/>}/>
            <Route path="/board"     element={<Board showNewTask={showNewTask} onNewTaskClose={()=>setShowNewTask(false)}/>}/>
            <Route path="/timeline"  element={<Timeline/>}/>
            <Route path="/dpr"       element={<DPR/>}/>
            <Route path="/files"     element={<Files/>}/>
            <Route path="/materials" element={<Materials/>}/>
            <Route path="/team"      element={<Team/>}/>
            <Route path="*"          element={<Navigate to="/dashboard" replace/>}/>
          </Routes>
        </main>
      </div>
    </div>
  )
}

function AppContent() {
  const { user, loading } = useAuth()

  if (loading) return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-2 border-zinc-800 border-t-gold-500 rounded-full" style={{animation:'spin 0.7s linear infinite'}}/>
        <p className="text-sm text-zinc-600 font-sans">Loading Peaks & Plans…</p>
      </div>
    </div>
  )

  if (!user) return <AuthPage/>

  return (
    <ProjectProvider>
      <TasksProvider>
        <AppLayout/>
      </TasksProvider>
    </ProjectProvider>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppContent/>
      </AuthProvider>
    </BrowserRouter>
  )
}
