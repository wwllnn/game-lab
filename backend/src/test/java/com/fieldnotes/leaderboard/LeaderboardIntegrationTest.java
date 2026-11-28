package com.fieldnotes.leaderboard;

import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:leaderboard-test;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
class LeaderboardIntegrationTest {
    @Autowired MockMvc api;
    @Autowired JdbcTemplate database;

    @BeforeEach void clear() { database.update("DELETE FROM leaderboard_entry"); }

    @Test void allowsGitHubPagesAndRejectsOtherOrigins() throws Exception {
        api.perform(options("/api/leaderboards/minesweeper/beginner")
            .header("Origin", "https://wwllnn.github.io")
            .header("Access-Control-Request-Method", "POST")
            .header("Access-Control-Request-Headers", "content-type"))
            .andExpect(status().isOk())
            .andExpect(header().string("Access-Control-Allow-Origin", "https://wwllnn.github.io"));
        api.perform(options("/api/leaderboards/minesweeper/beginner")
            .header("Origin", "https://example.com")
            .header("Access-Control-Request-Method", "POST"))
            .andExpect(status().isForbidden());
    }

    private String body(UUID id, String name, int value) {
        return """
            {"submissionId":"%s","playerName":"%s","value":%d}
            """.formatted(id, name, value);
    }

    private void submit(String route, String name, int value) throws Exception {
        api.perform(post("/api/leaderboards/" + route).contentType(MediaType.APPLICATION_JSON)
            .content(body(UUID.randomUUID(), name, value))).andExpect(status().isNoContent());
    }

    @Test void ranksFastestFirstAndSeparatesGamesAndModes() throws Exception {
        submit("minesweeper/beginner", "Slow", 90);
        submit("minesweeper/beginner", "Fast", 12);
        submit("minesweeper/expert", "Expert", 1);
        submit("sudoku/easy", "Sudoku", 1);
        api.perform(get("/api/leaderboards/minesweeper/beginner"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2))
            .andExpect(jsonPath("$[0].playerName").value("Fast"))
            .andExpect(jsonPath("$[0].value").value(12));
        assertThat(database.queryForObject("SELECT COUNT(*) FROM leaderboard_entry", Integer.class)).isEqualTo(4);
    }

    @Test void highestScoreWinsAndResultsAreLimitedToTen() throws Exception {
        for (int score = 0; score < 12; score++) submit("merge2048/2048", "Player", score * 100);
        api.perform(get("/api/leaderboards/merge2048/2048"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(10))
            .andExpect(jsonPath("$[0].value").value(1100))
            .andExpect(jsonPath("$[9].value").value(200));
    }

    @Test void retriesAreIdempotentAndConflictingIdsAreRejected() throws Exception {
        UUID id = UUID.randomUUID();
        for (int retry = 0; retry < 2; retry++) {
            api.perform(post("/api/leaderboards/wordle/5").contentType(MediaType.APPLICATION_JSON)
                .content(body(id, "Player", 3))).andExpect(status().isNoContent());
        }
        api.perform(post("/api/leaderboards/wordle/5").contentType(MediaType.APPLICATION_JSON)
            .content(body(id, "Player", 1))).andExpect(status().isConflict());
        assertThat(database.queryForObject("SELECT COUNT(*) FROM leaderboard_entry", Integer.class)).isEqualTo(1);
    }

    @Test void acceptsEveryGameAndSeparatesHintedPuzzles() throws Exception {
        for (String route : new String[] { "minesweeper/expert", "wordle/7", "merge2048/512",
                "sudoku/hard", "sudoku/hard-assisted", "nonograms/15-3-0", "nonograms/15-3-0-assisted",
                "colorlink/59", "sokoban/15", "solitaire/3" }) {
            submit(route, "Player", 3);
            api.perform(get("/api/leaderboards/" + route)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));
        }
    }

    @Test void validatesNicknamesValuesAndRoutes() throws Exception {
        for (String name : new String[] { "", " bad", "<script>", "NameThatIsFarTooLongForThisBoard" }) {
            api.perform(post("/api/leaderboards/minesweeper/beginner").contentType(MediaType.APPLICATION_JSON)
                .content(body(UUID.randomUUID(), name, 12))).andExpect(status().isBadRequest());
        }
        for (int value : new int[] { -1, 0, 7 }) {
            api.perform(post("/api/leaderboards/wordle/5").contentType(MediaType.APPLICATION_JSON)
                .content(body(UUID.randomUUID(), "Player", value))).andExpect(status().isBadRequest());
        }
        api.perform(post("/api/leaderboards/sudoku/easy").contentType(MediaType.APPLICATION_JSON)
            .content(body(UUID.randomUUID(), "Player", 86401))).andExpect(status().isBadRequest());
        for (String route : new String[] { "unknown/easy", "wordle/8", "minesweeper/unknown", "sokoban/16" }) {
            api.perform(get("/api/leaderboards/" + route)).andExpect(status().isNotFound());
        }
        api.perform(post("/api/leaderboards/wordle/5").contentType(MediaType.APPLICATION_JSON)
            .content("{}")).andExpect(status().isBadRequest());
    }
}
