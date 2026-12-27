/**
 * Repository interface contracts implemented by the Mongoose-backed
 * repositories in this directory.
 *
 * UserRepository:
 *   - seedDefaults() -> Promise<void>
 *   - findByEmail(email) -> Promise<User | null>
 *   - findById(id) -> Promise<User | null>
 *   - create(userData) -> Promise<User | null>
 *   - list() -> Promise<User[]>
 *
 * MatchRepository:
 *   - ensureMatch(matchState) -> Promise<Match>
 *   - listMatches() -> Promise<Match[]>
 *   - getMatch(matchId) -> Promise<Match | null>
 *   - saveMatch(match) -> Promise<Match>
 *   - appendBall(matchId, ballEvent) -> Promise<BallEvent>
 *   - getBallsSince(matchId, sinceSeq) -> Promise<BallEvent[]>
 *   - getAllBalls(matchId) -> Promise<BallEvent[]>
 *   - getRecentBalls(matchId, limit) -> Promise<BallEvent[]>
 *   - getLastBall(matchId) -> Promise<BallEvent | null>
 *   - getHighestSeq(matchId) -> Promise<number>
 *   - resetBalls(matchId) -> Promise<void>
 *
 * PredictionRepository:
 *   - create(prediction) -> Promise<Prediction | null>
 *   - findByUserAndOver(matchId, userId, innings, over) -> Promise<Prediction | null>
 *   - listByOver(matchId, innings, over) -> Promise<Prediction[]>
 *   - listByUser(matchId, userId) -> Promise<Prediction[]>
 *   - listAll(matchId) -> Promise<Prediction[]>
 *   - updateScore(matchId, predictionId, scoreData) -> Promise<Prediction | null>
 *   - resetMatch(matchId) -> Promise<void>
 *
 * ChatRepository:
 *   - append(message) -> Promise<ChatMessage>
 *   - list(matchId, limit) -> Promise<ChatMessage[]>
 *   - getUserRecentTimestamps(userId, nowMs, windowMs) -> Promise<number[]>
 *   - resetMatch(matchId) -> Promise<void>
 *
 * CommentaryRepository:
 *   - save(matchId, entry) -> Promise<CommentaryEntry>
 *   - listSince(matchId, sinceSeq) -> Promise<CommentaryEntry[]>
 *   - listRecent(matchId, limit) -> Promise<CommentaryEntry[]>
 *   - getBySeq(matchId, seq) -> Promise<CommentaryEntry | null>
 *   - resetMatch(matchId) -> Promise<void>
 */

module.exports = {};
