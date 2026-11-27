CREATE TABLE leaderboard_entry (
    submission_id UUID PRIMARY KEY,
    game VARCHAR(20) NOT NULL,
    mode VARCHAR(40) NOT NULL,
    player_name VARCHAR(20) NOT NULL,
    result_value INTEGER NOT NULL CHECK (result_value BETWEEN 0 AND 2147483647),
    submitted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX leaderboard_ranking ON leaderboard_entry (game, mode, result_value, submitted_at, submission_id);
