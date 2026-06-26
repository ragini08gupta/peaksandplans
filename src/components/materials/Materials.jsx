import { useState } from 'react'
import { useProject } from '../../context/ProjectContext'
import { useMaterials, useMaterialsMulti, createMaterial, updateMaterial, deleteMaterial } from '../../hooks/useSupabase'
import { useAuth } from '../../context/AuthContext'
import { Card, Button, Modal, Input, Select, Spinner, Empty, MatStatusBadge, showToast } from '../ui'

function MaterialModal({ open, onClose, onSaved, projectId, existing }) {
  const isEdit = !!existing
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState(existing || { item_name:'', quantity:'', vendor:'', cost_estimate:'', status:'pending', expected_dispatch:'', notes:'' })
  const set = (k,v) => setForm(f=>({...f,[k]:v}))

  async function handleSubmit() {
    if (!form.item_name.trim()) return showToast('Item name required','error')
    setLoading(true)
    try {
      if (isEdit) await updateMaterial(existing.id, form)
      else await createMaterial({...form, project_id:projectId})
      showToast(isEdit?'✓ Updated':'✓ Item added','success')
      onSaved(); onClose()
    } catch(e) { showToast(e.message,'error') }
    finally { setLoading(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title={isEdit?'Edit material':'Add material / BOQ item'}>
      <div className="space-y-4">
        <Input label="Item name" placeholder="e.g. Double-glazed UPVC windows 1200×1500" value={form.item_name} onChange={e=>set('item_name',e.target.value)}/>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Quantity" placeholder="e.g. 12 units / 840 sqft" value={form.quantity} onChange={e=>set('quantity',e.target.value)}/>
          <Input label="Cost estimate" placeholder="e.g. ₹12.4L" value={form.cost_estimate} onChange={e=>set('cost_estimate',e.target.value)}/>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Vendor" placeholder="Vendor name" value={form.vendor} onChange={e=>set('vendor',e.target.value)}/>
          <Select label="Status" value={form.status} onChange={e=>set('status',e.target.value)}>
            <option value="pending">Pending</option>
            <option value="ordered">Ordered</option>
            <option value="paid">Paid</option>
            <option value="delayed">Delayed</option>
          </Select>
        </div>
        <Input label="Expected dispatch" placeholder="e.g. Jun 28" value={form.expected_dispatch} onChange={e=>set('expected_dispatch',e.target.value)}/>
        <Input label="Notes (optional)" placeholder="Any additional notes" value={form.notes||''} onChange={e=>set('notes',e.target.value)}/>
        <div className="flex justify-end gap-2 pt-1">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSubmit} disabled={loading}>{loading?'Saving…':isEdit?'Save changes':'Add item'}</Button>
        </div>
      </div>
    </Modal>
  )
}

export default function Materials() {
  const { currentProject, isParentView, allProjectIds, subProjectMap } = useProject()
  const single = useMaterials(isParentView ? null : currentProject?.id)
  const multi  = useMaterialsMulti(isParentView ? allProjectIds : [], subProjectMap)
  const { materials, loading, refetch } = isParentView ? multi : single
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing]     = useState(null)

  if (!currentProject) return <div className="p-6"><Empty icon="package" title="Select a project"/></div>
  if (loading) return <div className="p-6"><Spinner/></div>

  const count = s => materials.filter(m=>m.status===s).length

  async function handleDelete(id, name) {
    if (!confirm(`Delete "${name}"?`)) return
    try { await deleteMaterial(id); refetch(); showToast('Deleted') }
    catch(e) { showToast(e.message,'error') }
  }

  async function handleStatusChange(id, status) {
    try { await updateMaterial(id,{status}); refetch() }
    catch(e) { showToast(e.message,'error') }
  }

  return (
    <div className="p-6">
      <div className="grid grid-cols-4 gap-4 mb-6">
        {[
          {label:'Total items',   val:materials.length,  sub:'in BOQ',          col:'text-white'},
          {label:'Paid',          val:count('paid'),     sub:'items cleared',   col:'text-green-400'},
          {label:'Ordered',       val:count('ordered'),  sub:'in transit',      col:'text-blue-400'},
          {label:'Delayed',       val:count('delayed'),  sub:'need follow-up',  col:count('delayed')?'text-red-400':'text-white'},
        ].map(s=>(
          <Card key={s.label} className="p-4">
            <p className="text-[11px] text-zinc-600 uppercase tracking-wide mb-2">{s.label}</p>
            <p className={`font-display text-3xl font-medium leading-none ${s.col}`}>{s.val}</p>
            <p className="text-[11px] text-zinc-600 mt-1.5">{s.sub}</p>
          </Card>
        ))}
      </div>

      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display text-base font-medium text-white">Bill of quantities & material tracker</h2>
        {!isParentView && <Button variant="primary" onClick={()=>{setEditing(null);setShowModal(true)}}>
          <i className="ti ti-plus"/> Add item
        </Button>}
      </div>

      {materials.length===0
        ? <Empty icon="package" title="No materials tracked" subtitle="Add materials, vendors and procurement status"
            action={<Button variant="primary" onClick={()=>setShowModal(true)}><i className="ti ti-plus"/> Add first item</Button>}/>
        : <Card className="overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-800">
                  {(isParentView ? ['Sub-project','Item','Qty','Vendor','Estimate','Status','Dispatch',''] : ['Item','Qty','Vendor','Estimate','Status','Dispatch','']).map(h=>(
                    <th key={h} className="text-left px-4 py-3 text-[11px] font-semibold text-zinc-600 uppercase tracking-wide bg-zinc-800/50">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {materials.map(m=>(
                  <tr key={m.id} className="border-b border-zinc-800 last:border-0 hover:bg-zinc-800/30 transition-colors">
                    {isParentView && <td className="px-4 py-3"><span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700 whitespace-nowrap">{m._subProjectName||'—'}</span></td>}
                    <td className="px-4 py-3 font-medium text-white">{m.item_name}</td>
                    <td className="px-4 py-3 text-zinc-400">{m.quantity||'—'}</td>
                    <td className="px-4 py-3 text-zinc-400">{m.vendor||'—'}</td>
                    <td className="px-4 py-3 font-medium text-gold-400">{m.cost_estimate||'—'}</td>
                    <td className="px-4 py-3">
                      <select value={m.status} onChange={e=>handleStatusChange(m.id,e.target.value)}
                        className="bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1 text-xs text-white font-sans outline-none focus:border-gold-500 cursor-pointer">
                        {['pending','ordered','paid','delayed'].map(s=><option key={s} value={s}>{s.charAt(0).toUpperCase()+s.slice(1)}</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-zinc-500">{m.expected_dispatch||'—'}</td>
                    <td className="px-4 py-3">
                      {!isParentView && <div className="flex gap-1">
                        <Button size="sm" variant="ghost" onClick={()=>{setEditing(m);setShowModal(true)}}><i className="ti ti-edit text-zinc-500"/></Button>
                        <Button size="sm" variant="ghost" onClick={()=>handleDelete(m.id,m.item_name)}><i className="ti ti-trash text-zinc-600 hover:text-red-400"/></Button>
                      </div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
      }

      <MaterialModal open={showModal} onClose={()=>{setShowModal(false);setEditing(null)}}
        onSaved={refetch} projectId={currentProject.id} existing={editing}/>
    </div>
  )
}
