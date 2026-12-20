import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { getSession, login } from '../api/auth';
import './LoginPage.css';

export default function LoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (getSession()) {
    return <Navigate to="/board" replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await login(username, password);
      navigate('/board', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败，请重试');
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
        <h1 className="login__title">登录任务看板</h1>
        <p className="login__subtitle">用团队账号进入，管理你的待办、进行中与已完成任务。</p>

        <form className="login__form" onSubmit={handleSubmit}>
          <label className="field">
            <span className="field__label">账号</span>
            <input
              className="field__control"
              value={username}
              autoComplete="username"
              placeholder="请输入账号"
              onChange={(event) => {
                setUsername(event.target.value);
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
              autoComplete="current-password"
              placeholder="请输入密码"
              onChange={(event) => {
                setPassword(event.target.value);
                if (error) setError('');
              }}
            />
          </label>

          {error ? <p className="field__error">{error}</p> : null}

          <button className="btn btn--primary login__submit" type="submit" disabled={submitting}>
            {submitting ? '登录中…' : '登录'}
          </button>
        </form>

        <p className="login__hint">演示环境：任意非空账号密码均可登录</p>
      </section>
    </main>
  );
}
