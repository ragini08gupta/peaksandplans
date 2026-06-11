import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'

export default function AuthPage() {
  const { signIn, signUp } = useAuth()
  const [tab, setTab]         = useState('signin')
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState('')
  const [success, setSuccess] = useState('')
  const [form, setForm]       = useState({ email:'', password:'', name:'', role:'principal' })
  const set = k => e => setForm(f=>({...f,[k]:e.target.value}))

  async function handleSignIn(e) {
    e.preventDefault(); setLoading(true); setError('')
    try { await signIn(form.email, form.password) }
    catch(err) { setError(err.message) }
    finally { setLoading(false) }
  }

  async function handleSignUp(e) {
    e.preventDefault(); setLoading(true); setError(''); setSuccess('')
    try {
      await signUp(form.email, form.password, form.name, form.role)
      setSuccess('Account created! Check your email to confirm, then sign in.')
      setTab('signin')
    }
    catch(err) { setError(err.message) }
    finally { setLoading(false) }
  }

  const inputCls = 'w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-white outline-none focus:border-gold-500 transition-colors placeholder:text-zinc-600 font-sans'
  const labelCls = 'block text-[11px] font-semibold text-zinc-500 uppercase tracking-wide mb-1.5'

  return (
    <div className="min-h-screen bg-dark-500 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <h1 className="font-display text-4xl font-medium text-white mb-1">Peaks & Plans</h1>
          <p className="text-[11px] text-zinc-600 uppercase tracking-widest">Construction Project Management</p>
          <div className="w-12 h-px bg-gold-500 mx-auto mt-3"/>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="flex border-b border-zinc-800">
            {['signin','signup'].map(t=>(
              <button key={t} onClick={()=>{setTab(t);setError('');setSuccess('')}}
                className={`flex-1 py-3 text-sm font-medium transition-colors ${tab===t?'text-gold-400 border-b-2 border-gold-500 -mb-px bg-zinc-800/50':'text-zinc-500 hover:text-zinc-300'}`}>
                {t==='signin'?'Sign in':'Sign up'}
              </button>
            ))}
          </div>

          <div className="p-6">
            {tab==='signin' ? (
              <form onSubmit={handleSignIn} className="space-y-4">
                <div><label className={labelCls}>Email</label><input type="email" placeholder="you@example.com" value={form.email} onChange={set('email')} required className={inputCls}/></div>
                <div><label className={labelCls}>Password</label><input type="password" placeholder="••••••••" value={form.password} onChange={set('password')} required className={inputCls}/></div>
                {error && <p className="text-red-400 text-xs bg-red-950/50 border border-red-900 rounded-lg px-3 py-2">{error}</p>}
                {success && <p className="text-green-400 text-xs bg-green-950/50 border border-green-900 rounded-lg px-3 py-2">{success}</p>}
                <button type="submit" disabled={loading} className="w-full py-2.5 bg-gold-500 hover:bg-gold-400 text-black font-semibold rounded-lg text-sm transition-colors disabled:opacity-50">
                  {loading?'Signing in…':'Sign in'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleSignUp} className="space-y-4">
                <div><label className={labelCls}>Full name</label><input type="text" placeholder="e.g. Ar. Dhruv Sood" value={form.name} onChange={set('name')} required className={inputCls}/></div>
                <div><label className={labelCls}>Email</label><input type="email" placeholder="you@example.com" value={form.email} onChange={set('email')} required className={inputCls}/></div>
                <div><label className={labelCls}>Password</label><input type="password" placeholder="Min 8 characters" value={form.password} onChange={set('password')} required className={inputCls}/></div>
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
                {error && <p className="text-red-400 text-xs bg-red-950/50 border border-red-900 rounded-lg px-3 py-2">{error}</p>}
                {success && <p className="text-green-400 text-xs bg-green-950/50 border border-green-900 rounded-lg px-3 py-2">{success}</p>}
                <button type="submit" disabled={loading} className="w-full py-2.5 bg-gold-500 hover:bg-gold-400 text-black font-semibold rounded-lg text-sm transition-colors disabled:opacity-50">
                  {loading?'Creating account…':'Create account'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
