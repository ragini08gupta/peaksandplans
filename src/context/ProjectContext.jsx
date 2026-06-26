import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import { supabase } from '../lib/supabase'

const ProjectContext = createContext(null)

export function ProjectProvider({ children }) {
  const [currentProject, setCurrentProject] = useState(null)
  const [subProjects, setSubProjects]       = useState([])
  const [subLoading, setSubLoading]         = useState(false)
  const fetchRef = useRef(null)

  const fetchSubs = useCallback(async () => {
    const id = currentProject?.id
    if (!id) { setSubProjects([]); return }
    setSubLoading(true)
    const { data } = await supabase
      .from('projects')
      .select('id,name,color,location,status,created_at')
      .eq('parent_project_id', id)
      .order('created_at')
    setSubProjects(data || [])
    setSubLoading(false)
  }, [currentProject?.id])

  useEffect(() => { fetchRef.current = fetchSubs }, [fetchSubs])
  useEffect(() => { fetchSubs() }, [fetchSubs])

  // Live-update sub-project list when we're on a parent
  useEffect(() => {
    const id = currentProject?.id
    if (!id) return
    const ch = supabase.channel(`ctx-subs-${id}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'projects',
        filter: `parent_project_id=eq.${id}`,
      }, () => fetchRef.current?.())
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [currentProject?.id])

  // isParentView: current project has sub-projects (or is still loading them)
  const isParentView   = subProjects.length > 0
  // All IDs to query when on parent: the parent's own tasks + every sub
  const allProjectIds  = isParentView
    ? [currentProject.id, ...subProjects.map(s => s.id)]
    : currentProject ? [currentProject.id] : []

  // Map id → name for badge rendering in child components
  const subProjectMap  = Object.fromEntries(subProjects.map(s => [s.id, s.name]))

  return (
    <ProjectContext.Provider value={{
      currentProject, setCurrentProject,
      subProjects, subLoading,
      isParentView, allProjectIds, subProjectMap,
    }}>
      {children}
    </ProjectContext.Provider>
  )
}

export const useProject = () => useContext(ProjectContext)
