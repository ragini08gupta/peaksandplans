import { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { useProject } from './ProjectContext'

const TasksContext = createContext(null)

export function TasksProvider({ children }) {
  const { allProjectIds, subProjectMap, currentProject } = useProject()

  const [tasks, setTasks]     = useState([])
  const [loading, setLoading] = useState(true)
  const fetchRef = useRef(null)

  const fetch = useCallback(async () => {
    if (!allProjectIds.length) { setTasks([]); setLoading(false); return }

    const { data, error } = await supabase
      .from('tasks')
      .select(`
        *,
        assignee:profiles!tasks_assignee_id_fkey(id, full_name, initials, avatar_color),
        checklist_items(id, title, is_done, position, start_date, end_date)
      `)
      .in('project_id', allProjectIds)
      .order('position')

    if (error) {
      console.error('[TasksContext] fetch error:', error.message)
      setLoading(false)
      return
    }

    const rows = data || []

    // Resolve depends_on manually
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
      dependency: t.depends_on ? (depMap[t.depends_on] || null) : null,
      // Tag with sub-project name when viewing the parent (clash disambiguation)
      _subProjectName: subProjectMap[t.project_id] || null,
    })))
    setLoading(false)
  }, [allProjectIds.join(','), JSON.stringify(subProjectMap)])  // eslint-disable-line

  useEffect(() => { fetchRef.current = fetch }, [fetch])
  useEffect(() => { setLoading(true); fetch() }, [fetch])

  // Subscribe to changes across all relevant project IDs
  useEffect(() => {
    if (!allProjectIds.length) return
    const key = allProjectIds.join('-')
    const ch = supabase.channel(`tasks-ctx-${key}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' },
        payload => {
          // Only refetch if the changed task belongs to one of our projects
          const pid = payload.new?.project_id || payload.old?.project_id
          if (!pid || allProjectIds.includes(pid)) fetchRef.current?.()
        })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'checklist_items' },
        () => fetchRef.current?.())
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [allProjectIds.join(',')])  // eslint-disable-line

  return (
    <TasksContext.Provider value={{ tasks, loading, refetch: fetch }}>
      {children}
    </TasksContext.Provider>
  )
}

export const useTasks = () => useContext(TasksContext)
