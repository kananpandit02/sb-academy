package com.sbacademy.app.data.model

import kotlinx.serialization.Serializable

enum class AccessType { FREE, PAID }
enum class SeriesUnlockStatus { LOCKED, PENDING, UNLOCKED }
enum class PaymentStatus { PENDING, APPROVED, REJECTED }

@Serializable
data class StudentUser(
    val id: String,
    val fullName: String,
    val email: String,
    val avatarUrl: String? = null
) {
    val initials: String
        get() = fullName
            .split(" ")
            .filter { it.isNotBlank() }
            .take(2)
            .joinToString("") { it.first().uppercase() }
            .ifEmpty { "SB" }
}

data class TestSeriesItem(
    val id: String,
    val title: String,
    val category: String,
    val tags: List<String>,
    val accessType: AccessType,
    val priceInr: Int,
    val testsCount: Int,
    val durationMinutes: Int,
    val completedCount: Int,
    val hasFreeDemo: Boolean,
    val unlockStatus: SeriesUnlockStatus,
    val description: String
)

data class TestPaperItem(
    val id: String,
    val seriesId: String,
    val title: String,
    val questionsCount: Int,
    val durationMinutes: Int,
    val isFreeDemo: Boolean = false,
    val isCompleted: Boolean = false
)

data class QuestionItem(
    val id: String,
    val topic: String,
    val prompt: String,
    val options: List<String>,
    val correctIndex: Int,
    val explanation: String
)

data class PaymentSubmissionItem(
    val id: String,
    val seriesId: String,
    val seriesTitle: String,
    val amountInr: Int,
    val utrNumber: String,
    val dateLabel: String,
    val status: PaymentStatus,
    val adminNote: String
)

data class PaymentSettings(
    val upiId: String = "sbacademy@upi",
    val payeeName: String = "SΣB Academy",
    val qrImageUrl: String? = null,
    val instructions: String = "Pay the exact amount, then attach screenshot and 12-digit UTR."
)

data class ExamResultSummary(
    val testTitle: String,
    val correct: Int,
    val wrong: Int,
    val skipped: Int,
    val total: Int,
    val timeUsed: String,
    val rank: Int = 12,
    val percentileLabel: String = "Top 8%"
) {
    val score: Int get() = (correct * 4) - wrong
    val maxScore: Int get() = total * 4
    val accuracyPercent: Int get() = if (total > 0) (correct * 100) / total else 0
}

data class LeaderboardEntry(
    val rank: Int,
    val name: String,
    val initials: String,
    val avatarUrl: String? = null,
    val scoreLabel: String,
    val timeLabel: String,
    val accuracyLabel: String,
    val isYou: Boolean = false
)

data class LeaderboardTest(
    val testId: String,
    val name: String,
    val participants: Int,
    val yourRank: Int,
    val yourScore: String,
    val yourAccuracy: String,
    val entries: List<LeaderboardEntry>
)

data class AnnouncementItem(
    val id: String,
    val title: String,
    val body: String,
    val timeLabel: String,
    val unread: Boolean
)

data class FaqItem(
    val question: String,
    val answer: String
)
