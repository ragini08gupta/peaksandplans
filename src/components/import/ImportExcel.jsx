import { useState, useRef } from 'react'
import * as XLSX from 'xlsx'
import { Modal, Button, showToast } from '../ui'
import { useAuth } from '../../context/AuthContext'
import { useProject } from '../../context/ProjectContext'
import { createTask } from '../../hooks/useSupabase'
import { useTasks } from '../../context/TasksContext'

// ── Column definitions ─────────────────────────────────────────────
const REQUIRED_COLS  = ['Task Name', 'Start Date', 'End Date']
const OPTIONAL_COLS  = ['Phase', 'Priority', 'Status', 'Assignee', 'Cost Estimate', 'Vendor', 'Subtasks']
const ALL_COLS       = [...REQUIRED_COLS, ...OPTIONAL_COLS]

const VALID_PHASES    = ['Structural','Design','Finishing','MEP','Envelope','Admin']
const VALID_PRIORITY  = ['High','Medium','Low']
const VALID_STATUS    = ['todo','inprogress','blocked','complete']

function parseExcelDate(val) {
  if (!val) return ''
  if (typeof val === 'number') {
    // Excel serial date → JS Date
    const d = new Date(Math.round((val - 25569) * 86400 * 1000))
    return d.toISOString().split('T')[0]
  }
  if (typeof val === 'string') {
    // Accept DD/MM/YYYY, MM/DD/YYYY, YYYY-MM-DD
    const iso = val.trim()
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso
    const parts = iso.split(/[/\-.]/)
    if (parts.length === 3) {
      const [a, b, c] = parts
      if (c.length === 4) return `${c}-${b.padStart(2,'0')}-${a.padStart(2,'0')}` // DD/MM/YYYY
      return `${a}-${b.padStart(2,'0')}-${c.padStart(2,'0')}` // YYYY-MM-DD
    }
  }
  return ''
}

function validateRow(row, i) {
  const errors = []
  if (!row['Task Name']?.toString().trim()) errors.push(`Row ${i+2}: Task Name is required`)
  const start = parseExcelDate(row['Start Date'])
  const end   = parseExcelDate(row['End Date'])
  if (!start) errors.push(`Row ${i+2}: Invalid Start Date — use YYYY-MM-DD or DD/MM/YYYY`)
  if (!end)   errors.push(`Row ${i+2}: Invalid End Date — use YYYY-MM-DD or DD/MM/YYYY`)
  if (start && end && new Date(end) <= new Date(start)) errors.push(`Row ${i+2}: End Date must be after Start Date`)
  if (row['Phase'] && !VALID_PHASES.includes(row['Phase'])) errors.push(`Row ${i+2}: Phase must be one of: ${VALID_PHASES.join(', ')}`)
  if (row['Priority'] && !VALID_PRIORITY.includes(row['Priority'])) errors.push(`Row ${i+2}: Priority must be High, Medium or Low`)
  return errors
}

// ── Download blank template ────────────────────────────────────────
function downloadTemplate(projectName = 'MyProject') {
  const sample = [
    {
      'Task Name': 'Foundation Work',
      'Start Date': '2026-07-01',
      'End Date': '2026-07-31',
      'Phase': 'Structural',
      'Priority': 'High',
      'Status': 'todo',
      'Assignee': '',
      'Cost Estimate': '₹12L',
      'Vendor': 'ABC Contractors',
      'Subtasks': 'Excavation, Concrete pour, Cure 28 days',
    },
    {
      'Task Name': 'Electrical Rough-in',
      'Start Date': '2026-08-01',
      'End Date': '2026-08-20',
      'Phase': 'MEP',
      'Priority': 'Medium',
      'Status': 'todo',
      'Assignee': '',
      'Cost Estimate': '₹4.5L',
      'Vendor': 'XYZ Electric',
      'Subtasks': 'Conduit laying, Wiring',
    },
  ]
  const ws = XLSX.utils.json_to_sheet(sample, { header: ALL_COLS })
  // Style header row (bold isn't supported in base SheetJS but we set column widths)
  ws['!cols'] = [
    {wch:30},{wch:14},{wch:14},{wch:14},{wch:10},{wch:12},
    {wch:20},{wch:14},{wch:20},{wch:40},
  ]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Tasks')
  XLSX.writeFile(wb, `peaks-import-template-${projectName.replace(/\s+/g,'_')}.xlsx`)
}

// ── Export current tasks ───────────────────────────────────────────
export function exportTasksToExcel(tasks, projectName = 'Project') {
  if (!tasks.length) return showToast('No tasks to export', 'error')
  const rows = tasks.map(t => ({
    'Task Name':     t.title,
    'Start Date':    t.start_date || '',
    'End Date':      t.due_date || '',
    'Phase':         t.phase || '',
    'Priority':      t.priority || '',
    'Status':        t.status || '',
    'Assignee':      t.assignee?.full_name || '',
    'Cost Estimate': t.cost_estimate || '',
    'Vendor':        t.vendor || '',
    'Subtasks':      (t.checklist_items || []).map(c => c.title).join(', '),
  }))
  const ws = XLSX.utils.json_to_sheet(rows, { header: ALL_COLS })
  ws['!cols'] = [
    {wch:30},{wch:14},{wch:14},{wch:14},{wch:10},{wch:12},
    {wch:20},{wch:14},{wch:20},{wch:40},
  ]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Tasks')
  XLSX.writeFile(wb, `${projectName.replace(/\s+/g,'_')}-tasks-${new Date().toISOString().split('T')[0]}.xlsx`)
  showToast(`✓ Exported ${rows.length} tasks`, 'success')
}

// ── Import Modal ───────────────────────────────────────────────────
export default function ImportExcelModal({ open, onClose, refetch }) {
  const { user }           = useAuth()
  const { currentProject } = useProject()
  const fileRef            = useRef()

  const [step, setStep]       = useState('upload')   // upload | preview | importing | done
  const [parsed, setParsed]   = useState([])
  const [errors, setErrors]   = useState([])
  const [progress, setProgress] = useState(0)
  const [fileName, setFileName] = useState('')

  function reset() {
    setStep('upload'); setParsed([]); setErrors([]); setProgress(0); setFileName('')
  }

  function handleClose() { reset(); onClose() }

  function handleFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setFileName(file.name)
    const reader = new FileReader()
    reader.onload = ev => {
      try {
        const wb   = XLSX.read(ev.target.result, { type: 'array', cellDates: false })
        const ws   = wb.Sheets[wb.SheetNames[0]]
        const rows = XLSX.utils.sheet_to_json(ws, { defval: '' })

        if (!rows.length) return showToast('Sheet is empty', 'error')

        // Check required columns exist
        const firstRow = rows[0]
        const missing  = REQUIRED_COLS.filter(c => !(c in firstRow))
        if (missing.length) {
          return showToast(`Missing columns: ${missing.join(', ')}. Download the template.`, 'error')
        }

        // Validate all rows
        const allErrors = rows.flatMap((r, i) => validateRow(r, i))
        setErrors(allErrors)
        setParsed(rows)
        setStep('preview')
      } catch (err) {
        showToast('Could not read file — make sure it is a valid .xlsx or .csv', 'error')
      }
    }
    reader.readAsArrayBuffer(file)
  }

  async function handleImport() {
    if (!currentProject) return showToast('No project selected', 'error')
    const validRows = parsed.filter((r, i) => validateRow(r, i).length === 0)
    setStep('importing')
    let done = 0

    for (const row of validRows) {
      try {
        const start = parseExcelDate(row['Start Date'])
        const end   = parseExcelDate(row['End Date'])
        const subtasks = row['Subtasks']
          ? String(row['Subtasks']).split(',').map(s => s.trim()).filter(Boolean)
          : []

        await createTask({
          project_id:    currentProject.id,
          title:         String(row['Task Name']).trim(),
          phase:         VALID_PHASES.includes(row['Phase']) ? row['Phase'] : 'Structural',
          priority:      VALID_PRIORITY.includes(row['Priority']) ? row['Priority'] : 'Medium',
          status:        VALID_STATUS.includes(row['Status']) ? row['Status'] : 'todo',
          start_date:    start || null,
          due_date:      end   || null,
          gantt_start:   start ? new Date(start).getMonth() : 0,
          gantt_end:     end   ? new Date(end).getMonth()   : 2,
          cost_estimate: row['Cost Estimate'] || '',
          vendor:        row['Vendor'] || '',
          position:      0,
        }, subtasks, user.id)

        done++
        setProgress(Math.round((done / validRows.length) * 100))
      } catch (err) {
        console.error('Import row failed:', err.message)
      }
    }

    setStep('done')
    refetch()
    showToast(`✓ Imported ${done} tasks into ${currentProject.name}`, 'success')
  }

  const validCount   = parsed.filter((r, i) => validateRow(r, i).length === 0).length
  const invalidCount = parsed.length - validCount

  return (
    <Modal open={open} onClose={handleClose} title="Import / Export tasks">
      <div className="space-y-4">

        {/* ── Upload step ── */}
        {step === 'upload' && (
          <>
            <p className="text-sm text-zinc-400">Import tasks from an Excel (.xlsx) or CSV file, or export current tasks.</p>

            {/* Template download */}
            <div className="bg-zinc-800/60 border border-zinc-700 rounded-xl p-3 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-white">Step 1 — Download template</p>
                <p className="text-[11px] text-zinc-500 mt-0.5">Fill in the template with the correct column names</p>
              </div>
              <button onClick={() => downloadTemplate(currentProject?.name)}
                className="flex items-center gap-1.5 text-xs text-gold-400 hover:text-gold-300 border border-gold-500/30 rounded-lg px-3 py-1.5 transition-colors whitespace-nowrap">
                <i className="ti ti-download text-xs"/> Template
              </button>
            </div>

            {/* File drop zone */}
            <div
              onClick={() => fileRef.current?.click()}
              className="border-2 border-dashed border-zinc-700 hover:border-gold-500/50 rounded-xl p-8 text-center cursor-pointer transition-colors group">
              <i className="ti ti-file-spreadsheet text-3xl text-zinc-600 group-hover:text-gold-500 transition-colors block mb-2"/>
              <p className="text-sm text-zinc-400">Click to select file</p>
              <p className="text-[11px] text-zinc-600 mt-1">.xlsx or .csv accepted</p>
              <input ref={fileRef} type="file" accept=".xlsx,.csv,.xls" className="hidden" onChange={handleFile}/>
            </div>

            {/* Column reference */}
            <div className="bg-zinc-800/40 rounded-xl p-3">
              <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wide mb-2">Required columns</p>
              <div className="flex flex-wrap gap-1.5">
                {REQUIRED_COLS.map(c => (
                  <span key={c} className="text-[10px] bg-gold-500/10 text-gold-400 border border-gold-500/20 rounded px-2 py-0.5">{c}</span>
                ))}
                {OPTIONAL_COLS.map(c => (
                  <span key={c} className="text-[10px] bg-zinc-800 text-zinc-500 border border-zinc-700 rounded px-2 py-0.5">{c}</span>
                ))}
              </div>
              <p className="text-[10px] text-zinc-600 mt-2">Date format: YYYY-MM-DD or DD/MM/YYYY · Phase: {VALID_PHASES.join(', ')}</p>
            </div>

            {/* Export current */}
            {currentProject && (
              <div className="border-t border-zinc-800 pt-3">
                <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wide mb-2">Export</p>
                <ExportButton projectName={currentProject.name}/>
              </div>
            )}
          </>
        )}

        {/* ── Preview step ── */}
        {step === 'preview' && (
          <>
            <div className="flex items-center gap-3">
              <i className="ti ti-file-check text-green-400 text-xl"/>
              <div>
                <p className="text-sm font-semibold text-white">{fileName}</p>
                <p className="text-xs text-zinc-500">{parsed.length} rows · <span className="text-green-400">{validCount} valid</span>{invalidCount > 0 && <span className="text-red-400"> · {invalidCount} invalid</span>}</p>
              </div>
            </div>

            {/* Validation errors */}
            {errors.length > 0 && (
              <div className="bg-red-950/30 border border-red-900/50 rounded-xl p-3 max-h-32 overflow-y-auto">
                <p className="text-[10px] font-bold text-red-400 uppercase tracking-wide mb-1.5">Validation issues (these rows will be skipped)</p>
                {errors.map((e, i) => (
                  <p key={i} className="text-[11px] text-red-300">{e}</p>
                ))}
              </div>
            )}

            {/* Preview table */}
            <div className="border border-zinc-800 rounded-xl overflow-auto max-h-48">
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="bg-zinc-800/80 border-b border-zinc-700">
                    {['Task Name','Start Date','End Date','Phase','Priority'].map(h => (
                      <th key={h} className="text-left px-2 py-1.5 text-zinc-400 font-semibold whitespace-nowrap">{h}</th>
                    ))}
                    <th className="text-left px-2 py-1.5 text-zinc-400 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {parsed.map((r, i) => {
                    const rowErrors = validateRow(r, i)
                    return (
                      <tr key={i} className={`border-b border-zinc-800/50 ${rowErrors.length ? 'opacity-40' : ''}`}>
                        <td className="px-2 py-1 text-zinc-200 max-w-[140px] truncate">{r['Task Name']}</td>
                        <td className="px-2 py-1 text-zinc-400">{parseExcelDate(r['Start Date'])}</td>
                        <td className="px-2 py-1 text-zinc-400">{parseExcelDate(r['End Date'])}</td>
                        <td className="px-2 py-1 text-zinc-400">{r['Phase']}</td>
                        <td className="px-2 py-1 text-zinc-400">{r['Priority']}</td>
                        <td className="px-2 py-1">
                          {rowErrors.length
                            ? <span className="text-red-400 text-[9px]">⚠ skip</span>
                            : <span className="text-green-400 text-[9px]">✓ ok</span>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between items-center pt-1">
              <Button onClick={reset}>← Back</Button>
              <div className="flex gap-2">
                <Button onClick={handleClose}>Cancel</Button>
                <Button variant="primary" onClick={handleImport} disabled={validCount === 0}>
                  Import {validCount} tasks →
                </Button>
              </div>
            </div>
          </>
        )}

        {/* ── Importing progress ── */}
        {step === 'importing' && (
          <div className="py-8 text-center space-y-4">
            <i className="ti ti-loader-2 animate-spin text-3xl text-gold-500 block"/>
            <p className="text-sm text-zinc-300">Importing tasks…</p>
            <div className="w-full bg-zinc-800 rounded-full h-2">
              <div className="bg-gold-500 h-2 rounded-full transition-all" style={{width:`${progress}%`}}/>
            </div>
            <p className="text-xs text-zinc-500">{progress}%</p>
          </div>
        )}

        {/* ── Done ── */}
        {step === 'done' && (
          <div className="py-8 text-center space-y-3">
            <i className="ti ti-circle-check text-4xl text-green-400 block"/>
            <p className="text-sm font-semibold text-white">Import complete</p>
            <p className="text-xs text-zinc-400">Tasks are now visible in the Board and Timeline.</p>
            <Button variant="primary" onClick={handleClose}>Done</Button>
          </div>
        )}
      </div>
    </Modal>
  )
}

// ── Export button (used inside modal and Topbar) ───────────────────
function ExportButton({ projectName }) {
  const { tasks } = useTasks()
  return (
    <button onClick={() => exportTasksToExcel(tasks, projectName)}
      className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white border border-zinc-700 hover:border-zinc-500 rounded-lg px-3 py-1.5 transition-colors">
      <i className="ti ti-table-export text-xs"/> Export current tasks (.xlsx)
    </button>
  )
}
