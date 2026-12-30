package com.sbacademy.app.data.repository

import com.sbacademy.app.data.model.*
import org.json.JSONArray
import org.json.JSONObject

fun JSONArray.objects() = List(length()) { getJSONObject(it) }
fun JSONObject.rows(name: String) = optJSONArray(name)?.objects().orEmpty()
fun JSONArray.strings() = List(length()) { getString(it) }
fun JSONObject.value(key: String) = if (isNull(key)) "" else getString(key)
fun duration(seconds: Int) = "%02d:%02d".format(seconds / 60, seconds % 60)

fun resultOf(row: JSONObject, title: String, positive: Double): ExamResultSummary {
    val correct = row.getInt(if (row.has("correct_count")) "correct_count" else "correct")
    val wrong = row.getInt(if (row.has("wrong_count")) "wrong_count" else "wrong")
    val skipped = row.getInt(if (row.has("skipped_count")) "skipped_count" else "skipped")
    val total = correct + wrong + skipped
    return ExamResultSummary(title, correct, wrong, skipped, total, duration(row.getInt("duration_seconds")),
        score = row.getString("score"), maxScore = (total * positive).toString().removeSuffix(".0"))
}

class StudentHome(data: JSONObject) {
    val categories = (listOf("All") + data.optJSONArray("categories")?.strings().orEmpty()).distinct()
    private val submitted = data.rows("results").associateBy { it.getString("test_id") }
    private val tests = data.rows("tests")
    val papers = tests.map {
        val id = it.getString("id")
        TestPaperItem(id, it.getString("series_id"), it.getString("title"), 0,
            it.getInt("duration_minutes"), it.getBoolean("is_free_demo"), id in submitted)
    }
    val results = tests.mapNotNull { test ->
        val id = test.getString("id")
        submitted[id]?.let { id to resultOf(it, test.getString("title"), test.getDouble("positive_marks")) }
    }.toMap()
    val boards = tests.filter { it.getBoolean("leaderboard_released") }.map {
        LeaderboardTest(it.getString("id"), it.getString("title"), 0, 0, "—", "—", emptyList())
    }
    private val titles = data.rows("series").associate { it.getString("id") to it.getString("title") }
    val payments = data.rows("payments").map {
        val sid = it.getString("series_id")
        PaymentSubmissionItem(it.getString("id"), sid, titles[sid] ?: "Archived series",
            it.getInt("amount_inr"), it.getString("utr_number"), it.getString("created_at").take(10),
            PaymentStatus.valueOf(it.getString("status").uppercase()), it.value("admin_note"))
    }
    private val granted = data.optJSONArray("access")?.strings().orEmpty().toSet()
    private val pending = payments.filter { it.status == PaymentStatus.PENDING }.map { it.seriesId }.toSet()
    private val grouped = papers.groupBy { it.seriesId }
    val series = data.rows("series").map {
        val id = it.getString("id")
        val category = it.getString("category_name")
        val type = AccessType.valueOf(it.getString("access_type").uppercase())
        val children = grouped[id].orEmpty()
        TestSeriesItem(id, it.getString("title"), category, (listOf(category) + it.getJSONArray("tags").strings()).distinct(),
            type, it.getInt("price_inr"), children.size, it.getInt("duration_minutes"), children.count { t -> t.isCompleted },
            children.any { t -> t.isFreeDemo }, when {
                id in granted || type == AccessType.FREE -> SeriesUnlockStatus.UNLOCKED
                id in pending -> SeriesUnlockStatus.PENDING
                else -> SeriesUnlockStatus.LOCKED
            }, it.getString("description"))
    }
    val settings = data.optJSONObject("settings")?.let {
        PaymentSettings(it.getString("upi_id"), it.getString("payee_name"), instructions = it.getString("instructions"))
    } ?: PaymentSettings()
    val notices = data.rows("notices").map {
        AnnouncementItem(it.getString("id"), it.getString("title"), it.getString("body"), it.getString("created_at").take(10), true)
    }
    val tickets = data.rows("tickets").map {
        it.getString("message") + "\n" + it.value("admin_reply").ifBlank { "Awaiting reply" }
    }
    val bookmarks = data.optJSONArray("bookmarks")?.strings().orEmpty().toSet()
}

fun LeaderboardTest.withScores(rows: JSONArray, uid: String): LeaderboardTest {
    val scores = rows.objects().map {
        val name = it.getString("display_name")
        val correct = it.getInt("correct_count")
        val attempted = correct + it.getInt("wrong_count")
        LeaderboardEntry(it.getInt("rank"), name, name.take(2).uppercase(),
            scoreLabel = it.getString("score"), timeLabel = duration(it.getInt("duration_seconds")),
            accuracyLabel = "${correct * 100 / attempted.coerceAtLeast(1)}%", isYou = it.getString("student_id") == uid)
    }
    val me = scores.find { it.isYou }
    return copy(entries = scores, participants = scores.size, yourRank = me?.rank ?: 0,
        yourAccuracy = me?.accuracyLabel ?: "—", yourScore = me?.scoreLabel ?: "—")
}
