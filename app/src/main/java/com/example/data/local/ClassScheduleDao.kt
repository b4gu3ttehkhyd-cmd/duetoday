package com.example.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface ClassScheduleDao {

    @Query("SELECT * FROM class_sessions ORDER BY dayOfWeek ASC, startMinuteOfDay ASC, className ASC")
    fun observeAllSessions(): Flow<List<ClassSessionEntity>>

    @Query("SELECT * FROM class_sessions ORDER BY dayOfWeek ASC, startMinuteOfDay ASC, className ASC")
    suspend fun getAllSessionsOnce(): List<ClassSessionEntity>

    @Query("SELECT * FROM class_sessions WHERE dayOfWeek = :dayOfWeek ORDER BY startMinuteOfDay ASC, className ASC")
    suspend fun getSessionsForDayOnce(dayOfWeek: Int): List<ClassSessionEntity>

    @Query("SELECT * FROM class_sessions WHERE id = :id LIMIT 1")
    suspend fun getSessionById(id: Long): ClassSessionEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSessions(sessions: List<ClassSessionEntity>): List<Long>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertSession(session: ClassSessionEntity): Long

    @Query("DELETE FROM class_sessions WHERE id = :id")
    suspend fun deleteById(id: Long)

    @Query("DELETE FROM class_sessions")
    suspend fun deleteAllSessions()

    @androidx.room.Transaction
    suspend fun replaceAllSessions(sessions: List<ClassSessionEntity>) {
        deleteAllSessions()
        if (sessions.isNotEmpty()) {
            insertSessions(sessions)
        }
    }
}
