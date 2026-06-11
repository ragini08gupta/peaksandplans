import { useState } from 'react'
import { useProject } from '../../context/ProjectContext'
import { useTeam, inviteMember, removeMember } from '../../hooks/useSupabase'
import { Card, Button, Modal, Input, Select, Avatar, Spinner, Empty, showToast } from '../ui'

const ROLE_INFO = {
  principal:        {label:'Principal',    color:'bg-gold-500/10 text-gold-400 border-gold-500/30'},
  senior_architect: {label:'Sr. Architect',color:'bg-blue-950 text-blue-400 border-blue-800'},
  junior_architect: {label:'Jr. Architect',color:'bg-indigo-950 text-indigo-400 border-indigo-800'},
  site_supervisor:  {label:'Supervisor',   color:'bg-orange-950 text-orange-400 border-orange-800'},
  client:           {label:'Client portal',color:'bg-purple-950 text-purple-400 border-purple-800'},
  assistant:        {label:'Assistant',    color:'bg-zinc-800 text-zinc-400 border-zinc-700'},
}

const PERMS = {
  principal:        {financials:true,  drawings:true,  upload:true,  tasks:true},
  senior_architect: {financials:false, drawings:true,  upload:true,  tasks:true},
  junior_architect: {financials:false, drawings:true,  upload:false, tasks:true},
  site_supervisor:  {financials:false, drawings:false, upload:true,  tasks:true},
  client:           {financials:false, drawings:false, upload:false, tasks:false},
  assistant:        {financials:false, drawings:false, upload:false, tasks:false},
}

function InviteModal({ open, onClose, projectId, onInvited }) {
  const [loading, setLoading] = useState(false)
  const [email, setEmail]     = useState('')
  const [role, setRole]       = useState('junior_architect')

  async function handleInvite() {
    if (!email.trim()) return showToast('Email required','error')
    setLoading(true)
    try {
      await inviteMember(projectId, email.trim(), role)
      showToast('✓ Member added to project','success')
      onInvited(); onClose(); setEmail('')
    } catch(e) { showToast(e.message,'error') }
    finally { setLoading(false) }
  }

  const p = PERMS[role]
  return (
    <Modal open={open} onClose={onClose} title="Invite team member">
      <div className="space-y-4">
        <div className="bg-zinc-800 border border-zinc-700 rounded-xl p-3 text-xs text-zinc-400">
          <i className="ti ti-info-circle mr-1 text-gold-400"/>
          The person must have already signed up at this app. Their email must match exactly.
        </div>
        <Input label="Email address" type="email" placeholder="colleague@example.com" value={email} onChange={e=>setEmail(e.target.value)}/>
        <Select label="Role & access level" value={role} onChange={e=>setRole(e.target.value)}>
          <option value="principal">Principal Architect — Full access</option>
          <option value="senior_architect">Senior Architect — Design + drawings</option>
          <option value="junior_architect">Junior Architect — Design tasks only</option>
          <option value="site_supervisor">Site Supervisor — Structural + DPR</option>
          <option value="client">Client Portal — Read-only progress view</option>
          <option value="assistant">Office Assistant — Admin only</option>
        </Select>

        <div className="bg-zinc-800 border border-zinc-700 rounded-xl p-3">
          <p className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide mb-2">Permissions for: {role.replace(/_/g,' ')}</p>
          <div className="grid grid-cols-2 gap-1.5">
            {[
              {label:'View financials', val:p.financials},
              {label:'View drawings',   val:p.drawings},
              {label:'Upload files',    val:p.upload},
              {label:'Manage tasks',    val:p.tasks},
            ].map(x=>(
              <div key={x.label} className={`flex items-center gap-1.5 text-xs ${x.val?'text-green-400':'text-zinc-600'}`}>
                <i className={`ti ti-${x.val?'check':'x'} text-xs`}/>{x.label}
              </div>
            ))}
          </div>
        </div>

        {role==='client' && (
          <div className="bg-amber-950/30 border border-amber-900/50 rounded-xl p-3 text-xs text-amber-400 flex items-start gap-2">
            <i className="ti ti-eye-off mt-0.5 flex-shrink-0"/>
            Client cannot see vendor costs, financial estimates, internal margins, or drawings.
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleInvite} disabled={loading}>
            <i className="ti ti-user-plus"/>{loading?'Adding…':'Add to project'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export default function Team() {
  const { currentProject } = useProject()
  const { members, loading, refetch } = useTeam(currentProject?.id)
  const [showInvite, setShowInvite] = useState(false)

  if (!currentProject) return <div className="p-6"><Empty icon="users" title="Select a project"/></div>
  if (loading) return <div className="p-6"><Spinner/></div>

  async function handleRemove(id, name) {
    if (!confirm(`Remove ${name} from this project?`)) return
    try { await removeMember(id); refetch(); showToast('Member removed') }
    catch(e) { showToast(e.message,'error') }
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display text-base font-medium text-white">Team & access control</h2>
        <Button variant="primary" onClick={()=>setShowInvite(true)}>
          <i className="ti ti-user-plus"/> Invite member
        </Button>
      </div>

      <div className="bg-amber-950/20 border border-amber-900/40 rounded-xl p-3 mb-5 flex items-start gap-2.5 text-xs text-amber-400">
        <i className="ti ti-shield-lock text-base mt-0.5 flex-shrink-0"/>
        Role-based access is enforced at the database level. Clients physically cannot query financial data or drawings — not just hidden in the UI.
      </div>

      {members.length===0
        ? <Empty icon="users" title="No team members yet"
            subtitle="Invite architects, site supervisors, and clients"
            action={<Button variant="primary" onClick={()=>setShowInvite(true)}><i className="ti ti-user-plus"/> Invite member</Button>}/>
        : <div className="space-y-2">
            {members.map(m=>{
              const p  = m.profile
              const ri = ROLE_INFO[m.role]||ROLE_INFO.assistant
              return (
                <Card key={m.id} className="p-3.5 flex items-center gap-3">
                  <Avatar initials={p?.initials||'?'} color={p?.avatar_color||'#c17f24'} size={36}/>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-white">{p?.full_name||'Unknown'}</p>
                    <p className="text-xs text-zinc-500 mt-0.5 capitalize">{m.role?.replace(/_/g,' ')}</p>
                    <div className="flex gap-3 mt-1.5">
                      {[
                        {label:'Finance', val:m.can_view_financials},
                        {label:'Drawings',val:m.can_view_drawings},
                        {label:'Upload',  val:m.can_upload_files},
                        {label:'Tasks',   val:m.can_manage_tasks},
                      ].map(x=>(
                        <span key={x.label} className={`text-[10px] flex items-center gap-0.5 ${x.val?'text-green-500':'text-zinc-700'}`}>
                          <i className={`ti ti-${x.val?'check':'x'} text-xs`}/>{x.label}
                        </span>
                      ))}
                    </div>
                  </div>
                  <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${ri.color}`}>{ri.label}</span>
                  <Button size="sm" variant="ghost" onClick={()=>handleRemove(m.id, p?.full_name)}>
                    <i className="ti ti-user-minus text-zinc-600 hover:text-red-400"/>
                  </Button>
                </Card>
              )
            })}
          </div>
      }
      <InviteModal open={showInvite} onClose={()=>setShowInvite(false)} projectId={currentProject.id} onInvited={refetch}/>
    </div>
  )
}
