import { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { useProject } from './ProjectContext'

const TasksContext = createContext(null)

export function TasksProvider({ children }) {
  const { currentProject } = useProject()
  const projectId = currentProject?.id

  const [tasks, setTasks]     = useState([])
  const [loading, setLoading] = useState(true)
  const fetchRef = useRef(null)

  const fetch = useCallback(async () => {
    if (!projectId) { setTasks([]); setLoading(false); return }

    // Fetch tasks + assignee + checklist without the broken self-join hint
    const { data, error } = await supabase
      .from('tasks')
      .select(`
        *,
        assignee:profiles!tasks_assignee_id_fkey(id, full_name, initials, avatar_color),
        checklist_items(id, title, is_done, position)
      `)
      .eq('project_id', projectId)
      .order('position')

    if (error) {
      console.error('[TasksContext] fetch error:', error.message)
      setLoading(false)
      return
    }

    const rows = data || []

    // Resolve depends_on manually (the tasks_depends_on_fkey doesn't exist in DB)
    const depIds = [...new Set(rows.map(t => t.depends_on).filter(Boolean))]
    let depMap = {}
    if (depIds.length > 0) {
      const { data: deps } = await supabase
        .from('tasks')
        .select('id, title, status')
        .in('id', depIds)
      if (deps) deps.forEach(d => { depMap[d.id] = d })
    }

    setTasks(rows.map(t => ({
      ...t,
      dependency: t.depends_on ? (depMap[t.depends_on] || null) : null
    })))
    setLoading(false)
  }, [projectId])

  useEffect(() => { fetchRef.current = fetch }, [fetch])
  useEffect(() => { setLoading(true); fetch() }, [fetch])

  useEffect(() => {
    if (!projectId) return
    const ch = supabase.channel(`tasks-ctx-${projectId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks',
        filter: `project_id=eq.${projectId}` }, () => fetchRef.current?.())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'checklist_items' },
        () => fetchRef.current?.())
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [projectId])

  return (
    <TasksContext.Provider value={{ tasks, loading, refetch: fetch }}>
      {children}
    </TasksContext.Provider>
  )
}

export const useTasks = () => useContext(TasksContext)
