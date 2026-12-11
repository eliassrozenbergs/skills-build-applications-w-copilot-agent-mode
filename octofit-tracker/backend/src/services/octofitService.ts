import { Activity, Team, User, Workout } from '../models/index.js';

export async function listActivities() {
  return Activity.find().lean();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function createActivity(input: unknown) {
  if (!isRecord(input)) {
    throw Object.assign(new Error('Invalid activity input'), { status: 400 });
  }

  const { userId, teamId, type, minutes } = input;
  const objectIdPattern = /^[0-9a-f]{24}$/i;
  if (
    typeof userId !== 'string' ||
    !objectIdPattern.test(userId) ||
    typeof teamId !== 'string' ||
    !objectIdPattern.test(teamId) ||
    typeof type !== 'string' ||
    type.trim().length === 0 ||
    typeof minutes !== 'number' ||
    !Number.isFinite(minutes) ||
    minutes <= 0
  ) {
    throw Object.assign(new Error('Invalid activity input'), { status: 400 });
  }

  const [user, team] = await Promise.all([
    User.findById(userId).select('team').lean(),
    Team.exists({ _id: teamId }),
  ]);
  if (!user || !team) {
    throw Object.assign(new Error('User or team not found'), { status: 404 });
  }
  if (user.team?.toString().toLowerCase() !== teamId.toLowerCase()) {
    throw Object.assign(new Error('User does not belong to the supplied team'), { status: 400 });
  }

  return Activity.create({
    user: userId,
    team: teamId,
    type,
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  const teams = await Team.find().lean();
  const memberIds = [...new Set(teams.flatMap(({ members }) => members.map((member) => member.toString())))];
  const members = await User.find({ _id: { $in: memberIds } }).select('_id name email').lean();
  const memberDetailsById = new Map(
    members.map(({ _id, name, email }) => [_id.toString(), { name, email }]),
  );

  return teams.map((team) => ({
    ...team,
    memberDetails: team.members.flatMap((member) => {
      const details = memberDetailsById.get(member.toString());
      return details ? [details] : [];
    }),
  }));
}

export async function createTeam(input: unknown) {
  if (!isRecord(input)) {
    throw Object.assign(new Error('Invalid team input'), { status: 400 });
  }

  const { name, mascot } = input;
  if (
    typeof name !== 'string' ||
    name.trim().length === 0 ||
    typeof mascot !== 'string' ||
    mascot.trim().length === 0
  ) {
    throw Object.assign(new Error('A team name and mascot are required'), { status: 400 });
  }

  const memberInput = input.members === undefined ? [] : input.members;
  if (!Array.isArray(memberInput)) {
    throw Object.assign(new Error('Team members must be an array'), { status: 400 });
  }

  const objectIdPattern = /^[0-9a-f]{24}$/i;
  const memberIds: string[] = [];
  for (const memberId of memberInput) {
    if (typeof memberId !== 'string' || !objectIdPattern.test(memberId)) {
      throw Object.assign(new Error('Invalid team member ID'), { status: 400 });
    }
    memberIds.push(memberId);
  }

  const uniqueMemberIds = [...new Set(memberIds)];
  if (uniqueMemberIds.length > 0) {
    const existingMembers = await User.find({ _id: { $in: uniqueMemberIds } }).select('_id').lean();
    const existingMemberIds = new Set(existingMembers.map(({ _id }) => _id.toString().toLowerCase()));
    if (uniqueMemberIds.some((memberId) => !existingMemberIds.has(memberId.toLowerCase()))) {
      throw Object.assign(new Error('One or more team members were not found'), { status: 404 });
    }
  }

  const team = await Team.create({ name, mascot, members: uniqueMemberIds });
  if (uniqueMemberIds.length > 0) {
    await Promise.all([
      Team.updateMany(
        { _id: { $ne: team._id }, members: { $in: uniqueMemberIds } },
        { $pull: { members: { $in: uniqueMemberIds } } },
      ),
      User.updateMany(
        { _id: { $in: uniqueMemberIds } },
        { $set: { team: team._id } },
      ),
    ]);
  }
  return team;
}

export async function getLeaderboard() {
  const [teams, activityTotals] = await Promise.all([
    Team.find().select('_id name').lean(),
    Activity.aggregate<{ _id: { toString(): string }; totalPoints: number }>([
      { $group: { _id: '$team', totalPoints: { $sum: '$points' } } },
    ]),
  ]);

  const totalsByTeam = new Map<string, number>();
  for (const activityTotal of activityTotals) {
    totalsByTeam.set(activityTotal._id.toString(), activityTotal.totalPoints);
  }

  return teams
    .map((team) => ({
      teamName: team.name,
      totalPoints: totalsByTeam.get(team._id.toString()) ?? 0,
    }))
    .sort((left, right) => right.totalPoints - left.totalPoints)
    .map(({ teamName, totalPoints }, index) => ({
      teamName,
      totalPoints,
      rank: index + 1,
    }));
}

export async function suggestWorkouts(userEmail: string) {
  const user = await User.findOne({ email: userEmail }).select('_id fitnessGoal').lean();
  if (!user) {
    throw Object.assign(new Error('User not found'), { status: 404 });
  }

  const [activities, workouts] = await Promise.all([
    Activity.find({ user: user._id }).sort({ occurredAt: -1 }).limit(5).select('type').lean(),
    Workout.find().lean(),
  ]);
  const normalize = (value: string) => value.trim().toLowerCase();
  const focusForActivity = (type: string) => {
    const activityType = normalize(type);
    if (activityType === 'run' || activityType === 'walk' || activityType === 'cycle') {
      return 'endurance';
    }
    return activityType;
  };
  const goal = normalize(user.fitnessGoal);

  return workouts
    .map((workout) => {
      const matchesGoal = normalize(workout.focus) === goal;
      const matchingActivity = activities.find(
        (activity) => focusForActivity(activity.type) === normalize(workout.focus),
      );
      return {
        workout,
        matchesGoal,
        matchingActivity,
        score: Number(matchesGoal) * 2 + Number(Boolean(matchingActivity)),
      };
    })
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score)
    .map(({ workout, matchesGoal, matchingActivity }) => ({
      ...workout,
      reason:
        matchesGoal && matchingActivity
          ? `Matches your ${user.fitnessGoal} goal and recent ${matchingActivity.type} activity.`
          : matchesGoal
            ? `Matches your ${user.fitnessGoal} fitness goal.`
            : `Recommended based on recent ${matchingActivity?.type} activity.`,
    }));
}

export { User };
