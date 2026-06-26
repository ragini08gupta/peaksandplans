import { useState, useEffect } from 'react'
import { useProject } from '../../context/ProjectContext'
import { useDPRs, useDPRsMulti, createDPR, addDPRPhotoLink, deleteDPR } from '../../hooks/useSupabase'
import { useAuth } from '../../context/AuthContext'
import { Card, Button, Modal, Input, Textarea, Avatar, Spinner, Empty, showToast } from '../ui'

const OFFLINE_KEY = 'pp_dpr_drafts'

export default function DPR() {
  const { currentProject, isParentView, allProjectIds, subProjectMap } = useProject()
  const { user }                      = useAuth()
  const single = useDPRs(isParentView ? null : currentProject?.id)
  const multi  = useDPRsMulti(isParentView ? allProjectIds : [], subProjectMap)
  const { dprs, loading, refetch } = isParentView ? multi : single
  const [showModal, setShowModal]     = useState(false)
  const [offline, setOffline]         = useState([])
  const [form, setForm]               = useState({ site_location:'', report_date:new Date().toISOString().split('T')[0], weather:'', notes:'' })
  const [photoLinks, setPhotoLinks]   = useState([''])
  const [saving, setSaving]           = useState(false)
  const set = (k,v) => setForm(f=>({...f,[k]:v}))

  useEffect(()=>{ setOffline(JSON.parse(localStorage.getItem(OFFLINE_KEY)||'[]')) },[])

  useEffect(()=>{
    async function sync() {
      const drafts = JSON.parse(localStorage.getItem(OFFLINE_KEY)||'[]')
      if (!drafts.length || !currentProject || !navigator.onLine) return
      let synced=0
      for (const d of drafts) {
        try {
          await createDPR({...d, project_id:currentProject.id, supervisor_id:user.id, is_synced:true})
          synced++
        } catch {}
      }
      if (synced) {
        localStorage.removeItem(OFFLINE_KEY)
        setOffline([])
        refetch()
        showToast(`✓ ${synced} offline report(s) synced`,'success')
      }
    }
    window.addEventListener('online', sync)
    return () => window.removeEventListener('online', sync)
  }, [currentProject, user])

  async function handleSubmit() {
    if (!form.site_location.trim()) return showToast('Site location required','error')
    setSaving(true)
    try {
      const payload = {...form, project_id:currentProject.id, supervisor_id:user.id, is_synced:navigator.onLine}
      if (!navigator.onLine) {
        const drafts = JSON.parse(localStorage.getItem(OFFLINE_KEY)||'[]')
        drafts.push({...payload, _id:Date.now()})
        localStorage.setItem(OFFLINE_KEY, JSON.stringify(drafts))
        setOffline(drafts)
        showToast('📶 Offline — saved locally, will sync when online')
        setShowModal(false); return
      }
      const dpr = await createDPR(payload)
      // Save photo links
      for (const url of photoLinks.filter(u=>u.trim())) {
        try { await addDPRPhotoLink(dpr.id, url.trim(), '') } catch {}
      }
      showToast('✓ Report submitted','success')
      refetch(); setShowModal(false)
      setForm({site_location:'',report_date:new Date().toISOString().split('T')[0],weather:'',notes:''})
      setPhotoLinks([''])
    } catch(e) { showToast(e.message,'error') }
    finally { setSaving(false) }
  }

  async function handleDelete(id) {
    if (!confirm('Delete this report?')) return
    try { await deleteDPR(id); refetch(); showToast('Deleted') }
    catch(e) { showToast(e.message,'error') }
  }

  if (!currentProject) return <div className="p-6"><Empty icon="camera" title="Select a project"/></div>
  if (loading) return <div className="p-6"><Spinner/></div>

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display text-base font-medium text-white">Daily progress reports</h2>
        {!isParentView && <Button variant="primary" onClick={()=>setShowModal(true)}><i className="ti ti-plus"/> New report</Button>}
      </div>

      <div className="flex gap-2 mb-5">
        {offline.length>0 && <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-amber-950/50 text-amber-400 border border-amber-900/40 flex items-center gap-1"><i className="ti ti-wifi-off text-xs"/>{offline.length} pending sync</span>}
        <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-green-950/50 text-green-400 border border-green-900/40 flex items-center gap-1"><i className="ti ti-cloud-check text-xs"/>{dprs.length} synced</span>
      </div>

      {dprs.length===0 && offline.length===0
        ? <Empty icon="camera" title="No reports yet" subtitle="Site supervisors can submit daily progress reports from any device"
            action={<Button variant="primary" onClick={()=>setShowModal(true)}><i className="ti ti-plus"/> First report</Button>}/>
        : <div className="space-y-4">
            {offline.map(d=>(
              <Card key={d._id} className="p-4 border-amber-900/30">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <p className="text-sm font-semibold text-white">{d.site_location}</p>
                    <p className="text-xs text-zinc-500 mt-0.5">{d.report_date} · {d.weather}</p>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-950/50 text-amber-400 border border-amber-900/40 flex items-center gap-1"><i className="ti ti-wifi-off text-xs"/>Offline draft</span>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">{d.notes}</p>
              </Card>
            ))}

            {dprs.map(dpr=>(
              <Card key={dpr.id} className="p-4">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap mb-0.5">
                      <p className="text-sm font-semibold text-white">{dpr.site_location}</p>
                      {dpr._subProjectName && <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700">{dpr._subProjectName}</span>}
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-zinc-500">
                      {dpr.supervisor && <span className="flex items-center gap-1"><Avatar initials={dpr.supervisor.initials} color={dpr.supervisor.avatar_color} size={16}/>{dpr.supervisor.full_name}</span>}
                      <span><i className="ti ti-calendar text-xs mr-0.5"/>{dpr.report_date}</span>
                      {dpr.weather && <span><i className="ti ti-cloud text-xs mr-0.5"/>{dpr.weather}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-950/50 text-green-400 border border-green-900/40 flex items-center gap-1"><i className="ti ti-cloud-check text-xs"/>Synced</span>
                    <Button size="sm" variant="ghost" onClick={()=>handleDelete(dpr.id)}><i className="ti ti-trash text-zinc-600"/></Button>
                  </div>
                </div>
                {dpr.notes && <p className="text-xs text-zinc-400 leading-relaxed mb-3">{dpr.notes}</p>}
                {dpr.dpr_photos?.length>0 && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-zinc-600 mb-2">Linked photos / media ({dpr.dpr_photos.length})</p>
                    <div className="flex gap-2 flex-wrap">
                      {dpr.dpr_photos.map(photo=>(
                        <a key={photo.id} href={photo.public_url} target="_blank" rel="noopener noreferrer"
                          className="flex items-center gap-1.5 bg-zinc-800 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-300 hover:border-gold-500/50 hover:text-gold-400 transition-all">
                          <i className="ti ti-external-link text-xs"/>{photo.caption||'View link'}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </Card>
            ))}
          </div>
      }

      {/* New DPR Modal */}
      <Modal open={showModal} onClose={()=>setShowModal(false)} title="New daily progress report">
        <div className="space-y-4">
          <Input label="Site / task reference" placeholder="e.g. Level 2 slab pour — Manali" value={form.site_location} onChange={e=>set('site_location',e.target.value)}/>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Date" type="date" value={form.report_date} onChange={e=>set('report_date',e.target.value)}/>
            <Input label="Weather" placeholder="e.g. Clear, 14°C" value={form.weather} onChange={e=>set('weather',e.target.value)}/>
          </div>
          <Textarea label="Site notes & progress" placeholder="Workers on site, tasks completed, issues found, materials used…" value={form.notes} onChange={e=>set('notes',e.target.value)}/>

          <div>
            <label className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide block mb-2">Photo / media links (Google Drive, WhatsApp, etc.)</label>
            {photoLinks.map((url,i)=>(
              <div key={i} className="flex gap-2 mb-2">
                <input value={url} onChange={e=>{const n=[...photoLinks];n[i]=e.target.value;setPhotoLinks(n)}}
                  placeholder="https://drive.google.com/... or any photo link"
                  className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-gold-500 placeholder:text-zinc-600"/>
                {photoLinks.length>1 && <button onClick={()=>setPhotoLinks(photoLinks.filter((_,j)=>j!==i))} className="text-zinc-600 hover:text-red-400"><i className="ti ti-x"/></button>}
              </div>
            ))}
            <button onClick={()=>setPhotoLinks([...photoLinks,''])} className="text-xs text-gold-400 hover:text-gold-300 flex items-center gap-1 mt-1">
              <i className="ti ti-plus text-xs"/> Add another link
            </button>
          </div>

          {!navigator.onLine && (
            <div className="bg-amber-950/30 border border-amber-900/50 rounded-xl p-3 text-xs text-amber-400 flex items-center gap-2">
              <i className="ti ti-wifi-off flex-shrink-0"/>You're offline. Report will save locally and auto-sync when signal returns.
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button onClick={()=>setShowModal(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSubmit} disabled={saving}>
              <i className="ti ti-cloud-upload"/>{saving?'Submitting…':'Submit report'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
