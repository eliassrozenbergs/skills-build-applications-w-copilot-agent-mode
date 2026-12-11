import { useEffect, useState } from 'react';
import { getJson } from '../api/client.js';

type TeamMember = string | { name?: string; email?: string };
type TeamMemberDetail = { name?: string; email?: string };
type Team = { name: string; members: TeamMember[]; memberDetails?: TeamMemberDetail[] };
type TeamsResponse = { teams: Team[] };

function memberLabel(member: TeamMember): string {
  if (typeof member === 'string') return member;
  return member.name ?? member.email ?? 'Team member';
}

function memberDetailLabel(member: TeamMemberDetail): string {
  if (member.name && member.email) return `${member.name} (${member.email})`;
  return member.name ?? member.email ?? 'Team member';
}

export default function Teams() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getJson<TeamsResponse>('/api/teams')
      .then(({ teams: results }) => {
        if (active) setTeams(results);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : 'Unable to load teams.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="card h-100">
      <div className="card-body">
        <h2 className="h4">Teams</h2>
        <p>Manage teams and members.</p>
        {loading ? (
          <p role="status">Loading teams...</p>
        ) : error ? (
          <p role="alert">Unable to load teams: {error}</p>
        ) : teams.length === 0 ? (
          <p>No teams found.</p>
        ) : (
          <ul className="list-group">
            {teams.map((team, index) => (
              <li className="list-group-item" key={`${team.name}-${index}`}>
                <h3 className="h5">{team.name}</h3>
                <p className="mb-0">
                  <strong>Members:</strong>{' '}
                  {team.memberDetails?.length
                    ? team.memberDetails.map(memberDetailLabel).join(', ')
                    : team.members.length > 0
                      ? team.members.map(memberLabel).join(', ')
                    : 'No members yet.'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
