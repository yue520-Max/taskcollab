import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { getSession, login, register } from '../api/auth';
import './LoginPage.css';

export default function LoginPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (getSession()) {
    return <Navigate to="/board" replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('请输入正确的邮箱地址');
      return;
    }
    if (password.length < 6) {
      setError('密码至少 6 位');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      if (mode === 'login') await login(email, password);
      else await register(email, password, name);
      navigate('/board', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败，请重试');
      setSubmitting(false);
    }
  }

  return (
    <main className="login">
      <section className="login__card">
        <div className="login__brand">
          <span className="login__logo">TB</span>
          <span>Task Board</span>
        </div>
        <h1 className="login__title">{mode === 'login' ? '登录任务看板' : '注册新账号'}</h1>
        <p className="login__subtitle">用团队账号进入，管理你的待办、进行中与已完成任务。</p>

        <form className="login__form" onSubmit={handleSubmit}>
          {mode === 'register' ? (
            <label className="field">
              <span className="field__label">姓名</span>
              <input
                className="field__control"
                value={name}
                placeholder="请输入姓名（可选）"
                onChange={(event) => setName(event.target.value)}
              />
            </label>
          ) : null}

          <label className="field">
            <span className="field__label">邮箱</span>
            <input
              className="field__control"
              value={email}
              autoComplete="email"
              placeholder="请输入邮箱"
              onChange={(event) => {
                setEmail(event.target.value);
                if (error) setError('');
              }}
            />
          </label>

          <label className="field">
            <span className="field__label">密码</span>
            <input
              className="field__control"
              type="password"
              value={password}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              placeholder="请输入密码（至少 6 位）"
              onChange={(event) => {
                setPassword(event.target.value);
                if (error) setError('');
              }}
            />
          </label>

          {error ? <p className="field__error">{error}</p> : null}

          <button className="btn btn--primary login__submit" type="submit" disabled={submitting}>
            {submitting ? '处理中…' : mode === 'login' ? '登录' : '注册并登录'}
          </button>
        </form>

        <p className="login__hint">
          {mode === 'login' ? '演示账号：demo@example.com / demo1234' : '注册后拥有独立的任务空间'}
        </p>
        <button
          className="btn"
          type="button"
          onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}
        >
          {mode === 'login' ? '没有账号？去注册' : '已有账号？去登录'}
        </button>
      </section>
    </main>
  );
}
