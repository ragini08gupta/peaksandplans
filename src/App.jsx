import { useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ProjectProvider, useProject } from './context/ProjectContext'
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

// Guard: redirect clients away from restricted routes
function ClientGuard({ children }) {
  const { profile } = useAuth()
  const { currentProject } = useProject()
  const role = currentProject?.myRole || profile?.role
  const isClient = role === 'client'
  if (isClient) return <Navigate to="/dashboard" replace/>
  return children
}

function AppLayout() {
  const [showNewTask, setShowNewTask] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="flex h-screen overflow-hidden bg-zinc-950">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)}/>

      <div className="flex flex-col flex-1 overflow-hidden min-w-0">
        <Topbar
          onNewTask={() => setShowNewTask(true)}
          onMenuOpen={() => setSidebarOpen(true)}
        />
        <main className="flex-1 overflow-y-auto bg-zinc-950">
          <Routes>
            <Route path="/"          element={<Navigate to="/dashboard" replace/>}/>
            <Route path="/dashboard" element={<Dashboard/>}/>
            <Route path="/board"     element={<Board showNewTask={showNewTask} onNewTaskClose={() => setShowNewTask(false)}/>}/>
            <Route path="/timeline"  element={<Timeline/>}/>

            {/* Client-restricted routes */}
            <Route path="/dpr"       element={<ClientGuard><DPR/></ClientGuard>}/>
            <Route path="/files"     element={<ClientGuard><Files/></ClientGuard>}/>
            <Route path="/materials" element={<ClientGuard><Materials/></ClientGuard>}/>
            <Route path="/team"      element={<ClientGuard><Team/></ClientGuard>}/>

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
        <div className="w-8 h-8 border-2 border-zinc-800 border-t-gold-500 rounded-full animate-spin"/>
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
