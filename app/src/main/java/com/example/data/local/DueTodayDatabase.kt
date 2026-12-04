package com.example.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase

@Database(
    entities = [
        CourseEntity::class,
        AcademicItemEntity::class,
        ClassSessionEntity::class,
        PersonalNoteEntity::class
    ],
    version = 3,
    exportSchema = false
)
abstract class DueTodayDatabase : RoomDatabase() {
    abstract fun canvasDao(): CanvasDao
    abstract fun classScheduleDao(): ClassScheduleDao
    abstract fun personalNoteDao(): PersonalNoteDao

    companion object {
        @Volatile
        private var INSTANCE: DueTodayDatabase? = null

        private val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `personal_notes` (
                        `id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
                        `title` TEXT NOT NULL,
                        `body` TEXT NOT NULL,
                        `remindAtMillis` INTEGER,
                        `isCompleted` INTEGER NOT NULL,
                        `isPinned` INTEGER NOT NULL,
                        `colorIndex` INTEGER NOT NULL,
                        `createdAtMillis` INTEGER NOT NULL,
                        `updatedAtMillis` INTEGER NOT NULL
                    )
                    """.trimIndent()
                )
            }
        }

        private val MIGRATION_2_3 = object : Migration(2, 3) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE `courses` ADD COLUMN `currentScore` REAL")
                db.execSQL("ALTER TABLE `courses` ADD COLUMN `currentGrade` TEXT")
            }
        }

        fun getInstance(context: Context): DueTodayDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    DueTodayDatabase::class.java,
                    "duetoday_canvas_cache.db"
                )
                    .addMigrations(MIGRATION_1_2, MIGRATION_2_3)
                    .fallbackToDestructiveMigrationOnDowngrade(dropAllTables = true)
                    .build()
                    .also { INSTANCE = it }
            }
        }
    }
}
