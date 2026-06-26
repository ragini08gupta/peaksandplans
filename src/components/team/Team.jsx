import { useState } from 'react'
import { useProject } from '../../context/ProjectContext'
import { useAuth } from '../../context/AuthContext'
import { useTeam, useTeamMulti, inviteMember, removeMember, deleteUserAccount } from '../../hooks/useSupabase'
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

function DeleteAccountModal({ open, onClose, member, isSelf, onDeleted }) {
  const [loading, setLoading]   = useState(false)
  const [confirm, setConfirm]   = useState('')
  const name = member?.profile?.full_name || 'this user'
  const expected = isSelf ? 'DELETE MY ACCOUNT' : `DELETE ${(member?.profile?.full_name || '').toUpperCase()}`

  async function handleDelete() {
    if (confirm !== expected) return showToast('Type the confirmation text exactly','error')
    setLoading(true)
    try {
      await deleteUserAccount(member.profile.id)
      showToast(isSelf ? 'Your account has been deleted' : `${name}'s account deleted`, 'default')
      onDeleted()
      onClose()
    } catch(e) { showToast(e.message, 'error') }
    finally { setLoading(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title={isSelf ? 'Delete my account' : `Delete account: ${name}`}>
      <div className="space-y-4">
        <div className="bg-red-950/40 border border-red-900/60 rounded-xl p-3 text-xs text-red-400 flex items-start gap-2">
          <i className="ti ti-alert-triangle mt-0.5 flex-shrink-0 text-base"/>
          <div>
            <p className="font-semibold mb-1">This action is permanent and cannot be undone.</p>
            {isSelf
              ? <p>Your profile, project memberships, and all personal data will be permanently deleted. You will be signed out immediately.</p>
              : <p>{name}'s profile and project memberships will be permanently deleted. They will lose access to all projects immediately.</p>
            }
          </div>
        </div>

        <div>
          <p className="text-xs text-zinc-400 mb-2">
            To confirm, type <span className="font-mono font-bold text-red-400">{expected}</span> below:
          </p>
          <Input
            placeholder={expected}
            value={confirm}
            onChange={e => setConfirm(e.target.value)}
            className="font-mono"
          />
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="danger" onClick={handleDelete} disabled={loading || confirm !== expected}>
            <i className="ti ti-user-x"/>{loading ? 'Deleting…' : 'Permanently delete account'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export default function Team() {
  const { currentProject }         = useProject()
  const { user, profile, signOut } = useAuth()
  const { members, loading, refetch } = useTeam(currentProject?.id)
  const [showInvite, setShowInvite]         = useState(false)
  const [deleteTarget, setDeleteTarget]     = useState(null) // { member, isSelf }

  const isPrincipal = currentProject?.myRole === 'principal'

  if (!currentProject) return <div className="p-6"><Empty icon="users" title="Select a project"/></div>
  if (loading) return <div className="p-6"><Spinner/></div>

  async function handleRemove(id, name) {
    if (!confirm(`Remove ${name} from this project?`)) return
    try { await removeMember(id); refetch(); showToast('Member removed') }
    catch(e) { showToast(e.message,'error') }
  }

  function handleDeleteAccount(member) {
    const isSelf = member.profile?.id === user?.id
    setDeleteTarget({ member, isSelf })
  }

  function handleDeleted() {
    // If self-deleted, signOut is called inside deleteUserAccount
    // Otherwise just refetch the team
    if (deleteTarget?.isSelf) {
      signOut()
    } else {
      refetch()
    }
    setDeleteTarget(null)
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display text-base font-medium text-white">Team & access control</h2>
        {isPrincipal && (
          <Button variant="primary" onClick={()=>setShowInvite(true)}>
            <i className="ti ti-user-plus"/> Invite member
          </Button>
        )}
      </div>

      <div className="bg-amber-950/20 border border-amber-900/40 rounded-xl p-3 mb-5 flex items-start gap-2.5 text-xs text-amber-400">
        <i className="ti ti-shield-lock text-base mt-0.5 flex-shrink-0"/>
        Role-based access is enforced at the database level. Clients physically cannot query financial data or drawings — not just hidden in the UI.
      </div>

      {members.length===0
        ? <Empty icon="users" title="No team members yet"
            subtitle="Invite architects, site supervisors, and clients"
            action={isPrincipal ? <Button variant="primary" onClick={()=>setShowInvite(true)}><i className="ti ti-user-plus"/> Invite member</Button> : null}/>
        : <div className="space-y-2">
            {members.map(m=>{
              const p  = m.profile
              const ri = ROLE_INFO[m.role]||ROLE_INFO.assistant
              const isSelf = p?.id === user?.id
              const canDelete = isPrincipal || isSelf
              return (
                <Card key={m.id} className="p-3.5 flex items-center gap-3">
                  <Avatar initials={p?.initials||'?'} color={p?.avatar_color||'#c17f24'} size={36}/>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-white flex items-center gap-2">
                      {p?.full_name||'Unknown'}
                      {isSelf && <span className="text-[9px] bg-zinc-800 text-zinc-500 px-1.5 py-0.5 rounded font-mono">you</span>}
                    </p>
                    <p className="text-xs text-zinc-500 mt-0.5 capitalize">{m.role?.replace(/_/g,' ')}</p>
                    {m._projects?.length > 0 && (
                      <div className="flex items-center gap-1 mt-1 flex-wrap">
                        {m._projects.map(sp => (
                          <span key={sp} className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700">{sp}</span>
                        ))}
                      </div>
                    )}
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

                  <div className="flex items-center gap-1">
                    {/* Remove from project */}
                    {isPrincipal && !isSelf && (
                      <Button size="sm" variant="ghost" onClick={()=>handleRemove(m.id, p?.full_name)} title="Remove from project">
                        <i className="ti ti-user-minus text-zinc-600 hover:text-orange-400"/>
                      </Button>
                    )}
                    {/* Delete account entirely */}
                    {canDelete && (
                      <Button size="sm" variant="ghost" onClick={()=>handleDeleteAccount(m)} title={isSelf ? 'Delete my account' : 'Delete account'}>
                        <i className="ti ti-trash text-zinc-600 hover:text-red-400"/>
                      </Button>
                    )}
                  </div>
                </Card>
              )
            })}
          </div>
      }

      {/* My account section at bottom */}
      {!isPrincipal && (
        <div className="mt-6 pt-5 border-t border-zinc-800">
          <p className="text-xs text-zinc-500 mb-3">Account management</p>
          <button
            onClick={() => {
              const selfMember = members.find(m => m.profile?.id === user?.id)
              if (selfMember) handleDeleteAccount(selfMember)
            }}
            className="flex items-center gap-2 text-xs text-red-500 hover:text-red-400 transition-colors"
          >
            <i className="ti ti-user-x text-sm"/> Delete my account
          </button>
        </div>
      )}

      <InviteModal open={showInvite} onClose={()=>setShowInvite(false)} projectId={currentProject.id} onInvited={refetch}/>

      {deleteTarget && (
        <DeleteAccountModal
          open={!!deleteTarget}
          onClose={() => setDeleteTarget(null)}
          member={deleteTarget.member}
          isSelf={deleteTarget.isSelf}
          onDeleted={handleDeleted}
        />
      )}
    </div>
  )
}
