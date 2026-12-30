package com.sbacademy.app.data.repository

import com.sbacademy.app.data.model.AccessType
import com.sbacademy.app.data.model.AnnouncementItem
import com.sbacademy.app.data.model.FaqItem
import com.sbacademy.app.data.model.LeaderboardEntry
import com.sbacademy.app.data.model.LeaderboardTest
import com.sbacademy.app.data.model.PaymentStatus
import com.sbacademy.app.data.model.PaymentSubmissionItem
import com.sbacademy.app.data.model.QuestionItem
import com.sbacademy.app.data.model.SeriesUnlockStatus
import com.sbacademy.app.data.model.StudentUser
import com.sbacademy.app.data.model.TestPaperItem
import com.sbacademy.app.data.model.TestSeriesItem

object SampleData {
    val defaultUser = StudentUser(
        id = "demo-aarav",
        fullName = "Aarav Das",
        email = "aarav.das@gmail.com",
        avatarUrl = null
    )

    val categories = listOf("All", "Class 10", "Class 11", "Class 12", "WBJEE", "JEE", "Boards")

    val series = listOf(
        TestSeriesItem(
            id = "s-c12-free",
            title = "HS Class 12 Math Starter",
            category = "Class 12",
            tags = listOf("Class 12", "Boards"),
            accessType = AccessType.FREE,
            priceInr = 0,
            testsCount = 5,
            durationMinutes = 45,
            completedCount = 2,
            hasFreeDemo = true,
            unlockStatus = SeriesUnlockStatus.UNLOCKED,
            description = "Curated chapter-wise free practice tests covering Relations, Matrices, Continuity & Integrals."
        ),
        TestSeriesItem(
            id = "s-c10-free",
            title = "Madhyamik Class 10 Mock",
            category = "Class 10",
            tags = listOf("Class 10", "Boards"),
            accessType = AccessType.FREE,
            priceInr = 0,
            testsCount = 4,
            durationMinutes = 60,
            completedCount = 1,
            hasFreeDemo = true,
            unlockStatus = SeriesUnlockStatus.UNLOCKED,
            description = "Free board-pattern mock tests with instant auto-scoring and step-by-step solutions."
        ),
        TestSeriesItem(
            id = "s-wbjee",
            title = "WBJEE 2026 Mega Test Series",
            category = "WBJEE",
            tags = listOf("WBJEE", "Class 12"),
            accessType = AccessType.PAID,
            priceInr = 199,
            testsCount = 15,
            durationMinutes = 90,
            completedCount = 0,
            hasFreeDemo = true,
            unlockStatus = SeriesUnlockStatus.LOCKED,
            description = "15 full-length exam-pattern CBT tests with rank prediction, topic analytics & detailed solutions."
        ),
        TestSeriesItem(
            id = "s-jee",
            title = "JEE Main Mathematics Pro",
            category = "JEE",
            tags = listOf("JEE", "Class 12"),
            accessType = AccessType.PAID,
            priceInr = 299,
            testsCount = 20,
            durationMinutes = 60,
            completedCount = 4,
            hasFreeDemo = true,
            unlockStatus = SeriesUnlockStatus.UNLOCKED,
            description = "High-difficulty JEE Main mock tests with negative marking simulation and solution breakdowns."
        ),
        TestSeriesItem(
            id = "s-c11-paid",
            title = "Class 11 Full Syllabus Series",
            category = "Class 11",
            tags = listOf("Class 11", "Boards"),
            accessType = AccessType.PAID,
            priceInr = 149,
            testsCount = 10,
            durationMinutes = 60,
            completedCount = 0,
            hasFreeDemo = true,
            unlockStatus = SeriesUnlockStatus.PENDING,
            description = "Complete Trigonometry, Coordinate Geometry, Limits & Probability test pack."
        )
    )

    fun testsForSeries(series: TestSeriesItem): List<TestPaperItem> = listOf(
        TestPaperItem("t-1-${series.id}", series.id, "Test 1 — Foundation Demo", 30, 45, isFreeDemo = true, isCompleted = false),
        TestPaperItem("t-2-${series.id}", series.id, "Test 2 — Calculus Core", 40, 60, isCompleted = series.completedCount >= 1),
        TestPaperItem("t-3-${series.id}", series.id, "Test 3 — Matrices & Vectors", 40, 60, isCompleted = series.completedCount >= 2),
        TestPaperItem("t-4-${series.id}", series.id, "Test 4 — Full Syllabus Mock 1", 50, 90, isCompleted = false)
    )

    val questions = listOf(
        QuestionItem("q1", "Calculus", "If f(x) = x² + 3x + 2, what is the value of f′(2)?", listOf("5", "7", "9", "12"), 1, "f′(x) = 2x + 3, so f′(2) = 2(2) + 3 = 7."),
        QuestionItem("q2", "Calculus", "Evaluate the definite integral: ∫₀² (3x²) dx", listOf("4", "6", "8", "12"), 2, "Antiderivative is x³. Evaluating from 0 to 2 gives 2³ − 0³ = 8."),
        QuestionItem("q3", "Matrices", "For a 2×2 matrix A = [[3, 1], [2, 4]], what is det(A)?", listOf("10", "12", "14", "8"), 0, "det(A) = (3×4) − (1×2) = 12 − 2 = 10."),
        QuestionItem("q4", "Limits", "What is lim(x→0) (sin 5x) / x ?", listOf("0", "1", "5", "1/5"), 2, "Using standard limit lim(u→0) sin(u)/u = 1, answer is 5."),
        QuestionItem("q5", "Quadratics", "The sum of the roots of 2x² − 10x + 7 = 0 is:", listOf("7/2", "5", "−5", "10"), 1, "Sum of roots = −b/a = 10/2 = 5.")
    )

    val payments = listOf(
        PaymentSubmissionItem("pay-101", "s-c11-paid", "Class 11 Full Syllabus Series", 149, "436512908411", "Today, 6:40 PM", PaymentStatus.PENDING, "Admin is verifying your screenshot & UTR."),
        PaymentSubmissionItem("pay-102", "s-jee", "JEE Main Mathematics Pro", 299, "436100239845", "24 Dec 2026", PaymentStatus.APPROVED, "Verified by Admin. Series unlocked."),
        PaymentSubmissionItem("pay-103", "s-wbjee", "WBJEE 2026 Mega Test Series", 199, "435998112004", "20 Dec 2026", PaymentStatus.REJECTED, "Screenshot blurry — UTR could not be matched. Please re-submit.")
    )

    val announcements = listOf(
        AnnouncementItem("a1", "WBJEE 2026 Mock #1 Live!", "Attempt the free demo test before Sunday 8 PM to see your live rank.", "2h ago", true),
        AnnouncementItem("a2", "HS Class 12 Integral Solutions Added", "Detailed step-by-step solutions are now available inside the Result screen.", "1d ago", true),
        AnnouncementItem("a3", "UPI Verification Window", "Manual payment proofs are verified daily between 9 AM and 10 PM.", "3d ago", false)
    )

    val leaderboards = listOf(
        LeaderboardTest(
            testId = "lb-wbjee-1",
            name = "WBJEE Mock #1",
            participants = 428,
            yourRank = 12,
            yourScore = "15/20",
            yourAccuracy = "80%",
            entries = listOf(
                LeaderboardEntry(1, "Riya Sen", "RS", null, "20/20", "06:12", "100%"),
                LeaderboardEntry(2, "Subham Paul", "SP", null, "19/20", "07:05", "95%"),
                LeaderboardEntry(3, "Ananya Roy", "AR", null, "19/20", "07:48", "95%"),
                LeaderboardEntry(4, "Debjit Ghosh", "DG", null, "18/20", "08:02", "90%"),
                LeaderboardEntry(5, "Priya Mondal", "PM", null, "18/20", "08:30", "90%")
            )
        ),
        LeaderboardTest(
            testId = "lb-calc",
            name = "Calculus Core",
            participants = 312,
            yourRank = 7,
            yourScore = "18/20",
            yourAccuracy = "90%",
            entries = listOf(
                LeaderboardEntry(1, "Subham Paul", "SP", null, "20/20", "05:44", "100%"),
                LeaderboardEntry(2, "Tanmoy Das", "TD", null, "20/20", "06:19", "100%"),
                LeaderboardEntry(3, "Riya Sen", "RS", null, "19/20", "06:55", "95%"),
                LeaderboardEntry(4, "Koushik Bose", "KB", null, "19/20", "07:10", "95%"),
                LeaderboardEntry(5, "Sreya Dey", "SD", null, "18/20", "07:42", "90%")
            )
        ),
        LeaderboardTest(
            testId = "lb-mat",
            name = "Matrices & Vectors",
            participants = 265,
            yourRank = 3,
            yourScore = "19/20",
            yourAccuracy = "95%",
            entries = listOf(
                LeaderboardEntry(1, "Ananya Roy", "AR", null, "20/20", "06:01", "100%"),
                LeaderboardEntry(2, "Debjit Ghosh", "DG", null, "19/20", "06:28", "95%"),
                LeaderboardEntry(3, "Aarav Das (You)", "AD", null, "19/20", "06:50", "95%", isYou = true),
                LeaderboardEntry(4, "Priya Mondal", "PM", null, "18/20", "07:15", "90%"),
                LeaderboardEntry(5, "Riya Sen", "RS", null, "18/20", "07:38", "90%")
            )
        )
    )

    val faqs = listOf(
        FaqItem("How long does UPI payment verification take?", "Payments submitted with a clear screenshot and valid 12-digit UTR are verified manually by Admin daily between 9 AM and 10 PM (usually within 1–3 hours)."),
        FaqItem("My payment was rejected. What should I do?", "Open the Payments tab to read the exact rejection reason (e.g., blurry screenshot or mismatched UTR) and tap \"Re-submit Proof\"."),
        FaqItem("What if my internet disconnects during an exam?", "Your selected answers are saved locally on your phone immediately and auto-sync when your connection returns. The server timer continues normally."),
        FaqItem("Can I sign in without a password?", "Yes! SΣB Academy uses direct 1-tap Google Sign-In. No password or long registration form is needed."),
        FaqItem("Can I try a Paid Test Series before paying?", "Yes, series with \"1 Free Demo\" let you attempt one test free before unlocking the full pack via UPI QR.")
    )
}
