// Early-macro feature extraction from GRID LoL event envelopes.
//
// One accumulator per game. Only events at game clock <= CUTOFF_SECONDS
// (14:00) contribute to fingerprint features, so nothing from after the
// cutoff can leak into aggregates or the backtest. Draft picks/bans happen
// before the clock starts and are recorded separately.
//
// Claims discipline: this module reads objective/kill/tempo events and a
// vision-score snapshot only. It never reads player positions, and the feed
// contains no ward events, so no opening-path / invasion / lane-swap /
// ward-placement claim can be derived from anything here.

export const CUTOFF_SECONDS = 840; // 14:00
export const VISION_WINDOW_START = 720; // accept vision snapshots in [12:00, 14:00]

const DRAKE_RE = /^player-completed-slay\w*Drake$/;
const PLATE_RE = /^team-completed-destroyTurretPlate(Top|Mid|Bot)$/;

/** Classify an event type. Returns null for events we do not use. */
export function classifyEvent(type) {
  if (typeof type !== 'string') return null;
  if (type.includes('!')) {
    // A "!" in the action reverses an earlier event (e.g. player-!purchased-item).
    const base = type.replace('!', '');
    const inner = classifyEvent(base);
    return inner ? { ...inner, reversal: true } : null;
  }
  if (DRAKE_RE.test(type)) return { kind: 'drake' };
  switch (type) {
    case 'player-completed-slayVoidGrub': return { kind: 'voidGrub' };
    case 'player-completed-slayRiftScuttlerTop': return { kind: 'scuttlerTop' };
    case 'player-completed-slayRiftScuttlerBot': return { kind: 'scuttlerBot' };
    case 'player-killed-player': return { kind: 'kill' };
    case 'player-completed-increaseLevel': return { kind: 'levelUp' };
    case 'player-purchased-item': return { kind: 'purchase' };
    case 'team-picked-character': return { kind: 'pick' };
    case 'team-banned-character': return { kind: 'ban' };
    default: break;
  }
  const plate = PLATE_RE.exec(type);
  if (plate) return { kind: 'plate', lane: plate[1].toLowerCase() };
  return null;
}

function emptyTeamFeatures() {
  return {
    kills: 0,
    levelUps: 0,
    purchases: 0,
    plates: { top: 0, mid: 0, bot: 0 },
    scuttlerTop: 0,
    scuttlerBot: 0,
    drakes: 0,
    firstDrakeAt: null,
    voidGrubs: 0,
    firstVoidGrubAt: null,
    visionScore14: null,
    visionSnapshotAt: null,
  };
}

/**
 * Accumulates features for one game (one sequenceNumber inside a series).
 * Team identity comes from actor.state.teamId (player events) or actor.id
 * (team events); side from actor.state.side when present.
 */
export class GameFeatureAccumulator {
  constructor() {
    this.teams = new Map(); // teamId -> features
    this.sides = new Map(); // teamId -> 'blue' | 'red'
    this.picks = []; // {teamId, champion}
    this.bans = []; // {teamId, champion}
    this.firstObjective = null; // {type: 'dragon'|'voidGrubs', teamId, atSeconds}
  }

  team(teamId) {
    if (!this.teams.has(teamId)) this.teams.set(teamId, emptyTeamFeatures());
    return this.teams.get(teamId);
  }

  /**
   * Feed one event. `clockSeconds` is the game clock from
   * seriesState.games[].clock.currentSeconds (null if unknown).
   */
  addEvent(event, clockSeconds) {
    const cls = classifyEvent(event?.type);
    // Vision snapshot is read from seriesState regardless of event type.
    this.#maybeVision(event, clockSeconds);
    if (!cls) return;

    const actor = event.actor ?? {};
    const teamId = actor.state?.teamId ?? (actor.type === 'team' ? actor.id : null);
    if (teamId == null) return;
    const side = actor.state?.side;
    if (side === 'blue' || side === 'red') this.sides.set(String(teamId), side);

    if (cls.kind === 'pick' || cls.kind === 'ban') {
      const champion = event.target?.state?.name ?? event.target?.stateDelta?.name;
      if (champion) {
        (cls.kind === 'pick' ? this.picks : this.bans).push({ teamId: String(teamId), champion });
      }
      return;
    }

    if (clockSeconds == null || clockSeconds > CUTOFF_SECONDS) return;
    const f = this.team(String(teamId));
    const delta = cls.reversal ? -1 : 1;

    switch (cls.kind) {
      case 'kill': f.kills += delta; break;
      case 'levelUp': f.levelUps += delta; break;
      case 'purchase': f.purchases += delta; break;
      case 'plate': f.plates[cls.lane] += delta; break;
      case 'scuttlerTop': f.scuttlerTop += delta; break;
      case 'scuttlerBot': f.scuttlerBot += delta; break;
      case 'drake': {
        f.drakes += delta;
        if (!cls.reversal && f.firstDrakeAt == null) f.firstDrakeAt = clockSeconds;
        this.#noteObjective('dragon', String(teamId), clockSeconds, cls.reversal);
        break;
      }
      case 'voidGrub': {
        f.voidGrubs += delta;
        if (!cls.reversal && f.firstVoidGrubAt == null) f.firstVoidGrubAt = clockSeconds;
        this.#noteObjective('voidGrubs', String(teamId), clockSeconds, cls.reversal);
        break;
      }
      default: break;
    }
  }

  #noteObjective(type, teamId, atSeconds, reversal) {
    if (reversal) return;
    if (!this.firstObjective || atSeconds < this.firstObjective.atSeconds) {
      this.firstObjective = { type, teamId, atSeconds };
    }
  }

  #maybeVision(event, clockSeconds) {
    if (clockSeconds == null) return;
    if (clockSeconds < VISION_WINDOW_START || clockSeconds > CUTOFF_SECONDS) return;
    const games = event?.seriesState?.games;
    const game = Array.isArray(games) ? games[games.length - 1] : null;
    for (const team of game?.teams ?? []) {
      if (team?.id == null || typeof team.visionScore !== 'number') continue;
      const f = this.team(String(team.id));
      if (f.visionSnapshotAt == null || clockSeconds >= f.visionSnapshotAt) {
        f.visionScore14 = team.visionScore;
        f.visionSnapshotAt = clockSeconds;
      }
      if (team.side === 'blue' || team.side === 'red') this.sides.set(String(team.id), team.side);
    }
  }

  /** Plain-object result for aggregation. */
  result() {
    return {
      teams: Object.fromEntries(this.teams),
      sides: Object.fromEntries(this.sides),
      picks: this.picks,
      bans: this.bans,
      firstObjective: this.firstObjective,
    };
  }
}

/**
 * Extract {sequenceNumber, clockSeconds} for the latest game in an event's
 * seriesState. Returns nulls when the state carries no game.
 */
export function gameClockOf(event) {
  const games = event?.seriesState?.games;
  const game = Array.isArray(games) && games.length ? games[games.length - 1] : null;
  if (!game) return { sequenceNumber: null, clockSeconds: null };
  const clock = game.clock?.currentSeconds;
  return {
    sequenceNumber: typeof game.sequenceNumber === 'number' ? game.sequenceNumber : null,
    clockSeconds: typeof clock === 'number' ? clock : null,
  };
}
