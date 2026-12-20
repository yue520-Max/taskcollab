import { request } from './client';
import type { Team } from './types';

export async function fetchTeams(): Promise<Team[]> {
  return request<Team[]>('/api/teams');
}

export async function createTeam(name: string): Promise<Team> {
  return request<Team>('/api/teams', {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export async function joinTeam(code: string): Promise<Team> {
  return request<Team>('/api/teams/join', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

export async function inviteMember(teamId: string, email: string): Promise<Team> {
  return request<Team>(`/api/teams/${teamId}/members`, {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function removeMember(teamId: string, userId: string): Promise<Team> {
  return request<Team>(`/api/teams/${teamId}/members/${userId}`, {
    method: 'DELETE',
  });
}
