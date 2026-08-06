import { useState, useEffect, useRef, useCallback } from 'react'
import { useProject } from '../../context/ProjectContext'
import { useTasks } from '../../context/TasksContext'
import { updateTask } from '../../hooks/useSupabase'
import { useAuth } from '../../context/AuthContext'
import { fetchRelations } from '../relations/TaskRelations'
import { supabase } from '../../lib/supabase'
import { Spinner, Empty, Modal, Button, showToast } from '../ui'

// ── Constants ──────────────────────────────────────────────────────
const PHASE_COLORS = {
  Structural:'#c17f24', Design:'#3b82f6', Finishing:'#8b5cf6',
  MEP:'#e74c3c', Envelope:'#2ecc71', Admin:'#6b7280',
}
const REL_COLORS = { FS:'#e74c3c', SS:'#3b82f6', FF:'#8b5cf6', SF:'#2ecc71' }
const REL_LABELS = { FS:'Finish → Start', SS:'Start → Start', FF:'Finish → Finish', SF:'Start → Finish' }
// Completed-task colour. The old dark-grey (#27272a @ 45% opacity) was
// nearly invisible against the zinc-900 timeline background — swapped for
// a clearly-visible green so "done" bars actually read as done at a glance.
const DONE_COLOR  = '#16a34a'
const DONE_BORDER = '#22c55e'

// Zoom multipliers relative to "fit all" baseline (1x = fits container)
// Each step roughly doubles the visible detail
const ZOOM_STEPS = [1, 2, 4, 8, 16]
const ZOOM_LABELS = ['Fit all', '2×', '4×', '8×', '16×']
// Default zoom on first load — index 2 = 4×, a comfortably-sized bar view.
// (Index 0 "Fit all" squashes everything into the container and is reserved
// for the explicit "reset to fit" action, not the initial view.)
const DEFAULT_ZOOM_IDX = 2

// Available column intervals the user can manually pick
const INTERVALS = [
  { id:'year_quarter',  label:'Year / Quarter' },
  { id:'year_month',    label:'Year / Month'   },
  { id:'quarter_month', label:'Quarter / Month' },
  { id:'month_week',    label:'Month / Week'   },
  { id:'week_day',      label:'Week / Day'     },
]

// Minimum readable pixel width for the top (coarse) and bottom (fine) header
// cells of each interval. "Fit all" used to force every column into a single
// container width, which crushed fine intervals (e.g. Week / Day across a
// 2-year span) into sub-pixel columns whose labels visually overlapped.
// These floors force the grid to grow (and scroll) instead of overlapping.
const MIN_COL_PX = {
  year_quarter:  { top: 64, bot: 42 },
  year_month:    { top: 64, bot: 34 },
  quarter_month: { top: 78, bot: 34 },
  month_week:    { top: 78, bot: 32 },
  week_day:      { top: 72, bot: 26 },
}
// Nominal day-length of a "typical" (non-edge) column for each interval's
// top/bot row — used to translate a pixel floor into a required grid width.
const NOMINAL_DAYS = {
  year_quarter:  { top: 365, bot: 91 },
  year_month:    { top: 365, bot: 30 },
  quarter_month: { top: 91,  bot: 30 },
  month_week:    { top: 30,  bot: 7  },
  week_day:      { top: 7,   bot: 1  },
}
// Below this many px a header label is hidden entirely (border tick remains)
// rather than rendering clipped/overlapping text.
const LABEL_HIDE_PX = { top: 22, bot: 14 }



const ROW_H   = 46
const SUB_H   = 28
const PHASE_H = 26
const LABEL_W = 200

// ── Date helpers ───────────────────────────────────────────────────
const addDays     = (d,n) => { const r=new Date(d); r.setDate(r.getDate()+n); return r }
const diffDays    = (a,b) => Math.round((new Date(b)-new Date(a))/86400000)
const startOfWeek = d => { const r=new Date(d); r.setDate(r.getDate()-r.getDay()); return r }
const startOfQtr  = d => new Date(d.getFullYear(), Math.floor(d.getMonth()/3)*3, 1)

// ── Column builder ─────────────────────────────────────────────────
function buildColumns(interval, rs, re) {
  const top=[], bot=[]

  if (interval==='year_quarter'||interval==='year_month') {
    let y=rs.getFullYear()
    while(y<=re.getFullYear()) {
      const yS=new Date(Math.max(new Date(y,0,1),rs))
      const yE=new Date(Math.min(new Date(y,11,31),re))
      top.push({label:String(y), days:diffDays(yS,yE)+1}); y++
    }
    if(interval==='year_quarter') {
      let cur=startOfQtr(rs)
      while(cur<=re) {
        const q=Math.floor(cur.getMonth()/3)+1
        const qE=new Date(cur.getFullYear(),cur.getMonth()+3,0)
        const s=new Date(Math.max(cur,rs)), e=new Date(Math.min(qE,re))
        bot.push({label:`Q${q}`, days:diffDays(s,e)+1})
        cur=new Date(cur.getFullYear(),cur.getMonth()+3,1)
      }
    } else {
      let cur=new Date(rs.getFullYear(),rs.getMonth(),1)
      while(cur<=re) {
        const mE=new Date(cur.getFullYear(),cur.getMonth()+1,0)
        const s=new Date(Math.max(cur,rs)), e=new Date(Math.min(mE,re))
        bot.push({label:cur.toLocaleString('en-IN',{month:'short'}), days:diffDays(s,e)+1})
        cur=new Date(cur.getFullYear(),cur.getMonth()+1,1)
      }
    }
  } else if(interval==='quarter_month') {
    let cur=startOfQtr(rs)
    while(cur<=re) {
      const q=Math.floor(cur.getMonth()/3)+1
      const qE=new Date(cur.getFullYear(),cur.getMonth()+3,0)
      const s=new Date(Math.max(cur,rs)), e=new Date(Math.min(qE,re))
      top.push({label:`Q${q} ${cur.getFullYear()}`, days:diffDays(s,e)+1})
      cur=new Date(cur.getFullYear(),cur.getMonth()+3,1)
    }
    let m=new Date(rs.getFullYear(),rs.getMonth(),1)
    while(m<=re) {
      const mE=new Date(m.getFullYear(),m.getMonth()+1,0)
      const s=new Date(Math.max(m,rs)), e=new Date(Math.min(mE,re))
      bot.push({label:m.toLocaleString('en-IN',{month:'short'}), days:diffDays(s,e)+1})
      m=new Date(m.getFullYear(),m.getMonth()+1,1)
    }
  } else if(interval==='month_week') {
    let m=new Date(rs.getFullYear(),rs.getMonth(),1)
    while(m<=re) {
      const mE=new Date(m.getFullYear(),m.getMonth()+1,0)
      const s=new Date(Math.max(m,rs)), e=new Date(Math.min(mE,re))
      top.push({label:m.toLocaleString('en-IN',{month:'short',year:'numeric'}), days:diffDays(s,e)+1})
      m=new Date(m.getFullYear(),m.getMonth()+1,1)
    }
    let w=startOfWeek(rs), wn=1
    while(w<=re) {
      const wE=addDays(w,6), s=new Date(Math.max(w,rs)), e=new Date(Math.min(wE,re))
      bot.push({label:`W${wn}`, days:diffDays(s,e)+1}); w=addDays(w,7); wn++
    }
  } else {
    let w=startOfWeek(rs), wn=1
    while(w<=re) {
      const wE=addDays(w,6), s=new Date(Math.max(w,rs)), e=new Date(Math.min(wE,re))
      top.push({label:`Week ${wn}`, days:diffDays(s,e)+1}); w=addDays(w,7); wn++
    }
    let d=new Date(rs)
    while(d<=re) {
      bot.push({label:d.toLocaleString('en-IN',{weekday:'narrow'})+d.getDate(), days:1})
      d=addDays(d,1)
    }
  }
  const totalDays=diffDays(rs,re)+1
  return { top, bot, totalDays }
}

function barPos(start, end, rs, totalDays) {
  if(!start||!end) return null
  const left=(diffDays(rs,new Date(start))/totalDays)*100
  const width=Math.max((diffDays(new Date(start),new Date(end))+1)/totalDays*100, 0.4)
  return { left:Math.max(0,left), width }
}

// ── Edit date modal ────────────────────────────────────────────────
function EditDateModal({ open, onClose, title, startDate, endDate, onSave }) {
  const [s, setS] = useState(startDate||'')
  const [e, setE] = useState(endDate||'')
  const [saving, setSaving] = useState(false)
  useEffect(()=>{ setS(startDate||''); setE(endDate||'') },[startDate,endDate,open])
  const dur = s&&e ? Math.ceil((new Date(e)-new Date(s))/86400000) : null
  async function handleSave() {
    if(!s||!e) return showToast('Pick both dates','error')
    if(new Date(e)<=new Date(s)) return showToast('End must be after start','error')
    setSaving(true)
    try { await onSave(s,e); onClose() }
    catch(err){ showToast(err.message,'error') }
    finally { setSaving(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title={`Edit dates — ${title}`}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wide block mb-1.5">Start</label>
            <input type="date" value={s} onChange={ev=>setS(ev.target.value)}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-white outline-none focus:border-gold-500"/>
          </div>
          <div>
            <label className="text-xs font-semibold text-zinc-400 uppercase tracking-wide block mb-1.5">End</label>
            <input type="date" value={e} onChange={ev=>setE(ev.target.value)}
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-white outline-none focus:border-gold-500"/>
          </div>
        </div>
        {dur>0 && <p className="text-xs text-gold-400"><i className="ti ti-clock mr-1"/>{dur} days</p>}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSave} disabled={saving}>{saving?'Saving…':'Save dates'}</Button>
        </div>
      </div>
    </Modal>
  )
}

// ── Relation connectors ────────────────────────────────────────────
// NOTE: SVG <path d="..."> commands only accept plain numeric coordinates —
// percentage units ("50%") are NOT valid inside path data (unlike on shape
// attributes like x/y/width). Earlier this built the path string with "%"
// suffixes, which made every path invalid and silently non-rendering.
// Fixed by converting each bar's left/width percentage into an actual
// pixel offset against the grid's pixel width before building the path.
function RelConnectors({ relations, rowMap, totalHeight, gridWidth }) {
  if(!relations.length) return null
  return (
    <svg className="absolute inset-0 pointer-events-none z-10 overflow-visible"
      style={{width:gridWidth,height:totalHeight}}>
      <defs>
        {Object.entries(REL_COLORS).map(([type,color])=>(
          <marker key={type} id={`arr-${type}`} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
            <path d="M0,0 L0,6 L6,3 z" fill={color} opacity="0.8"/>
          </marker>
        ))}
      </defs>
      {relations.map(r=>{
        const src=rowMap[r.from_task_id], dst=rowMap[r.to_task_id]
        if(!src?.pos||!dst?.pos) return null
        const color=REL_COLORS[r.relation_type]||'#888'
        let x1p,x2p
        if(r.relation_type==='FS'){x1p=src.pos.left+src.pos.width;x2p=dst.pos.left}
        else if(r.relation_type==='SS'){x1p=src.pos.left;x2p=dst.pos.left}
        else if(r.relation_type==='FF'){x1p=src.pos.left+src.pos.width;x2p=dst.pos.left+dst.pos.width}
        else{x1p=src.pos.left;x2p=dst.pos.left+dst.pos.width}
        // percent → px
        const x1=(x1p/100)*gridWidth, x2=(x2p/100)*gridWidth
        const mx=(x1+x2)/2
        return (
          <g key={r.id}>
            <path d={`M ${x1} ${src.y} C ${mx} ${src.y}, ${mx} ${dst.y}, ${x2} ${dst.y}`}
              stroke={color} strokeWidth="1.5" fill="none" strokeDasharray="5 3" opacity="0.75"
              markerEnd={`url(#arr-${r.relation_type})`}/>
            <text fontSize="8" fill={color} opacity="0.9" textAnchor="middle"
              x={mx} y={(src.y+dst.y)/2-5}>{r.relation_type}</text>
          </g>
        )
      })}
    </svg>
  )
}

function GridCells({ bot, totalDays, gridWidth }) {
  return (
    <div className="absolute inset-0 flex pointer-events-none">
      {bot.map((col,i)=>(
        <div key={i} className="border-r border-zinc-800/20 last:border-0 h-full flex-shrink-0"
          style={{width:(col.days/totalDays)*gridWidth}}/>
      ))}
    </div>
  )
}

function lightenHex(hex, amount=0.45) {
  const h=hex.replace('#','')
  const r=parseInt(h.slice(0,2),16), g=parseInt(h.slice(2,4),16), b=parseInt(h.slice(4,6),16)
  return `rgb(${Math.round(r+(255-r)*amount)},${Math.round(g+(255-g)*amount)},${Math.round(b+(255-b)*amount)})`
}

// ── Zoom controls ──────────────────────────────────────────────────
function ZoomControls({ zoomIdx, onZoomIn, onZoomOut, onReset }) {
  const atMin = zoomIdx === 0
  const atMax = zoomIdx === ZOOM_STEPS.length - 1
  const pct   = Math.round((zoomIdx / (ZOOM_STEPS.length - 1)) * 100)

  return (
    <div className="flex items-center gap-1.5 bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1">
      <button onClick={onZoomOut} disabled={atMin} title="Zoom out (Ctrl −)"
        className="w-6 h-6 flex items-center justify-center rounded text-zinc-400 hover:text-white hover:bg-zinc-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors">
        <i className="ti ti-zoom-out text-sm"/>
      </button>

      <div className="relative w-20 h-1.5 bg-zinc-700 rounded-full cursor-pointer"
        onClick={e => {
          const rect=e.currentTarget.getBoundingClientRect()
          const ratio=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width))
          const target=Math.round(ratio*(ZOOM_STEPS.length-1))
          const delta=target-zoomIdx
          if(delta>0) for(let i=0;i<delta;i++) onZoomIn()
          else if(delta<0) for(let i=0;i<-delta;i++) onZoomOut()
        }}>
        <div className="absolute inset-y-0 left-0 bg-gold-500 rounded-full transition-all duration-200"
          style={{width:`${pct}%`}}/>
        <div className="absolute top-1/2 -translate-y-1/2 w-3 h-3 bg-gold-500 rounded-full border-2 border-zinc-900 shadow transition-all duration-200"
          style={{left:`calc(${pct}% - 6px)`}}/>
      </div>

      <button onClick={onZoomIn} disabled={atMax} title="Zoom in (Ctrl +)"
        className="w-6 h-6 flex items-center justify-center rounded text-zinc-400 hover:text-white hover:bg-zinc-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors">
        <i className="ti ti-zoom-in text-sm"/>
      </button>

      <span className="text-[10px] text-zinc-400 ml-1 min-w-[36px] hidden sm:block font-mono">
        {ZOOM_LABELS[zoomIdx]}
      </span>

      {zoomIdx !== 0 && (
        <button onClick={onReset} title="Reset to fit all"
          className="text-[10px] text-zinc-600 hover:text-gold-400 transition-colors ml-0.5 hidden sm:block">
          <i className="ti ti-arrows-maximize text-xs"/>
        </button>
      )}
    </div>
  )
}

// ── Main Timeline ──────────────────────────────────────────────────
export default function Timeline() {
  const { currentProject, allProjectIds, isParentView, subProjects } = useProject()
  // project_id → sub-project color, used to tag same-named tasks across
  // sub-projects when viewing the combined parent timeline (see label col).
  const subColorMap = Object.fromEntries(subProjects.map(s=>[s.id,s.color]))
  const { tasks, loading, refetch } = useTasks()
  const { user }                    = useAuth()
  const [relations, setRelations]   = useState([])
  const [zoomIdx, setZoomIdx]       = useState(DEFAULT_ZOOM_IDX)
  const [interval, setInterval]     = useState('year_quarter')
  const [showInterval, setShowInt]  = useState(false)
  const [filterPhase, setFilter]    = useState('All')
  const [collapsed, setCollapsed]   = useState({})
  const [editTarget, setEditTarget] = useState(null)
  const [containerW, setContainerW] = useState(900)  // measured width of gantt area
  const scrollRef   = useRef(null)
  const containerRef = useRef(null)
  const autoScrolledRef = useRef(false) // ensures we jump to "today" only once, on first open

  // Measure container width on mount + resize.
  // Re-runs when loading/currentProject change because the gantt container
  // is hidden behind a spinner/empty-state until then — trying to attach
  // the ResizeObserver only once at mount missed it, leaving containerW
  // stuck at its placeholder guess forever.
  useEffect(() => {
    function measure() {
      if (containerRef.current) {
        setContainerW(containerRef.current.offsetWidth - LABEL_W)
      }
    }
    measure()
    if (!containerRef.current) return
    const ro = new ResizeObserver(measure)
    ro.observe(containerRef.current)
    return () => ro.disconnect()
  }, [loading, currentProject])

  const zoomIn  = () => setZoomIdx(i => Math.min(i + 1, ZOOM_STEPS.length - 1))
  const zoomOut = () => setZoomIdx(i => Math.max(i - 1, 0))
  const zoomReset = () => setZoomIdx(0)

  useEffect(() => {
    function onKey(e) {
      if (!e.ctrlKey && !e.metaKey) return
      if (e.key==='='||e.key==='+') { e.preventDefault(); zoomIn() }
      if (e.key==='-')              { e.preventDefault(); zoomOut() }
      if (e.key==='0')              { e.preventDefault(); zoomReset() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!allProjectIds.length) return
    // Fetch relations across all relevant project IDs
    Promise.all(allProjectIds.map(id => fetchRelations(id)))
      .then(results => setRelations(results.flat()))
      .catch(console.error)
  }, [allProjectIds.join(','), tasks.length])  // eslint-disable-line

  // ── Date range ────────────────────────────────────────────────────
  // Always show a full rolling 2-year window (Jan this year → Dec next year)
  // so the calendar grows as time passes and is always fully scrollable.
  // If any task dates fall outside that window, extend to include them.
  const now = new Date()
  const allDates = tasks.flatMap(t=>[
    t.start_date && new Date(t.start_date),
    t.due_date   && new Date(t.due_date),
    ...(t.checklist_items||[]).flatMap(c=>[
      c.start_date && new Date(c.start_date),
      c.end_date   && new Date(c.end_date),
    ])
  ]).filter(Boolean)

  // Base window: Jan 1 this year → Dec 31 next year (always a full 2-year span)
  const baseStart = new Date(now.getFullYear(), 0, 1)
  const baseEnd   = new Date(now.getFullYear() + 1, 11, 31)

  // Extend if tasks go beyond the base window
  const rs = allDates.length
    ? new Date(Math.min(baseStart, ...allDates))
    : baseStart
  const re = allDates.length
    ? new Date(Math.max(baseEnd, ...allDates))
    : baseEnd

  // At 1× zoom the full span fits the container — today is always visible in frame

  const { top, bot, totalDays } = buildColumns(interval, rs, re)

  // gridWidth: at zoom 0 it fills the container; each zoom step multiplies that.
  // But it is never allowed to shrink columns below a readable minimum —
  // otherwise header labels overlap/crowd each other on fine intervals
  // (e.g. Week / Day) or wide date ranges. When the minimum floor is bigger
  // than the zoomed width, the grid simply grows and becomes scrollable.
  const baseWidth = Math.max(containerW, 400)
  const zoomedWidth = baseWidth * ZOOM_STEPS[zoomIdx]

  const minPx = MIN_COL_PX[interval]
  const nominal = NOMINAL_DAYS[interval]
  // Use a representative (non-edge) column's day-count so the one-off
  // partial first/last column doesn't distort the whole-grid estimate.
  const typicalDays = cols => cols.length > 2 ? (cols[Math.floor(cols.length/2)].days || 1) : (cols[0]?.days || 1)
  const minGridForTop = (minPx.top / (nominal.top || typicalDays(top))) * totalDays
  const minGridForBot = (minPx.bot / (nominal.bot || typicalDays(bot))) * totalDays
  const minGridWidth  = Math.max(minGridForTop, minGridForBot)

  const gridWidth  = Math.max(zoomedWidth, minGridWidth)
  const isExpanded = gridWidth > zoomedWidth + 1 // min-width floor kicked in

  const today    = new Date()
  const todayPct = diffDays(rs,today)>=0 ? (diffDays(rs,today)/totalDays)*100 : -1

  // Open the timeline scrolled to the current month, with the red "today"
  // line visible — instead of always starting at the left edge of the
  // 2-year window. Runs once, as soon as the scroll container has a real
  // (non-zero) layout width and the tasks have finished loading.
  useEffect(() => {
    if (autoScrolledRef.current) return
    if (loading || !currentProject) return
    if (!scrollRef.current || todayPct < 0) return
    const el = scrollRef.current
    const visibleW = el.clientWidth
    if (!visibleW) return // not laid out yet — effect re-fires on next dep change
    const monthStart   = new Date(now.getFullYear(), now.getMonth(), 1)
    const monthStartPct = diffDays(rs, monthStart) / totalDays
    const monthStartPx  = Math.max(0, monthStartPct) * gridWidth
    // Anchor the current month a little in from the left edge (rather than
    // dead-center) so there's context before it, while the today-line —
    // which sits later within the month — stays comfortably in frame.
    const target = Math.max(0, Math.min(gridWidth - visibleW, monthStartPx - visibleW * 0.15))
    el.scrollLeft = target
    autoScrolledRef.current = true
  }, [loading, currentProject, containerW, gridWidth, todayPct, totalDays])

  // ── Filtered tasks + grouped ──────────────────────────────────
  const PHASES  = ['All','Structural','Design','Finishing','MEP','Envelope','Admin']
  const visible = filterPhase==='All' ? tasks : tasks.filter(t=>t.phase===filterPhase)
  const grouped = {}
  visible.forEach(t=>{ if(!grouped[t.phase]) grouped[t.phase]=[]; grouped[t.phase].push(t) })

  // ── Row map for connectors ────────────────────────────────────
  const rowMap={}
  let yOff=0
  Object.entries(grouped).forEach(([,pts])=>{
    yOff+=PHASE_H
    pts.forEach(task=>{
      const pos=barPos(task.start_date,task.due_date,rs,totalDays)
      rowMap[task.id]={y:yOff+ROW_H/2, pos}
      yOff+=ROW_H
      if(!collapsed[task.id]) yOff+=(task.checklist_items||[]).length*SUB_H
    })
  })
  const totalHeight=yOff

  // ── Save handlers ─────────────────────────────────────────────
  async function saveTaskDates(start,end) {
    await updateTask(editTarget.id,{start_date:start,due_date:end,
      gantt_start:new Date(start).getMonth(),gantt_end:new Date(end).getMonth()
    }, editTarget.project_id || currentProject.id, user.id)
    showToast('✓ Task dates updated','success'); refetch()
  }
  async function saveSubDates(start,end) {
    await supabase.from('checklist_items').update({start_date:start,end_date:end}).eq('id',editTarget.id)
    showToast('✓ Subtask dates updated','success'); refetch()
  }

  if (!currentProject) return <div className="p-6"><Empty icon="timeline" title="Select a project"/></div>
  if (loading)         return <div className="p-6"><Spinner/></div>

  return (
    <div className="p-3 sm:p-5 flex flex-col" style={{height:'calc(100vh - 52px)'}}>

      {/* Toolbar */}
      <div className="flex items-center justify-between mb-3 flex-shrink-0 gap-2 flex-wrap">
        <div>
          <div>
            <h2 className="font-display text-sm sm:text-base font-medium text-white">Timeline — {currentProject.name}</h2>
            {isParentView && (
              <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                {subProjects.map(s=>(
                  <span key={s.id} className="text-[10px] font-semibold px-2 py-0.5 rounded-full border border-zinc-700 bg-zinc-800 text-zinc-400 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full inline-block" style={{background:s.color}}/>{s.name}
                  </span>
                ))}
              </div>
            )}
          </div>
          <p className="text-[10px] text-zinc-600 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block animate-pulse"/>
            {isExpanded
              ? `${INTERVALS.find(i=>i.id===interval)?.label} view · widened for readability · scroll horizontally to navigate`
              : (zoomIdx === 0
                  ? `Full year view ${now.getFullYear()}–${now.getFullYear()+1} · scroll to see all months · zoom in for detail`
                  : `${ZOOM_LABELS[zoomIdx]} zoom — scroll horizontally to navigate`)}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {/* Interval picker */}
          <div className="relative">
            <button onClick={()=>setShowInt(v=>!v)}
              className="flex items-center gap-1.5 text-xs text-zinc-300 bg-zinc-800 border border-zinc-700 hover:border-zinc-500 rounded-lg px-3 py-1.5 transition-colors">
              <i className="ti ti-calendar-stats text-gold-500 text-xs"/>
              <span className="hidden sm:inline">{INTERVALS.find(i=>i.id===interval)?.label}</span>
              <i className="ti ti-chevron-down text-xs"/>
            </button>
            {showInterval && (
              <div className="absolute right-0 top-full mt-1 bg-zinc-800 border border-zinc-700 rounded-xl overflow-hidden z-30 shadow-xl min-w-[160px]">
                {INTERVALS.map(opt=>(
                  <button key={opt.id} onClick={()=>{setInterval(opt.id);setShowInt(false)}}
                    className={`w-full text-left px-3 py-2 text-xs transition-colors ${interval===opt.id?'bg-gold-500/10 text-gold-400':'text-zinc-300 hover:bg-zinc-700'}`}>
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="w-px h-5 bg-zinc-800 hidden sm:block"/>
          <ZoomControls zoomIdx={zoomIdx} onZoomIn={zoomIn} onZoomOut={zoomOut} onReset={zoomReset}/>
          <div className="w-px h-5 bg-zinc-800 hidden sm:block"/>
          <div className="flex items-center gap-1.5 text-[10px] text-zinc-500">
            <div className="w-3 h-px bg-red-500"/>Today
          </div>
        </div>
      </div>

      {/* Phase filter */}
      <div className="flex flex-wrap gap-1.5 mb-2 flex-shrink-0">
        {PHASES.filter(ph=>ph==='All'||tasks.some(t=>t.phase===ph)).map(ph=>(
          <button key={ph} onClick={()=>setFilter(ph)}
            className={`text-[10px] font-semibold px-2.5 py-1 rounded-full border transition-all ${filterPhase===ph?'border-transparent text-black':'border-zinc-700 text-zinc-400 hover:border-zinc-500'}`}
            style={filterPhase===ph?{background:ph==='All'?'#c17f24':(PHASE_COLORS[ph]||'#c17f24')}:{}}>
            {ph}
          </button>
        ))}
      </div>

      {/* Gantt */}
      <div className="flex-1 overflow-hidden border border-zinc-800 rounded-xl bg-zinc-900/50 flex flex-col min-h-0"
        ref={containerRef}>
        <div className="flex flex-1 overflow-hidden min-h-0">

          {/* ── Fixed label column ── */}
          <div className="flex-shrink-0 border-r border-zinc-800 flex flex-col" style={{width:LABEL_W}}>
            <div className="border-b border-zinc-800 bg-zinc-800/50 flex-shrink-0" style={{height:52}}/>
            <div className="overflow-y-auto flex-1 overflow-x-hidden" id="gantt-label-col"
              onScroll={e=>{ if(scrollRef.current) scrollRef.current.scrollTop=e.target.scrollTop }}>
              {Object.entries(grouped).map(([phase,pts])=>(
                <div key={phase}>
                  <div className="flex items-center gap-2 px-3 bg-zinc-800/30 border-b border-zinc-800/50" style={{height:PHASE_H}}>
                    <div className="w-2 h-2 rounded-full flex-shrink-0" style={{background:PHASE_COLORS[phase]||'#c17f24'}}/>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 truncate">{phase}</span>
                  </div>
                  {pts.map(task=>{
                    const subs=task.checklist_items||[]
                    const pct=subs.length?Math.round(subs.filter(c=>c.is_done).length/subs.length*100):0
                    return (
                      <div key={task.id}>
                        <div className="border-b border-zinc-800/40 px-2 flex items-center gap-1.5 hover:bg-zinc-800/20 transition-colors" style={{height:ROW_H}}>
                          {subs.length>0 ? (
                            <button onClick={()=>setCollapsed(c=>({...c,[task.id]:!c[task.id]}))}
                              className="text-zinc-600 hover:text-gold-400 transition-colors flex-shrink-0 w-4">
                              <i className={`ti ti-chevron-${collapsed[task.id]?'right':'down'} text-[10px]`}/>
                            </button>
                          ) : <div className="w-4 flex-shrink-0"/>}
                          <div className="flex-1 min-w-0">
                            <p className="text-[11px] font-medium text-zinc-200 flex items-start gap-1.5" title={task.title}>
                              {isParentView && task._subProjectName && (
                                <span className="w-1.5 h-1.5 rounded-full flex-shrink-0 mt-1" style={{background:subColorMap[task.project_id]||'#71717a'}}/>
                              )}
                              <span className="line-clamp-2 break-words leading-tight">
                                {task.title}
                                {isParentView && task._subProjectName && (
                                  <span className="text-zinc-500 font-normal"> ({task._subProjectName})</span>
                                )}
                              </span>
                            </p>
                            {subs.length>0 && (
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <div className="flex-1 bg-zinc-800 rounded-full h-1 max-w-[60px]">
                                  <div className="bg-gold-500 h-1 rounded-full" style={{width:`${pct}%`}}/>
                                </div>
                                <span className="text-[9px] text-zinc-600">{pct}%</span>
                              </div>
                            )}
                          </div>
                        </div>
                        {!collapsed[task.id] && subs.map(sub=>(
                          <div key={sub.id} className="border-b border-zinc-800/30 flex items-center gap-1.5 hover:bg-zinc-800/10 transition-colors"
                            style={{height:SUB_H,paddingLeft:20,paddingRight:8}}>
                            <i className="ti ti-corner-down-right text-zinc-700 text-[10px] flex-shrink-0"/>
                            <div className="flex-1 min-w-0">
                              <span className={`text-[10px] truncate block ${sub.is_done?'line-through text-zinc-600':'text-zinc-400'}`}>{sub.title}</span>
                            </div>
                            {sub.is_done && <i className="ti ti-circle-check-filled text-green-500 text-[10px] flex-shrink-0"/>}
                            {!sub.start_date && <i className="ti ti-calendar-off text-zinc-800 text-[9px] flex-shrink-0" title="No dates set"/>}
                          </div>
                        ))}
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* ── Scrollable gantt area ── */}
          <div className="flex-1 overflow-auto" ref={scrollRef}
            onScroll={e=>{
              const lc=document.getElementById('gantt-label-col')
              if(lc) lc.scrollTop=e.target.scrollTop
            }}>
            <div style={{width:gridWidth, minWidth:'100%'}}>

              {/* Sticky double header */}
              <div className="sticky top-0 z-20 bg-zinc-900 border-b border-zinc-800" style={{height:52}}>
                <div className="flex bg-zinc-800/60 border-b border-zinc-800/50" style={{height:26}}>
                  {top.map((col,i)=>{
                    const w = (col.days/totalDays)*gridWidth
                    return (
                      <div key={i} className="border-r border-zinc-700/30 last:border-0 text-center text-[10px] font-bold text-zinc-400 uppercase tracking-wider overflow-hidden flex items-center justify-center flex-shrink-0 whitespace-nowrap"
                        style={{width:w}}>
                        {w >= LABEL_HIDE_PX.top && <span className="truncate px-0.5">{col.label}</span>}
                      </div>
                    )
                  })}
                </div>
                <div className="flex" style={{height:26}}>
                  {bot.map((col,i)=>{
                    const w = (col.days/totalDays)*gridWidth
                    return (
                      <div key={i} className="border-r border-zinc-800/30 last:border-0 text-center text-[9px] text-zinc-600 font-medium overflow-hidden flex items-center justify-center flex-shrink-0 whitespace-nowrap"
                        style={{width:w}}>
                        {w >= LABEL_HIDE_PX.bot && <span className="truncate px-0.5">{col.label}</span>}
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Task rows */}
              <div className="relative isolate" style={{height:totalHeight}}>
                {todayPct>=0&&todayPct<=100 && (
                  <div className="absolute top-0 bottom-0 w-px bg-red-500/60 z-20 pointer-events-none"
                    style={{left:`${todayPct}%`}}>
                    <div className="w-2 h-2 rounded-full bg-red-500 -ml-[3px]"/>
                  </div>
                )}

                <RelConnectors relations={relations} rowMap={rowMap} totalHeight={totalHeight} gridWidth={gridWidth}/>

                {(()=>{
                  const els=[]; let y=0
                  Object.entries(grouped).forEach(([phase,pts])=>{
                    els.push(
                      <div key={`ph-${phase}`} className="absolute left-0 right-0 border-b border-zinc-800/40 bg-zinc-800/20 flex"
                        style={{top:y,height:PHASE_H}}>
                        <GridCells bot={bot} totalDays={totalDays} gridWidth={gridWidth}/>
                      </div>
                    )
                    y+=PHASE_H

                    pts.forEach(task=>{
                      const pos   =barPos(task.start_date,task.due_date,rs,totalDays)
                      const subs  =task.checklist_items||[]
                      const pct   =subs.length?Math.round(subs.filter(c=>c.is_done).length/subs.length*100):0
                      const color =PHASE_COLORS[task.phase]||'#c17f24'
                      const done  =task.status==='complete'
                      const taskY =y

                      els.push(
                        <div key={`tr-${task.id}`} className="absolute left-0 right-0 border-b border-zinc-800/30 hover:bg-zinc-800/10 transition-colors"
                          style={{top:taskY,height:ROW_H}}>
                          <GridCells bot={bot} totalDays={totalDays} gridWidth={gridWidth}/>
                          {pos ? (
                            <button onClick={()=>setEditTarget({type:'task',id:task.id,title:task.title,start:task.start_date,end:task.due_date})}
                              title={`${task.title}${isParentView&&task._subProjectName?` — ${task._subProjectName}`:''}`}
                              className="absolute top-1/2 -translate-y-1/2 rounded-md overflow-hidden z-10 hover:brightness-110 transition-all cursor-pointer group flex items-center"
                              style={{left:`${pos.left}%`,width:`${pos.width}%`,height:22,
                                background:done?DONE_COLOR:color,opacity:1,
                                border:`1px solid ${done?DONE_BORDER:color}`,minWidth:6}}>
                              {pct>0&&!done&&<div className="absolute inset-y-0 left-0 bg-black/25" style={{width:`${pct}%`}}/>}
                              <span className={`relative z-10 text-[9px] font-bold px-1 whitespace-nowrap overflow-hidden ${done?'text-white/90':'text-black/70'}`}>
                                {task.title}{isParentView&&task._subProjectName?` (${task._subProjectName})`:''}
                              </span>
                              <i className={`ti ti-pencil text-[9px] absolute right-1 opacity-0 group-hover:opacity-100 ${done?'text-white/50':'text-black/40'}`}/>
                            </button>
                          ):(
                            <button onClick={()=>setEditTarget({type:'task',id:task.id,title:task.title,start:'',end:''})}
                              className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-zinc-700 hover:text-gold-400 transition-colors italic flex items-center gap-1">
                              <i className="ti ti-calendar-plus text-[10px]"/>Set dates
                            </button>
                          )}
                        </div>
                      )
                      y+=ROW_H

                      if(!collapsed[task.id]) {
                        subs.forEach(sub=>{
                          const sPos=barPos(sub.start_date,sub.end_date,rs,totalDays)
                          const subColor=done?'#52525b':lightenHex(color,0.4)
                          const subBorderColor=done?'#71717a':lightenHex(color,0.2)
                          els.push(
                            <div key={`sub-${sub.id}`} className="absolute left-0 right-0 border-b border-zinc-800/20 hover:bg-zinc-800/5 transition-colors"
                              style={{top:y,height:SUB_H}}>
                              <GridCells bot={bot} totalDays={totalDays} gridWidth={gridWidth}/>
                              {sPos ? (
                                <button onClick={()=>setEditTarget({type:'sub',id:sub.id,title:sub.title,start:sub.start_date,end:sub.end_date})}
                                  className="absolute top-1/2 -translate-y-1/2 rounded overflow-hidden z-10 hover:brightness-110 transition-all cursor-pointer group"
                                  style={{left:`${sPos.left}%`,width:`${sPos.width}%`,height:14,
                                    background:sub.is_done?'#15803d':subColor,
                                    border:`1px solid ${sub.is_done?'#16a34a':subBorderColor}`,
                                    minWidth:4}}>
                                  <i className="ti ti-pencil text-[8px] text-black/30 absolute right-0.5 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100"/>
                                </button>
                              ):(
                                <button onClick={()=>setEditTarget({type:'sub',id:sub.id,title:sub.title,start:'',end:''})}
                                  className="absolute left-8 top-1/2 -translate-y-1/2 text-[9px] text-zinc-700 hover:text-gold-400 transition-colors italic flex items-center gap-1">
                                  <i className="ti ti-calendar-plus text-[9px]"/>Set dates
                                </button>
                              )}
                            </div>
                          )
                          y+=SUB_H
                        })
                      }
                    })
                  })
                  return els
                })()}
              </div>
            </div>
          </div>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-3 px-4 py-2 border-t border-zinc-800 flex-shrink-0 flex-wrap">
          {Object.entries(PHASE_COLORS).map(([phase,color])=>
            tasks.some(t=>t.phase===phase)&&(
              <div key={phase} className="flex items-center gap-1.5 text-[10px] text-zinc-500">
                <div className="w-3 h-2 rounded-sm" style={{background:color}}/>{phase}
              </div>
            )
          )}
          {relations.length>0 && (
            <div className="flex items-center gap-2.5 flex-wrap border-l border-zinc-800 pl-3">
              {Object.entries(REL_COLORS).map(([type,color])=>(
                <div key={type} className="flex items-center gap-1 text-[10px] text-zinc-500" title={REL_LABELS[type]}>
                  <svg width="14" height="6"><line x1="0" y1="3" x2="14" y2="3" stroke={color} strokeWidth="1.5" strokeDasharray="3 2"/></svg>
                  {type}
                </div>
              ))}
            </div>
          )}
          <div className="text-[10px] text-zinc-600 ml-auto">Click bar to edit dates · Ctrl +/− to zoom · Ctrl 0 to fit</div>
        </div>
      </div>

      {editTarget && (
        <EditDateModal
          open={!!editTarget}
          onClose={()=>setEditTarget(null)}
          title={editTarget.title}
          startDate={editTarget.start}
          endDate={editTarget.end}
          onSave={editTarget.type==='task' ? saveTaskDates : saveSubDates}
        />
      )}
    </div>
  )
}
