import { useEffect, useState, useCallback, useRef } from 'react'
import { supabase } from '../lib/supabase'

// ── Projects ──────────────────────────────────────────────────────
export function useProjects(userId) {
  const [projects, setProjects] = useState([])
  const [loading, setLoading]   = useState(true)

  const fetch = useCallback(async () => {
    if (!userId) return
    const { data, error } = await supabase
      .from('project_members')
      .select('role, can_view_financials, can_manage_tasks, projects(id,name,location,color,status,created_at,parent_project_id)')
      .eq('user_id', userId)
    if (!error && data) {
      setProjects(data.filter(m=>m.projects).map(m=>({
        ...m.projects, myRole:m.role,
        canViewFinancials:m.can_view_financials,
        canManageTasks:m.can_manage_tasks
      })))
    }
    setLoading(false)
  }, [userId])

  useEffect(()=>{ fetch() },[fetch])
  return { projects, loading, refetch: fetch }
}

export async function createProject({ name, location, color }, userId) {
  const { data, error } = await supabase.from('projects')
    .insert({ name, location, color, status:'active', created_by: userId })
    .select().single()
  if (error) throw error
  await supabase.from('project_members').insert({
    project_id: data.id, user_id: userId, role:'principal',
    can_view_financials:true, can_view_drawings:true,
    can_upload_files:true, can_manage_tasks:true,
  })
  return data
}

export async function deleteProject(id) {
  const { error } = await supabase.from('projects').delete().eq('id', id)
  if (error) throw error
}

export async function updateProject(id, updates) {
  const { data, error } = await supabase.from('projects').update(updates).eq('id', id).select().single()
  if (error) throw error
  return data
}

// ── Tasks ─────────────────────────────────────────────────────────
export function useTasks(projectId) {
  const [tasks, setTasks]   = useState([])
  const [loading, setLoading] = useState(true)
  const fetchRef = useRef(null)

  const fetch = useCallback(async () => {
    if (!projectId) { setTasks([]); setLoading(false); return }
    const { data, error } = await supabase
      .from('tasks')
      .select(`
        *,
        assignee:profiles!tasks_assignee_id_fkey(id,full_name,initials,avatar_color),
        checklist_items(id,title,is_done,position)
      `)
      .eq('project_id', projectId)
      .order('position')
    if (error) { console.error('[useTasks]', error.message); setLoading(false); return }

    const rows = data || []
    const depIds = [...new Set(rows.map(t => t.depends_on).filter(Boolean))]
    let depMap = {}
    if (depIds.length > 0) {
      const { data: deps } = await supabase.from('tasks').select('id,title,status').in('id', depIds)
      if (deps) deps.forEach(d => { depMap[d.id] = d })
    }
    setTasks(rows.map(t => ({ ...t, dependency: t.depends_on ? (depMap[t.depends_on] || null) : null })))
    setLoading(false)
  }, [projectId])

  useEffect(() => { fetchRef.current = fetch }, [fetch])
  useEffect(() => { fetch() }, [fetch])

  useEffect(() => {
    if (!projectId) return
    const ch = supabase.channel(`tasks-${projectId}`)
      .on('postgres_changes', {event:'*', schema:'public', table:'tasks', filter:`project_id=eq.${projectId}`},
        () => fetchRef.current?.())
      .on('postgres_changes', {event:'*', schema:'public', table:'checklist_items'},
        () => fetchRef.current?.())
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [projectId])

  return { tasks, loading, refetch: fetch }
}


export async function createTask(taskData, checks, userId) {
  const { data, error } = await supabase.from('tasks')
    .insert({ ...taskData, created_by: userId })
    .select().single()
  if (error) throw error
  if (checks?.length) {
    await supabase.from('checklist_items').insert(
      checks.map((title,i)=>({ task_id:data.id, title, position:i }))
    )
  }
  await logActivity(taskData.project_id, userId, `created task "${taskData.title}"`, 'task', data.id)
  return data
}

export async function updateTask(id, updates, projectId, userId) {
  const { data, error } = await supabase.from('tasks')
    .update({...updates, updated_at:new Date().toISOString()})
    .eq('id', id).select().single()
  if (error) throw error
  if (projectId && userId) await logActivity(projectId, userId, `updated task`, 'task', id)
  return data
}

export async function deleteTask(id) {
  const { error } = await supabase.from('tasks').delete().eq('id', id)
  if (error) throw error
}

export async function toggleCheck(itemId, isDone, userId) {
  const { error } = await supabase.from('checklist_items').update({
    is_done:isDone, done_by:isDone?userId:null, done_at:isDone?new Date().toISOString():null
  }).eq('id', itemId)
  if (error) throw error
}

export async function addChecklistItem(taskId, title) {
  const { data:existing } = await supabase.from('checklist_items').select('position').eq('task_id',taskId).order('position',{ascending:false}).limit(1)
  const pos = existing?.length ? existing[0].position+1 : 0
  const { error } = await supabase.from('checklist_items').insert({task_id:taskId, title, position:pos})
  if (error) throw error
}

export async function deleteChecklistItem(id) {
  const { error } = await supabase.from('checklist_items').delete().eq('id',id)
  if (error) throw error
}

// ── Comments ──────────────────────────────────────────────────────
export function useComments(taskId) {
  const [comments, setComments] = useState([])
  const fetchRef = useRef(null)

  const fetch = useCallback(async () => {
    if (!taskId) return
    const { data } = await supabase.from('comments')
      .select('*, author:profiles(full_name,initials,avatar_color)')
      .eq('task_id', taskId).order('created_at')
    setComments(data||[])
  }, [taskId])

  useEffect(() => { fetchRef.current = fetch }, [fetch])
  useEffect(() => { fetch() }, [fetch])

  useEffect(() => {
    if (!taskId) return
    const ch = supabase.channel(`comments-${taskId}`)
      .on('postgres_changes', {event:'INSERT', schema:'public', table:'comments', filter:`task_id=eq.${taskId}`},
        () => fetchRef.current?.())
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [taskId])

  return { comments, refetch: fetch }
}

export async function postComment(taskId, body, userId) {
  const { error } = await supabase.from('comments').insert({task_id:taskId, author_id:userId, body})
  if (error) throw error
}

export async function deleteComment(id) {
  const { error } = await supabase.from('comments').delete().eq('id',id)
  if (error) throw error
}

// ── Files (Google Drive links) ────────────────────────────────────
export function useFiles(projectId) {
  const [files, setFiles]   = useState([])
  const [loading, setLoading] = useState(true)
  const fetchRef = useRef(null)

  const fetch = useCallback(async () => {
    if (!projectId) { setLoading(false); return }
    const { data } = await supabase.from('files')
      .select('*, uploader:profiles!files_uploaded_by_fkey(full_name,initials)')
      .eq('project_id', projectId)
      .order('uploaded_at',{ascending:false})
    setFiles(data||[])
    setLoading(false)
  }, [projectId])

  useEffect(() => { fetchRef.current = fetch }, [fetch])
  useEffect(() => { fetch() }, [fetch])

  useEffect(() => {
    if (!projectId) return
    const ch = supabase.channel(`files-${projectId}`)
      .on('postgres_changes', {event:'*', schema:'public', table:'files', filter:`project_id=eq.${projectId}`},
        () => fetchRef.current?.())
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [projectId])

  return { files, loading, refetch: fetch }
}

export async function addFileLink({ projectId, name, version, description, driveUrl, fileType, userId }) {
  await supabase.from('files').update({is_latest:false})
    .eq('project_id', projectId).eq('name', name)
  const { data, error } = await supabase.from('files').insert({
    project_id:projectId, name, version, description,
    file_type: fileType||'link', storage_path: driveUrl,
    public_url: driveUrl, is_latest:true,
    uploaded_by:userId, file_size:'Link'
  }).select().single()
  if (error) throw error
  await logActivity(projectId, userId, `added ${name} ${version}`, 'file', data.id)
  return data
}

export async function deleteFile(id) {
  const { error } = await supabase.from('files').delete().eq('id',id)
  if (error) throw error
}

// ── DPRs ──────────────────────────────────────────────────────────
export function useDPRs(projectId) {
  const [dprs, setDprs]     = useState([])
  const [loading, setLoading] = useState(true)
  const fetch = useCallback(async () => {
    if (!projectId) { setLoading(false); return }
    const { data } = await supabase.from('dprs')
      .select('*, supervisor:profiles(full_name,initials,avatar_color), dpr_photos(id,public_url,caption)')
      .eq('project_id', projectId)
      .order('report_date',{ascending:false})
    setDprs(data||[])
    setLoading(false)
  }, [projectId])
  useEffect(()=>{ fetch() },[fetch])
  return { dprs, loading, refetch: fetch }
}

export async function createDPR(data) {
  const { data:row, error } = await supabase.from('dprs').insert(data).select().single()
  if (error) throw error
  return row
}

export async function addDPRPhotoLink(dprId, url, caption) {
  const { error } = await supabase.from('dpr_photos').insert({
    dpr_id:dprId, storage_path:url, public_url:url, caption
  })
  if (error) throw error
}

export async function deleteDPR(id) {
  const { error } = await supabase.from('dprs').delete().eq('id',id)
  if (error) throw error
}

// ── Materials ─────────────────────────────────────────────────────
export function useMaterials(projectId) {
  const [materials, setMaterials] = useState([])
  const [loading, setLoading]     = useState(true)
  const fetch = useCallback(async () => {
    if (!projectId) { setLoading(false); return }
    const { data } = await supabase.from('materials').select('*')
      .eq('project_id', projectId).order('created_at')
    setMaterials(data||[])
    setLoading(false)
  }, [projectId])
  useEffect(()=>{ fetch() },[fetch])
  return { materials, loading, refetch: fetch }
}

export async function createMaterial(data) {
  const { data:row, error } = await supabase.from('materials').insert(data).select().single()
  if (error) throw error
  return row
}

export async function updateMaterial(id, updates) {
  const { error } = await supabase.from('materials').update({...updates, updated_at:new Date().toISOString()}).eq('id',id)
  if (error) throw error
}

export async function deleteMaterial(id) {
  const { error } = await supabase.from('materials').delete().eq('id',id)
  if (error) throw error
}

// ── Team ──────────────────────────────────────────────────────────
export function useTeam(projectId) {
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const fetch = useCallback(async () => {
    if (!projectId) { setLoading(false); return }
    const { data } = await supabase.from('project_members')
      .select('*, profile:profiles(id,full_name,initials,avatar_color,role,email)')
      .eq('project_id', projectId)
    setMembers(data||[])
    setLoading(false)
  }, [projectId])
  useEffect(()=>{ fetch() },[fetch])
  return { members, loading, refetch: fetch }
}

export async function inviteMember(projectId, email, role) {
  const PERMS = {
    principal:        {can_view_financials:true,  can_view_drawings:true,  can_upload_files:true,  can_manage_tasks:true},
    senior_architect: {can_view_financials:false, can_view_drawings:true,  can_upload_files:true,  can_manage_tasks:true},
    junior_architect: {can_view_financials:false, can_view_drawings:true,  can_upload_files:false, can_manage_tasks:true},
    site_supervisor:  {can_view_financials:false, can_view_drawings:false, can_upload_files:true,  can_manage_tasks:true},
    client:           {can_view_financials:false, can_view_drawings:false, can_upload_files:false, can_manage_tasks:false},
    assistant:        {can_view_financials:false, can_view_drawings:false, can_upload_files:false, can_manage_tasks:false},
  }
  const { data:profile, error:pe } = await supabase.from('profiles').select('id').eq('email', email).single()
  if (pe || !profile) throw new Error('No account found with that email. Ask them to sign up first.')
  const { error } = await supabase.from('project_members')
    .upsert({ project_id:projectId, user_id:profile.id, role, ...PERMS[role] })
  if (error) throw error
}

export async function removeMember(id) {
  const { error } = await supabase.from('project_members').delete().eq('id',id)
  if (error) throw error
}

// ── Activity ──────────────────────────────────────────────────────
export function useActivity(projectId) {
  const [items, setItems]   = useState([])
  const [loading, setLoading] = useState(true)
  const fetchRef = useRef(null)

  const fetch = useCallback(async () => {
    if (!projectId) { setLoading(false); return }
    const { data } = await supabase.from('activity_log')
      .select('*, user:profiles(full_name,initials,avatar_color)')
      .eq('project_id', projectId)
      .order('created_at',{ascending:false}).limit(30)
    setItems(data||[])
    setLoading(false)
  }, [projectId])

  useEffect(() => { fetchRef.current = fetch }, [fetch])
  useEffect(() => { fetch() }, [fetch])

  useEffect(() => {
    if (!projectId) return
    const ch = supabase.channel(`activity-${projectId}`)
      .on('postgres_changes', {event:'INSERT', schema:'public', table:'activity_log', filter:`project_id=eq.${projectId}`},
        () => fetchRef.current?.())
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [projectId])

  return { items, loading }
}

export async function logActivity(projectId, userId, action, entityType, entityId, meta={}) {
  try { await supabase.from('activity_log').insert({project_id:projectId,user_id:userId,action,entity_type:entityType,entity_id:entityId,meta}) } catch {}
}

// ── Sub-projects ───────────────────────────────────────────────────
export function useSubProjects(parentProjectId) {
  const [subProjects, setSubProjects] = useState([])
  const [loading, setLoading]         = useState(true)

  const fetch = useCallback(async () => {
    if (!parentProjectId) { setSubProjects([]); setLoading(false); return }
    const { data } = await supabase
      .from('projects')
      .select('*')
      .eq('parent_project_id', parentProjectId)
      .order('created_at')
    setSubProjects(data || [])
    setLoading(false)
  }, [parentProjectId])

  useEffect(() => { fetch() }, [fetch])
  return { subProjects, loading, refetch: fetch }
}

// Sub-projects + their task/progress info, for showing a rollup on the parent
// project's dashboard.
export function useSubProjectsSummary(parentProjectId) {
  const [subProjects, setSubProjects] = useState([])
  const [loading, setLoading]         = useState(true)
  const fetchRef = useRef(null)

  const fetch = useCallback(async () => {
    if (!parentProjectId) { setSubProjects([]); setLoading(false); return }

    const { data: subs, error } = await supabase
      .from('projects')
      .select('id,name,location,color,status,created_at')
      .eq('parent_project_id', parentProjectId)
      .order('created_at')

    if (error || !subs?.length) {
      setSubProjects([])
      setLoading(false)
      return
    }

    const subIds = subs.map(s => s.id)
    const { data: tasks } = await supabase
      .from('tasks')
      .select('id,project_id,status,due_date,checklist_items(id,is_done)')
      .in('project_id', subIds)

    const rows = tasks || []
    const now = new Date()

    const summarized = subs.map(sp => {
      const spTasks   = rows.filter(t => t.project_id === sp.id)
      const total     = spTasks.length
      const complete  = spTasks.filter(t => t.status === 'complete').length
      const inprogress= spTasks.filter(t => t.status === 'inprogress').length
      const blocked   = spTasks.filter(t => t.status === 'blocked').length
      const todo      = spTasks.filter(t => t.status === 'todo').length
      const overdue   = spTasks.filter(t => t.due_date && new Date(t.due_date) < now && t.status !== 'complete').length
      const allChecks = spTasks.flatMap(t => t.checklist_items || [])
      const subTotal  = allChecks.length
      const subDone   = allChecks.filter(c => c.is_done).length
      const pct       = total ? Math.round((complete / total) * 100) : 0

      return {
        ...sp,
        taskTotal: total, complete, inprogress, blocked, todo, overdue,
        subtaskTotal: subTotal, subtaskDone: subDone,
        pct,
      }
    })

    setSubProjects(summarized)
    setLoading(false)
  }, [parentProjectId])

  useEffect(() => { fetchRef.current = fetch }, [fetch])
  useEffect(() => { setLoading(true); fetch() }, [fetch])

  useEffect(() => {
    if (!parentProjectId) return
    const ch = supabase.channel(`subprojects-summary-${parentProjectId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projects', filter: `parent_project_id=eq.${parentProjectId}` },
        () => fetchRef.current?.())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' },
        () => fetchRef.current?.())
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [parentProjectId])

  return { subProjects, loading, refetch: fetch }
}

export async function createSubProject({ name, location, color, parentProjectId }, userId) {
  const { data, error } = await supabase.from('projects')
    .insert({ name, location, color, status: 'active', created_by: userId, parent_project_id: parentProjectId })
    .select().single()
  if (error) throw error
  // Auto-add creator as principal on sub-project too
  await supabase.from('project_members').insert({
    project_id: data.id, user_id: userId, role: 'principal',
    can_view_financials: true, can_view_drawings: true,
    can_upload_files: true, can_manage_tasks: true,
  })
  return data
}

export async function deleteSubProject(id) {
  const { error } = await supabase.from('projects').delete().eq('id', id)
  if (error) throw error
}

// ── Aggregate hooks (multi-project, for parent view) ──────────────

/**
 * Fetches files across multiple project IDs and tags each with
 * _subProjectName for disambiguation when names clash.
 */
export function useFilesMulti(projectIds, subProjectMap) {
  const [files, setFiles]     = useState([])
  const [loading, setLoading] = useState(true)
  const fetchRef = useRef(null)
  const key = projectIds.join(',')

  const fetch = useCallback(async () => {
    if (!projectIds.length) { setFiles([]); setLoading(false); return }
    const { data } = await supabase.from('files')
      .select('*, uploader:profiles!files_uploaded_by_fkey(full_name,initials)')
      .in('project_id', projectIds)
      .order('uploaded_at', { ascending: false })
    const rows = (data || []).map(f => ({
      ...f,
      _subProjectName: subProjectMap[f.project_id] || null,
    }))
    setFiles(rows)
    setLoading(false)
  }, [key])  // eslint-disable-line

  useEffect(() => { fetchRef.current = fetch }, [fetch])
  useEffect(() => { setLoading(true); fetch() }, [fetch])

  useEffect(() => {
    if (!projectIds.length) return
    const ch = supabase.channel(`files-multi-${key}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'files' },
        payload => {
          const pid = payload.new?.project_id || payload.old?.project_id
          if (!pid || projectIds.includes(pid)) fetchRef.current?.()
        })
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [key])  // eslint-disable-line

  return { files, loading, refetch: fetch }
}

export function useDPRsMulti(projectIds, subProjectMap) {
  const [dprs, setDprs]       = useState([])
  const [loading, setLoading] = useState(true)
  const fetchRef = useRef(null)
  const key = projectIds.join(',')

  const fetch = useCallback(async () => {
    if (!projectIds.length) { setDprs([]); setLoading(false); return }
    const { data } = await supabase.from('dprs')
      .select('*, supervisor:profiles(full_name,initials,avatar_color), dpr_photos(id,public_url,caption)')
      .in('project_id', projectIds)
      .order('report_date', { ascending: false })
    const rows = (data || []).map(d => ({
      ...d,
      _subProjectName: subProjectMap[d.project_id] || null,
    }))
    setDprs(rows)
    setLoading(false)
  }, [key])  // eslint-disable-line

  useEffect(() => { fetchRef.current = fetch }, [fetch])
  useEffect(() => { setLoading(true); fetch() }, [fetch])

  useEffect(() => {
    if (!projectIds.length) return
    const ch = supabase.channel(`dprs-multi-${key}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'dprs' },
        payload => {
          const pid = payload.new?.project_id || payload.old?.project_id
          if (!pid || projectIds.includes(pid)) fetchRef.current?.()
        })
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [key])  // eslint-disable-line

  return { dprs, loading, refetch: fetch }
}

export function useMaterialsMulti(projectIds, subProjectMap) {
  const [materials, setMaterials] = useState([])
  const [loading, setLoading]     = useState(true)
  const fetchRef = useRef(null)
  const key = projectIds.join(',')

  const fetch = useCallback(async () => {
    if (!projectIds.length) { setMaterials([]); setLoading(false); return }
    const { data } = await supabase.from('materials').select('*')
      .in('project_id', projectIds)
      .order('created_at')
    const rows = (data || []).map(m => ({
      ...m,
      _subProjectName: subProjectMap[m.project_id] || null,
    }))
    setMaterials(rows)
    setLoading(false)
  }, [key])  // eslint-disable-line

  useEffect(() => { fetchRef.current = fetch }, [fetch])
  useEffect(() => { setLoading(true); fetch() }, [fetch])

  useEffect(() => {
    if (!projectIds.length) return
    const ch = supabase.channel(`materials-multi-${key}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'materials' },
        payload => {
          const pid = payload.new?.project_id || payload.old?.project_id
          if (!pid || projectIds.includes(pid)) fetchRef.current?.()
        })
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [key])  // eslint-disable-line

  return { materials, loading, refetch: fetch }
}

/**
 * Fetches team members across multiple projects, merging by user so the
 * same person listed in two sub-projects appears once (with both roles noted).
 */
export function useTeamMulti(projectIds, subProjectMap) {
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const fetchRef = useRef(null)
  const key = projectIds.join(',')

  const fetch = useCallback(async () => {
    if (!projectIds.length) { setMembers([]); setLoading(false); return }
    const { data } = await supabase.from('project_members')
      .select('*, profile:profiles(id,full_name,initials,avatar_color,role,email)')
      .in('project_id', projectIds)

    // Deduplicate by user id; keep highest role, list which sub-projects they're in
    const map = {}
    for (const m of (data || [])) {
      const uid = m.profile?.id
      if (!uid) continue
      if (!map[uid]) {
        map[uid] = { ...m, _projects: [] }
      }
      const subName = subProjectMap[m.project_id] || null
      if (subName) map[uid]._projects.push(subName)
      // Promote to higher role if needed
      const RANK = ['assistant','client','site_supervisor','junior_architect','senior_architect','principal']
      if (RANK.indexOf(m.role) > RANK.indexOf(map[uid].role)) {
        map[uid].role = m.role
      }
    }
    setMembers(Object.values(map))
    setLoading(false)
  }, [key])  // eslint-disable-line

  useEffect(() => { fetchRef.current = fetch }, [fetch])
  useEffect(() => { setLoading(true); fetch() }, [fetch])

  useEffect(() => {
    if (!projectIds.length) return
    const ch = supabase.channel(`team-multi-${key}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'project_members' },
        () => fetchRef.current?.())
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [key])  // eslint-disable-line

  return { members, loading, refetch: fetch }
}

// ── Delete Account ─────────────────────────────────────────────────
export async function deleteUserAccount(userId) {
  // Delete profile (cascades to project_members, etc. via FK or we do it manually)
  await supabase.from('project_members').delete().eq('user_id', userId)
  await supabase.from('activity_log').delete().eq('user_id', userId)
  const { error } = await supabase.from('profiles').delete().eq('id', userId)
  if (error) throw error
  // Sign out the user from Supabase auth (only works for own account)
  await supabase.auth.signOut()
}
