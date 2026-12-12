package com.example.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction
import kotlinx.coroutines.flow.Flow

@Dao
interface CanvasDao {

    @Query("SELECT * FROM courses ORDER BY name ASC")
    fun observeCourses(): Flow<List<CourseEntity>>

    @Query(
        """
        SELECT * FROM academic_items
        ORDER BY
            CASE WHEN dueAtMillis IS NULL THEN 1 ELSE 0 END ASC,
            dueAtMillis ASC,
            title ASC
        """
    )
    fun observeItems(): Flow<List<AcademicItemEntity>>

    @Query("SELECT id FROM academic_items WHERE localCompleted = 1")
    suspend fun getLocallyCompletedIds(): List<String>

    @Query("SELECT * FROM courses")
    suspend fun getAllCoursesOnce(): List<CourseEntity>

    @Query("SELECT * FROM academic_items")
    suspend fun getAllItemsOnce(): List<AcademicItemEntity>

    @Query("SELECT * FROM academic_items WHERE id = :itemId LIMIT 1")
    suspend fun getItemById(itemId: String): AcademicItemEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertCourses(courses: List<CourseEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertItems(items: List<AcademicItemEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertItem(item: AcademicItemEntity)

    @Query("DELETE FROM courses")
    suspend fun deleteAllCourses()

    @Query("DELETE FROM academic_items")
    suspend fun deleteAllItems()

    @Query("UPDATE academic_items SET localCompleted = :completed WHERE id = :itemId")
    suspend fun setLocalCompleted(itemId: String, completed: Boolean)

    @Query(
        "UPDATE academic_items SET localCompleted = :localCompleted, canvasSubmitted = :canvasSubmitted, canvasGraded = :canvasGraded WHERE id = :itemId"
    )
    suspend fun setCompletionStatus(
        itemId: String,
        localCompleted: Boolean,
        canvasSubmitted: Boolean,
        canvasGraded: Boolean
    )

    @Transaction
    suspend fun replaceCourses(courses: List<CourseEntity>) {
        deleteAllCourses()
        if (courses.isNotEmpty()) insertCourses(courses)
    }

    @Transaction
    suspend fun replaceItems(items: List<AcademicItemEntity>) {
        deleteAllItems()
        if (items.isNotEmpty()) insertItems(items)
    }

    @Transaction
    suspend fun replaceCache(courses: List<CourseEntity>, items: List<AcademicItemEntity>) {
        deleteAllCourses()
        deleteAllItems()
        if (courses.isNotEmpty()) insertCourses(courses)
        if (items.isNotEmpty()) insertItems(items)
    }

    @Transaction
    suspend fun clearAll() {
        deleteAllCourses()
        deleteAllItems()
        deleteAllAnnouncements()
    }

    // --- Canvas Announcements ---

    @Query("SELECT * FROM announcements ORDER BY postedAtMillis DESC, title ASC")
    fun observeAnnouncements(): Flow<List<AnnouncementEntity>>

    @Query("SELECT * FROM announcements ORDER BY postedAtMillis DESC")
    suspend fun getAllAnnouncementsOnce(): List<AnnouncementEntity>

    @Query("SELECT * FROM announcements WHERE id = :announcementId LIMIT 1")
    suspend fun getAnnouncementById(announcementId: String): AnnouncementEntity?

    @Query("SELECT id FROM announcements WHERE isRead = 1")
    suspend fun getReadAnnouncementIds(): List<String>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAnnouncements(announcements: List<AnnouncementEntity>)

    @Query("DELETE FROM announcements")
    suspend fun deleteAllAnnouncements()

    @Query("UPDATE announcements SET isRead = :read WHERE id = :announcementId")
    suspend fun setAnnouncementRead(announcementId: String, read: Boolean)

    @Query("UPDATE announcements SET isRead = 1")
    suspend fun markAllAnnouncementsRead()

    @Transaction
    suspend fun replaceAnnouncements(announcements: List<AnnouncementEntity>) {
        deleteAllAnnouncements()
        if (announcements.isNotEmpty()) insertAnnouncements(announcements)
    }
}
