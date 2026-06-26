import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'

// SVG icons — no icon font dependency
function EyeIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
      <circle cx="12" cy="12" r="3"/>
    </svg>
  )
}

function EyeOffIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
      <line x1="1" y1="1" x2="23" y2="23"/>
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12"/>
    </svg>
  )
}

function XIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
    </svg>
  )
}

const inputCls = 'w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-3 text-base text-white outline-none focus:border-gold-500 transition-colors placeholder:text-zinc-500'
const labelCls = 'block text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2'

function PasswordField({ label, value, onChange, placeholder, show, onToggle }) {
  return (
    <div>
      <label className={labelCls}>{label}</label>
      <div className="relative">
        <input
          type={show ? 'text' : 'password'}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          required
          autoComplete="off"
          className={inputCls + ' pr-12'}
        />
        <button
          type="button"
          onMouseDown={e => { e.preventDefault(); onToggle() }}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition-colors p-1 rounded"
          tabIndex={-1}
          aria-label={show ? 'Hide password' : 'Show password'}
        >
          {show ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      </div>
    </div>
  )
}

export default function AuthPage() {
  const { signIn, signUp } = useAuth()
  const [tab, setTab]         = useState('signin')
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState('')
  const [success, setSuccess] = useState('')
  const [form, setForm]       = useState({ email:'', password:'', confirmPassword:'', name:'', role:'principal' })
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm]   = useState(false)
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }))

  async function handleSignIn(e) {
    e.preventDefault(); setLoading(true); setError('')
    try { await signIn(form.email, form.password) }
    catch(err) { setError(err.message) }
    finally { setLoading(false) }
  }

  async function handleSignUp(e) {
    e.preventDefault(); setLoading(true); setError(''); setSuccess('')
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match'); setLoading(false); return
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters'); setLoading(false); return
    }
    try {
      await signUp(form.email, form.password, form.name, form.role)
      setSuccess('Account created! Check your email to confirm, then sign in.')
      setTab('signin')
    }
    catch(err) { setError(err.message) }
    finally { setLoading(false) }
  }

  const passwordsMatch = form.confirmPassword && form.password === form.confirmPassword

  return (
    <div className="min-h-screen bg-dark-500 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <h1 className="font-display text-4xl font-medium text-white mb-1">Peaks &amp; Plans</h1>
          <p className="text-xs text-zinc-500 uppercase tracking-widest">Construction Project Management</p>
          <div className="w-12 h-px bg-gold-500 mx-auto mt-3"/>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="flex border-b border-zinc-800">
            {['signin','signup'].map(t => (
              <button key={t} onClick={() => { setTab(t); setError(''); setSuccess('') }}
                className={`flex-1 py-3.5 text-sm font-semibold transition-colors ${tab===t ? 'text-gold-400 border-b-2 border-gold-500 -mb-px bg-zinc-800/50' : 'text-zinc-500 hover:text-zinc-300'}`}>
                {t === 'signin' ? 'Sign in' : 'Sign up'}
              </button>
            ))}
          </div>

          <div className="p-6">
            {tab === 'signin' ? (
              <form onSubmit={handleSignIn} className="space-y-4">
                <div>
                  <label className={labelCls}>Email</label>
                  <input type="email" placeholder="you@example.com" value={form.email}
                    onChange={set('email')} required className={inputCls}/>
                </div>
                <PasswordField
                  label="Password"
                  value={form.password}
                  onChange={set('password')}
                  placeholder="••••••••"
                  show={showPassword}
                  onToggle={() => setShowPassword(v => !v)}
                />
                {error && <p className="text-red-400 text-sm bg-red-950/50 border border-red-900 rounded-lg px-3 py-2">{error}</p>}
                {success && <p className="text-green-400 text-sm bg-green-950/50 border border-green-900 rounded-lg px-3 py-2">{success}</p>}
                <button type="submit" disabled={loading}
                  className="w-full py-3 bg-gold-500 hover:bg-gold-400 text-black font-bold rounded-lg text-base transition-colors disabled:opacity-50">
                  {loading ? 'Signing in…' : 'Sign in'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleSignUp} className="space-y-4">
                <div>
                  <label className={labelCls}>Full name</label>
                  <input type="text" placeholder="e.g. Ar. Dhruv Sood" value={form.name}
                    onChange={set('name')} required className={inputCls}/>
                </div>
                <div>
                  <label className={labelCls}>Email</label>
                  <input type="email" placeholder="you@example.com" value={form.email}
                    onChange={set('email')} required className={inputCls}/>
                </div>
                <PasswordField
                  label="Password"
                  value={form.password}
                  onChange={set('password')}
                  placeholder="Min 8 characters"
                  show={showPassword}
                  onToggle={() => setShowPassword(v => !v)}
                />
                <PasswordField
                  label="Confirm password"
                  value={form.confirmPassword}
                  onChange={set('confirmPassword')}
                  placeholder="Re-enter password"
                  show={showConfirm}
                  onToggle={() => setShowConfirm(v => !v)}
                />
                {form.confirmPassword && (
                  <p className={`text-xs flex items-center gap-1.5 ${passwordsMatch ? 'text-green-400' : 'text-red-400'}`}>
                    {passwordsMatch ? <CheckIcon/> : <XIcon/>}
                    {passwordsMatch ? 'Passwords match' : 'Passwords do not match'}
                  </p>
                )}
                <div>
                  <label className={labelCls}>Your role</label>
                  <select value={form.role} onChange={set('role')} className={inputCls}>
                    <option value="principal">Principal Architect</option>
                    <option value="senior_architect">Senior Architect</option>
                    <option value="junior_architect">Junior Architect</option>
                    <option value="site_supervisor">Site Supervisor</option>
                    <option value="client">Client (Portal access)</option>
                    <option value="assistant">Office Assistant</option>
                  </select>
                </div>
                {error && <p className="text-red-400 text-sm bg-red-950/50 border border-red-900 rounded-lg px-3 py-2">{error}</p>}
                {success && <p className="text-green-400 text-sm bg-green-950/50 border border-green-900 rounded-lg px-3 py-2">{success}</p>}
                <button type="submit" disabled={loading}
                  className="w-full py-3 bg-gold-500 hover:bg-gold-400 text-black font-bold rounded-lg text-base transition-colors disabled:opacity-50">
                  {loading ? 'Creating account…' : 'Create account'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
