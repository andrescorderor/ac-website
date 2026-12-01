import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import {
  HiOutlineUser,
  HiOutlineLockClosed,
  HiOutlineArrowLeft,
} from 'react-icons/hi';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    document.title = 'Acceso • Workspace | Andrés Cordero';
    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (session) {
          navigate('/admin/panel', { replace: true });
        }
      })
      .catch(() => {
        // Ignorar fallos de red silenciosos al verificar sesión inicial
      });
  }, [navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const emailToUse = email.includes('@') ? email : `${email}@admin.com`;

      const { error: authError } = await supabase.auth.signInWithPassword({
        email: emailToUse,
        password,
      });

      if (authError) {
        if (
          authError.message.includes('exceed_egress_quota') ||
          authError.message.includes('restricted')
        ) {
          setError(
            '⚠️ El proyecto de Supabase tiene la cuota de transferencia (egress) temporalmente restringida en el plan gratuito.',
          );
        } else if (authError.message.includes('Invalid login credentials')) {
          setError(
            'Contraseña o usuario incorrectos. Verifica tus credenciales.',
          );
        } else {
          setError(
            'No se pudo iniciar sesión. Verifica tu usuario y contraseña.',
          );
        }
      } else {
        navigate('/admin/panel');
      }
    } catch {
      setError(
        'No fue posible conectar con el servidor. Verifica tu conexión a internet.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f7f8fa] dark:bg-[#101216] px-4 py-8">
      <div className="max-w-md w-full">
        <div className="bg-white dark:bg-[#181b21] border border-[#e3e6eb] dark:border-[#2b3039] rounded-2xl p-7 sm:p-8 shadow-xs space-y-6">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="size-12 rounded-xl border border-[#e3e6eb] dark:border-[#2b3039] bg-[#f7f8fa] dark:bg-[#101216] p-2.5 flex items-center justify-center shrink-0">
                <img
                  src="/assets/ac-website-icon.svg"
                  alt="AC Logo"
                  className="size-full object-contain"
                />
              </div>
              <div>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#737b89] dark:text-[#9ca3af] block">
                  WORKSPACE · AC / PERSONAL
                </span>
                <h1 className="font-dm-sans text-2xl font-bold tracking-tight text-[#171a21] dark:text-[#f3f4f6]">
                  Iniciar sesión
                </h1>
              </div>
            </div>
            <p className="text-xs text-[#737b89] dark:text-[#9ca3af]">
              Ingresa tus credenciales para acceder a tu centro de mando
              personal.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-600 dark:text-rose-400"
              >
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="admin-login-user"
                className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737b89] dark:text-[#9ca3af] block"
              >
                Usuario / Correo
              </label>
              <div className="relative flex items-center">
                <HiOutlineUser className="absolute left-3.5 text-[#737b89] text-base pointer-events-none" />
                <input
                  id="admin-login-user"
                  type="text"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[48px] pl-10 pr-4 py-2.5 rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] focus:border-[#315efb] dark:focus:border-[#8ba3ff] text-sm text-[#171a21] dark:text-[#f3f4f6] placeholder-[#737b89] outline-none transition-colors"
                  placeholder="usuario@admin.com"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="admin-login-password"
                className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#737b89] dark:text-[#9ca3af] block"
              >
                Contraseña
              </label>
              <div className="relative flex items-center">
                <HiOutlineLockClosed className="absolute left-3.5 text-[#737b89] text-base pointer-events-none" />
                <input
                  id="admin-login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[48px] pl-10 pr-4 py-2.5 rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] focus:border-[#315efb] dark:focus:border-[#8ba3ff] text-sm text-[#171a21] dark:text-[#f3f4f6] placeholder-[#737b89] outline-none transition-colors"
                  placeholder="••••••••"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] py-3 mt-1 bg-[#315efb] hover:bg-[#254edb] text-white text-sm font-semibold rounded-xl transition-colors active:scale-[0.99] disabled:opacity-50 cursor-pointer"
            >
              {loading ? 'Verificando...' : 'Entrar al Workspace'}
            </button>
          </form>

          <div className="pt-4 border-t border-[#e3e6eb] dark:border-[#2b3039] flex items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 min-h-[44px] text-xs font-medium text-[#737b89] hover:text-[#171a21] dark:hover:text-white transition-colors cursor-pointer"
            >
              <HiOutlineArrowLeft className="text-sm" />
              <span>Volver al sitio público</span>
            </Link>
            <span className="font-mono text-[10px] text-[#737b89]">v10.5.1</span>
          </div>
        </div>
      </div>
    </div>
  );
}
