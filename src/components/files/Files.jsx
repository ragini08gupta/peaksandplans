import { useState } from 'react'
import { useProject } from '../../context/ProjectContext'
import { useFiles, useFilesMulti, addFileLink, deleteFile } from '../../hooks/useSupabase'
import { useAuth } from '../../context/AuthContext'
import { Card, Button, Modal, Input, Select, Spinner, Empty, showToast } from '../ui'

const TYPE_ICON  = {pdf:'ti-file-type-pdf',png:'ti-file-type-png',jpg:'ti-file-type-jpg',xlsx:'ti-file-spreadsheet',docx:'ti-file-type-docx',dwg:'ti-vector',dxf:'ti-vector',link:'ti-link'}
const TYPE_COLOR = {pdf:'#e74c3c',png:'#3498db',jpg:'#3498db',xlsx:'#2ecc71',docx:'#3498db',dwg:'#c17f24',dxf:'#c17f24',link:'#9b59b6'}

function AddLinkModal({ open, onClose, projectId, onAdded }) {
  const { user } = useAuth()
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({ name:'', version:'R0', description:'', driveUrl:'', fileType:'pdf' })
  const set = (k,v) => setForm(f=>({...f,[k]:v}))

  async function handleSubmit() {
    if (!form.name.trim() || !form.driveUrl.trim()) return showToast('Name and link are required','error')
    if (!form.driveUrl.startsWith('http')) return showToast('Please enter a valid URL','error')
    setLoading(true)
    try {
      await addFileLink({projectId, name:form.name, version:form.version, description:form.description, driveUrl:form.driveUrl, fileType:form.fileType, userId:user.id})
      showToast(`✓ ${form.name} ${form.version} added`,'success')
      onAdded(); onClose()
      setForm({name:'',version:'R0',description:'',driveUrl:'',fileType:'pdf'})
    } catch(e) { showToast(e.message,'error') }
    finally { setLoading(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title="Add drawing / document link">
      <div className="space-y-4">
        <div className="bg-gold-500/10 border border-gold-500/20 rounded-xl p-3 text-xs text-gold-400 flex items-start gap-2">
          <i className="ti ti-brand-google-drive text-base mt-0.5 flex-shrink-0"/>
          <span>Paste a Google Drive, Dropbox, or any cloud link. For Google Drive: right-click file → Share → Copy link → paste here.</span>
        </div>
        <Input label="Drawing name / reference" placeholder="e.g. AD-2511-03" value={form.name} onChange={e=>set('name',e.target.value)}/>
        <Input label="Google Drive / cloud link" placeholder="https://drive.google.com/file/d/..." value={form.driveUrl} onChange={e=>set('driveUrl',e.target.value)}/>
        <div className="grid grid-cols-2 gap-3">
          <Select label="Version" value={form.version} onChange={e=>set('version',e.target.value)}>
            {['R0','R1','R2','R3','Final','IFC','Approved'].map(v=><option key={v}>{v}</option>)}
          </Select>
          <Select label="File type" value={form.fileType} onChange={e=>set('fileType',e.target.value)}>
            {['pdf','dwg','dxf','png','jpg','xlsx','docx','link'].map(t=><option key={t} value={t}>{t.toUpperCase()}</option>)}
          </Select>
        </div>
        <Input label="Description (optional)" placeholder="e.g. Structural layout — Level 2" value={form.description} onChange={e=>set('description',e.target.value)}/>
        <div className="bg-zinc-800 border border-zinc-700 rounded-xl p-3 text-xs text-zinc-400">
          <p className="font-semibold text-zinc-300 mb-1"><i className="ti ti-archive mr-1"/>Auto-archiving enabled</p>
          If a file with the same name already exists, the previous version will be automatically archived and this becomes the latest.
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit} disabled={loading}>
            <i className="ti ti-link"/>{loading?'Adding…':'Add link'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export default function Files() {
  const { currentProject, isParentView, allProjectIds, subProjectMap } = useProject()
  const single = useFiles(isParentView ? null : currentProject?.id)
  const multi  = useFilesMulti(isParentView ? allProjectIds : [], subProjectMap)
  const { files, loading, refetch } = isParentView ? multi : single
  const [showAdd, setShowAdd] = useState(false)
  const [filter, setFilter]   = useState('latest')

  if (!currentProject) return <div className="p-6"><Empty icon="files" title="Select a project"/></div>
  if (loading) return <div className="p-6"><Spinner/></div>

  const shown = filter==='latest' ? files.filter(f=>f.is_latest) : files

  async function handleDelete(id) {
    if (!confirm('Remove this file link?')) return
    try { await deleteFile(id); refetch(); showToast('Removed','default') }
    catch(e) { showToast(e.message,'error') }
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-5">
        <h2 className="font-display text-base font-medium text-white">Drawings & documents</h2>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-zinc-700 overflow-hidden text-xs">
            <button onClick={()=>setFilter('latest')} className={`px-3 py-1.5 transition-colors ${filter==='latest'?'bg-gold-500 text-black font-semibold':'bg-zinc-900 text-zinc-500 hover:text-white'}`}>Latest only</button>
            <button onClick={()=>setFilter('all')}    className={`px-3 py-1.5 transition-colors ${filter==='all'?'bg-gold-500 text-black font-semibold':'bg-zinc-900 text-zinc-500 hover:text-white'}`}>All versions</button>
          </div>
          {!isParentView && <Button variant="primary" onClick={()=>setShowAdd(true)}>
            <i className="ti ti-link"/> Add link
          </Button>}
        </div>
      </div>

      {shown.length===0
        ? <Empty icon="files" title="No files yet" subtitle="Add Google Drive or cloud links to your drawings and documents"
            action={<Button variant="primary" onClick={()=>setShowAdd(true)}><i className="ti ti-link"/> Add first link</Button>}/>
        : <Card className="overflow-hidden divide-y divide-zinc-800">
            {shown.map(f=>{
              const icon  = TYPE_ICON[f.file_type]||'ti-file'
              const color = TYPE_COLOR[f.file_type]||'#888'
              return (
                <div key={f.id} className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-800/50 transition-colors">
                  <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0" style={{background:color+'20'}}>
                    <i className={`ti ${icon} text-lg`} style={{color}}/>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-white">{f.name}.{f.file_type}</span>
                      {f._subProjectName && <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700">{f._subProjectName}</span>}
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${f.is_latest?'bg-gold-500/10 text-gold-400 border-gold-500/30':'bg-zinc-800 text-zinc-500 border-zinc-700'}`}>{f.version}</span>
                      {!f.is_latest && <span className="text-[10px] text-zinc-600">(archived)</span>}
                    </div>
                    <p className="text-xs text-zinc-500 mt-0.5">{f.description} · {f.uploader?.full_name||'Unknown'} · {new Date(f.uploaded_at).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}</p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {f.public_url && (
                      <a href={f.public_url} target="_blank" rel="noopener noreferrer">
                        <Button size="sm"><i className="ti ti-external-link"/> Open</Button>
                      </a>
                    )}
                    <Button size="sm" variant="ghost" onClick={()=>handleDelete(f.id)}><i className="ti ti-trash text-zinc-600 hover:text-red-400"/></Button>
                  </div>
                </div>
              )
            })}
          </Card>
      }
      <AddLinkModal open={showAdd} onClose={()=>setShowAdd(false)} projectId={currentProject.id} onAdded={refetch}/>
    </div>
  )
}
