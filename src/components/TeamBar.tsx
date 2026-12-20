import { useState } from 'react';
import type { Team } from '../api/types';
import { createTeam, inviteMember, joinTeam, removeMember } from '../api/teams';
import './TeamBar.css';

interface TeamBarProps {
  teams: Team[];
  activeTeam: Team | null;
  currentUserId: string;
  onSelect: (teamId: string) => void;
  onChanged: (teams: Team[], activeId?: string) => void;
}

export default function TeamBar({ teams, activeTeam, currentUserId, onSelect, onChanged }: TeamBarProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const [newName, setNewName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleCreate() {
    if (!newName.trim()) return setError('请输入团队名称');
    setBusy(true); setError('');
    try {
      const team = await createTeam(newName.trim());
      onChanged([...teams, team], team.id);
      setNewName(''); setShowCreate(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建失败');
    } finally { setBusy(false); }
  }

  async function handleJoin() {
    if (!joinCode.trim()) return setError('请输入邀请码');
    setBusy(true); setError('');
    try {
      const team = await joinTeam(joinCode.trim());
      const next = teams.some((t) => t.id === team.id) ? teams : [...teams, team];
      onChanged(next, team.id);
      setJoinCode(''); setShowCreate(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加入失败');
    } finally { setBusy(false); }
  }

  async function handleInvite() {
    if (!activeTeam || !inviteEmail.trim()) return setError('请输入成员邮箱');
    setBusy(true); setError('');
    try {
      const updated = await inviteMember(activeTeam.id, inviteEmail.trim());
      onChanged(teams.map((t) => (t.id === updated.id ? updated : t)));
      setInviteEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : '邀请失败');
    } finally { setBusy(false); }
  }

  async function handleRemove(userId: string) {
    if (!activeTeam) return;
    setBusy(true); setError('');
    try {
      const updated = await removeMember(activeTeam.id, userId);
      onChanged(teams.map((t) => (t.id === updated.id ? updated : t)));
    } catch (err) {
      setError(err instanceof Error ? err.message : '移除失败');
    } finally { setBusy(false); }
  }

  const isOwner = activeTeam?.ownerId === currentUserId;

  return (
    <div className="teambar">
      <div className="teambar__main">
        <span className="teambar__label">团队</span>
        <select
          className="teambar__select"
          value={activeTeam?.id || ''}
          onChange={(event) => onSelect(event.target.value)}
        >
          {teams.map((t) => (
            <option key={t.id} value={t.id}>{t.name}（{t.memberCount} 人）</option>
          ))}
        </select>
        <button className="btn btn--sm" type="button" onClick={() => setShowCreate((v) => !v)}>
          {showCreate ? '收起' : '+ 团队'}
        </button>
        {activeTeam ? (
          <button className="btn btn--sm" type="button" onClick={() => setShowMembers((v) => !v)}>
            成员 {activeTeam.memberCount}
          </button>
        ) : null}
      </div>

      {showCreate ? (
        <div className="teambar__panel">
          <div className="teambar__row">
            <input
              className="field__control"
              placeholder="新团队名称"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
            />
            <button className="btn btn--primary btn--sm" type="button" onClick={handleCreate} disabled={busy}>创建</button>
          </div>
          <div className="teambar__row">
            <input
              className="field__control"
              placeholder="输入邀请码加入团队"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
            />
            <button className="btn btn--sm" type="button" onClick={handleJoin} disabled={busy}>加入</button>
          </div>
        </div>
      ) : null}

      {showMembers && activeTeam ? (
        <div className="teambar__panel">
          <p className="teambar__hint">
            邀请码：<strong>{activeTeam.inviteCode}</strong>（发给同学，对方在「+ 团队」里输入即可加入）
          </p>
          {isOwner ? (
            <div className="teambar__row">
              <input
                className="field__control"
                placeholder="按邮箱邀请已注册成员"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleInvite()}
              />
              <button className="btn btn--primary btn--sm" type="button" onClick={handleInvite} disabled={busy}>邀请</button>
            </div>
          ) : null}
          <ul className="teambar__members">
            {activeTeam.members.map((m) => (
              <li key={m.id}>
                <span>{m.name}（{m.email}）</span>
                <span className="teambar__role">{m.role === 'owner' ? '组长' : '组员'}</span>
                {isOwner && m.role !== 'owner' ? (
                  <button className="teambar__remove" type="button" onClick={() => handleRemove(m.id)} disabled={busy}>移除</button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {error ? <p className="field__error">{error}</p> : null}
    </div>
  );
}
