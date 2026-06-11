// ── Button ─────────────────────────────────────────────────────────
export function Button({ children, variant='default', size='md', className='', disabled, onClick, type='button' }) {
  const base = 'inline-flex items-center gap-1.5 font-sans font-medium rounded-lg border transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed select-none'
  const v = {
    default: 'bg-zinc-800 border-zinc-700 text-white hover:bg-zinc-700',
    primary: 'bg-gold-500 border-gold-500 text-black hover:bg-gold-400',
    danger:  'bg-red-900 border-red-800 text-red-200 hover:bg-red-800',
    ghost:   'bg-transparent border-transparent text-zinc-400 hover:text-white hover:bg-zinc-800',
  }
  const s = { sm:'px-2.5 py-1.5 text-xs', md:'px-3 py-2 text-sm', lg:'px-4 py-2.5 text-sm' }
  return <button type={type} onClick={onClick} disabled={disabled} className={`${base} ${v[variant]} ${s[size]} ${className}`}>{children}</button>
}

// ── Avatar ──────────────────────────────────────────────────────────
export function Avatar({ initials='?', color='#c17f24', size=28 }) {
  return (
    <div className="rounded-full flex items-center justify-center font-bold flex-shrink-0 text-black"
      style={{ background: color, width: size, height: size, fontSize: size * 0.36 }}>
      {initials}
    </div>
  )
}

// ── Card ────────────────────────────────────────────────────────────
export function Card({ children, className='', onClick }) {
  return (
    <div onClick={onClick}
      className={`bg-zinc-900 border border-zinc-800 rounded-xl ${onClick ? 'cursor-pointer hover:border-gold-500/50 transition-all' : ''} ${className}`}>
      {children}
    </div>
  )
}

// ── Modal ───────────────────────────────────────────────────────────
export function Modal({ open, onClose, title, children, width='max-w-lg' }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4" onClick={e => e.target===e.currentTarget && onClose()}>
      <div className={`bg-zinc-900 border border-zinc-700 rounded-xl w-full ${width} max-h-[90vh] overflow-y-auto fade-up`}>
        <div className="flex items-center justify-between p-5 border-b border-zinc-800">
          <h2 className="font-display text-base font-medium text-white">{title}</h2>
          <button onClick={onClose} className="text-zinc-500 hover:text-white transition-colors"><i className="ti ti-x text-lg"/></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}

// ── Input ───────────────────────────────────────────────────────────
export function Input({ label, className='', error, ...props }) {
  return (
    <div className="flex flex-col gap-1">
      {label && <label className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide">{label}</label>}
      <input className={`bg-zinc-800 border ${error?'border-red-500':'border-zinc-700'} rounded-lg px-3 py-2 text-sm text-white font-sans outline-none focus:border-gold-500 transition-colors placeholder:text-zinc-600 ${className}`} {...props}/>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  )
}

export function Select({ label, children, className='', ...props }) {
  return (
    <div className="flex flex-col gap-1">
      {label && <label className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide">{label}</label>}
      <select className={`bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white font-sans outline-none focus:border-gold-500 transition-colors cursor-pointer ${className}`} {...props}>{children}</select>
    </div>
  )
}

export function Textarea({ label, className='', ...props }) {
  return (
    <div className="flex flex-col gap-1">
      {label && <label className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wide">{label}</label>}
      <textarea className={`bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white font-sans outline-none focus:border-gold-500 transition-colors placeholder:text-zinc-600 resize-y min-h-[80px] ${className}`} {...props}/>
    </div>
  )
}

// ── Badges ──────────────────────────────────────────────────────────
export function PriorityBadge({ priority }) {
  const s = { High:'bg-red-950 text-red-400 border-red-800', Medium:'bg-yellow-950 text-yellow-400 border-yellow-800', Low:'bg-green-950 text-green-400 border-green-800' }
  return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${s[priority]||'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>{priority}</span>
}

export function StatusBadge({ status }) {
  const s = { todo:'bg-zinc-800 text-zinc-300 border-zinc-700', inprogress:'bg-gold-500/10 text-gold-400 border-gold-500/30', blocked:'bg-red-950 text-red-400 border-red-800', complete:'bg-green-950 text-green-400 border-green-800' }
  const l = { todo:'To Do', inprogress:'In Progress', blocked:'Blocked', complete:'Complete' }
  return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${s[status]||'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>{l[status]||status}</span>
}

export function MatStatusBadge({ status }) {
  const s = { paid:'bg-green-950 text-green-400 border-green-800', pending:'bg-yellow-950 text-yellow-400 border-yellow-800', ordered:'bg-blue-950 text-blue-400 border-blue-800', delayed:'bg-red-950 text-red-400 border-red-800' }
  return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border capitalize ${s[status]||'bg-zinc-800 text-zinc-400 border-zinc-700'}`}>{status}</span>
}

// ── Progress ────────────────────────────────────────────────────────
export function ProgressBar({ value, className='' }) {
  return (
    <div className={`h-1 bg-zinc-800 rounded-full overflow-hidden ${className}`}>
      <div className="h-full bg-gold-500 rounded-full transition-all duration-300" style={{width:`${Math.min(100,Math.max(0,value))}%`}}/>
    </div>
  )
}

// ── Empty ───────────────────────────────────────────────────────────
export function Empty({ icon, title, subtitle, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <i className={`ti ti-${icon} text-4xl text-zinc-700 mb-3`}/>
      <p className="text-sm font-medium text-zinc-400">{title}</p>
      {subtitle && <p className="text-xs text-zinc-600 mt-1">{subtitle}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

// ── Spinner ─────────────────────────────────────────────────────────
export function Spinner({ size='md' }) {
  const s = { sm:'w-4 h-4', md:'w-6 h-6', lg:'w-8 h-8' }
  return (
    <div className="flex items-center justify-center py-12">
      <div className={`${s[size]} border-2 border-zinc-700 border-t-gold-500 rounded-full`} style={{animation:'spin 0.7s linear infinite'}}/>
    </div>
  )
}

// ── Toast ───────────────────────────────────────────────────────────
export function showToast(msg, type='default') {
  const el = document.createElement('div')
  const bg = { default:'#1a1a1a', success:'#1a2e1a', error:'#2e1a1a', warning:'#2e2a1a' }
  const border = { default:'#333', success:'#2d5a2d', error:'#5a2d2d', warning:'#5a4d2d' }
  el.style.cssText = `position:fixed;bottom:24px;right:24px;background:${bg[type]};border:1px solid ${border[type]};color:#fff;padding:12px 16px;border-radius:10px;font-size:13px;font-family:'DM Sans',sans-serif;z-index:9999;animation:fadeUp 0.2s ease;max-width:320px;box-shadow:0 8px 24px rgba(0,0,0,0.5)`
  el.textContent = msg
  document.body.appendChild(el)
  setTimeout(() => el.remove(), 3500)
}
