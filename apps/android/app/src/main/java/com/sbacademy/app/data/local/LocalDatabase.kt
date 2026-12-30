package com.sbacademy.app.data.local

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase

@Entity(tableName = "saved_answers", primaryKeys = ["attemptId", "questionId"])
data class SavedAnswerEntity(
    val attemptId: String,
    val questionId: String,
    val selectedIndex: Int?,
    val markedForReview: Boolean,
    val synced: Boolean = false,
    val updatedAtMs: Long = System.currentTimeMillis()
)

@Entity(tableName = "bookmarked_questions", primaryKeys = ["questionId"])
data class BookmarkEntity(
    val questionId: String,
    val createdAtMs: Long = System.currentTimeMillis()
)

@Dao
interface ExamLocalDao {
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAnswer(entity: SavedAnswerEntity)

    @Query("SELECT * FROM saved_answers WHERE attemptId = :attemptId")
    suspend fun getAnswersForAttempt(attemptId: String): List<SavedAnswerEntity>

    @Query("SELECT * FROM saved_answers WHERE synced = 0")
    suspend fun getPendingSyncAnswers(): List<SavedAnswerEntity>

    @Query("UPDATE saved_answers SET synced = 1 WHERE attemptId = :attemptId AND questionId = :questionId")
    suspend fun markSynced(attemptId: String, questionId: String)

    @Query("SELECT questionId FROM bookmarked_questions")
    suspend fun getBookmarkedIds(): List<String>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun addBookmark(entity: BookmarkEntity)

    @Query("DELETE FROM bookmarked_questions WHERE questionId = :questionId")
    suspend fun removeBookmark(questionId: String)
}

@Database(
    entities = [SavedAnswerEntity::class, BookmarkEntity::class],
    version = 1,
    exportSchema = false
)
abstract class SbLocalDatabase : RoomDatabase() {
    abstract fun examLocalDao(): ExamLocalDao

    companion object {
        @Volatile
        private var INSTANCE: SbLocalDatabase? = null

        fun getInstance(context: Context): SbLocalDatabase =
            INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    SbLocalDatabase::class.java,
                    "sb_academy_local.db"
                ).build().also { INSTANCE = it }
            }
    }
}
