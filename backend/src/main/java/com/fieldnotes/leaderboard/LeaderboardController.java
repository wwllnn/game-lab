package com.fieldnotes.leaderboard;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/leaderboards")
@CrossOrigin(origins = "${app.cors.allowed-origin:https://wwllnn.github.io}")
public class LeaderboardController {
    private final JdbcTemplate database;

    public LeaderboardController(JdbcTemplate database) { this.database = database; }

    public record Submission(
        @NotNull UUID submissionId,
        @NotNull @Pattern(regexp = "[A-Za-z0-9][A-Za-z0-9 _-]{0,19}") String playerName,
        @NotNull @Min(0) Integer value) {}

    public record Entry(UUID submissionId, String playerName, int value, OffsetDateTime submittedAt) {}

    private void validateMode(String game, String mode) {
        boolean valid = switch (game) {
            case "minesweeper" -> List.of("beginner", "intermediate", "expert").contains(mode);
            case "wordle" -> mode.matches("[567]");
            case "merge2048" -> List.of("512", "1024", "2048").contains(mode);
            case "sudoku" -> mode.matches("(easy|medium|hard)(-assisted)?");
            case "nonograms" -> mode.matches("(5-[0-9]|10-[0-3]|15-[0-3])-0(-assisted)?");
            case "colorlink" -> mode.matches("(5[0-9]|7[01]|9[01])");
            case "sokoban" -> mode.matches("([0-9]|1[0-5])");
            case "solitaire" -> mode.matches("[13]");
            default -> false;
        };
        if (!valid) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown leaderboard");
        }
    }

    @GetMapping("/{game}/{mode}")
    public List<Entry> rankings(@PathVariable String game, @PathVariable String mode) {
        validateMode(game, mode);
        // Direction is chosen by the server, never interpolated from request input.
        String direction = game.equals("merge2048") ? "DESC" : "ASC";
        return database.query("""
            SELECT submission_id, player_name, result_value, submitted_at FROM leaderboard_entry
            WHERE game = ? AND mode = ? ORDER BY result_value %s, submitted_at, submission_id LIMIT 10
            """.formatted(direction), (row, index) -> new Entry(row.getObject("submission_id", UUID.class),
                row.getString("player_name"), row.getInt("result_value"),
                row.getObject("submitted_at", OffsetDateTime.class)), game, mode);
    }

    @PostMapping("/{game}/{mode}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void submit(@PathVariable String game, @PathVariable String mode, @Valid @RequestBody Submission submission) {
        validateMode(game, mode);
        int maximum = switch (game) {
            case "wordle" -> 6;
            case "merge2048" -> Integer.MAX_VALUE;
            case "sokoban" -> 1000000;
            default -> 86400;
        };
        if (submission.value() > maximum || (game.equals("wordle") && submission.value() < 1)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        try {
            database.update("INSERT INTO leaderboard_entry (submission_id, game, mode, player_name, result_value) VALUES (?, ?, ?, ?, ?)",
                submission.submissionId(), game, mode, submission.playerName().strip(), submission.value());
        } catch (DuplicateKeyException duplicate) {
            // A retried request is safe; reusing an ID for a different result is rejected.
            Integer matches = database.queryForObject("""
                SELECT COUNT(*) FROM leaderboard_entry
                WHERE submission_id = ? AND game = ? AND mode = ? AND player_name = ? AND result_value = ?
                """, Integer.class, submission.submissionId(), game, mode, submission.playerName().strip(), submission.value());
            if (matches == null || matches != 1) throw new ResponseStatusException(HttpStatus.CONFLICT);
        }
    }
}
