package com.example.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface PersonalNoteDao {

    @Query(
        """
        SELECT * FROM personal_notes
        ORDER BY isCompleted ASC,
                 isPinned DESC,
                 CASE WHEN remindAtMillis IS NULL THEN 1 ELSE 0 END ASC,
                 remindAtMillis ASC,
                 updatedAtMillis DESC
        """
    )
    fun observeAllNotes(): Flow<List<PersonalNoteEntity>>

    @Query("SELECT * FROM personal_notes ORDER BY updatedAtMillis DESC")
    suspend fun getAllNotesOnce(): List<PersonalNoteEntity>

    @Query("SELECT * FROM personal_notes WHERE id = :id LIMIT 1")
    suspend fun getNoteById(id: Long): PersonalNoteEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertNote(note: PersonalNoteEntity): Long

    @Query("UPDATE personal_notes SET isCompleted = :completed, updatedAtMillis = :updatedAtMillis WHERE id = :id")
    suspend fun setCompleted(id: Long, completed: Boolean, updatedAtMillis: Long)

    @Query("UPDATE personal_notes SET isPinned = :pinned, updatedAtMillis = :updatedAtMillis WHERE id = :id")
    suspend fun setPinned(id: Long, pinned: Boolean, updatedAtMillis: Long)

    @Query("DELETE FROM personal_notes WHERE id = :id")
    suspend fun deleteById(id: Long)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertNotes(notes: List<PersonalNoteEntity>): List<Long>

    @Query("DELETE FROM personal_notes")
    suspend fun deleteAllNotes()

    @androidx.room.Transaction
    suspend fun replaceAllNotes(notes: List<PersonalNoteEntity>) {
        deleteAllNotes()
        if (notes.isNotEmpty()) {
            insertNotes(notes)
        }
    }
}
