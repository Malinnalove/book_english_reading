import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext';
import '../styles/auth.css';

type AuthMode = 'login' | 'register';

function getFromPath(state: unknown): string {
  if (!state || typeof state !== 'object') return '/';
  const from = (state as { from?: string }).from;
  return typeof from === 'string' && from ? from : '/';
}

export function AuthPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, login, register, loading, authError } = useAuth();
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState('');

  const redirectTo = useMemo(() => getFromPath(location.state), [location.state]);

  useEffect(() => {
    if (user) {
      navigate(redirectTo, { replace: true });
    }
  }, [navigate, redirectTo, user]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLocalError('');

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPassword = password.trim();
    const normalizedName = name.trim();

    if (!normalizedEmail || !normalizedPassword) {
      setLocalError('请输入邮箱和密码');
      return;
    }

    try {
      if (mode === 'login') {
        await login(normalizedEmail, normalizedPassword);
      } else {
        await register(normalizedEmail, normalizedPassword, normalizedName || undefined);
      }
      navigate(redirectTo, { replace: true });
    } catch {
      // Error is already handled by auth context.
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1 className="auth-title">{mode === 'login' ? '登录 ReadLang' : '注册 ReadLang'}</h1>
        <p className="auth-subtitle">{mode === 'login' ? '继续你的阅读' : '创建账号并同步进度'}</p>

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === 'register' && (
            <label className="auth-field">
              <span>昵称（可选）</span>
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Your name"
                autoComplete="name"
              />
            </label>
          )}

          <label className="auth-field">
            <span>邮箱</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
            />
          </label>

          <label className="auth-field">
            <span>密码</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="至少 6 位"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
          </label>

          {(localError || authError) && <div className="auth-error">{localError || authError}</div>}

          <button className="auth-submit" type="submit" disabled={loading}>
            {loading ? '处理中...' : mode === 'login' ? '登录' : '注册'}
          </button>
        </form>

        <button
          className="auth-switch"
          type="button"
          onClick={() => setMode((current) => (current === 'login' ? 'register' : 'login'))}
          disabled={loading}
        >
          {mode === 'login' ? '没有账号？去注册' : '已有账号？去登录'}
        </button>
      </div>
    </div>
  );
}

export default AuthPage;
