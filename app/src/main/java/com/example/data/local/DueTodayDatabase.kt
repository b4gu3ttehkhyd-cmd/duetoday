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
        PersonalNoteEntity::class,
        AnnouncementEntity::class
    ],
    version = 7,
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

        private val MIGRATION_3_4 = object : Migration(3, 4) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `announcements` (
                        `id` TEXT NOT NULL,
                        `courseId` TEXT NOT NULL,
                        `courseName` TEXT NOT NULL,
                        `courseColorIndex` INTEGER NOT NULL,
                        `title` TEXT NOT NULL,
                        `messagePlain` TEXT NOT NULL,
                        `authorName` TEXT NOT NULL,
                        `postedAtMillis` INTEGER NOT NULL,
                        `htmlUrl` TEXT,
                        `isRead` INTEGER NOT NULL,
                        `syncedAtMillis` INTEGER NOT NULL,
                        PRIMARY KEY(`id`)
                    )
                    """.trimIndent()
                )
            }
        }

        private val MIGRATION_4_5 = object : Migration(4, 5) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE `academic_items` ADD COLUMN `canvasLate` INTEGER NOT NULL DEFAULT 0")
            }
        }

        private val MIGRATION_5_6 = object : Migration(5, 6) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE `academic_items` ADD COLUMN `score` REAL")
                db.execSQL("ALTER TABLE `academic_items` ADD COLUMN `grade` TEXT")
                db.execSQL("ALTER TABLE `academic_items` ADD COLUMN `gradedAtMillis` INTEGER")
                db.execSQL("ALTER TABLE `academic_items` ADD COLUMN `teacherCommentsJson` TEXT NOT NULL DEFAULT ''")
            }
        }

        private val MIGRATION_6_7 = object : Migration(6, 7) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE `personal_notes` ADD COLUMN `reminderRecurrence` TEXT")
                db.execSQL("ALTER TABLE `personal_notes` ADD COLUMN `reminderStartMillis` INTEGER")
                db.execSQL("ALTER TABLE `personal_notes` ADD COLUMN `reminderEndMillis` INTEGER")
                db.execSQL("ALTER TABLE `personal_notes` ADD COLUMN `reminderMinuteOfDay` INTEGER")
            }
        }

        fun getInstance(context: Context): DueTodayDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    DueTodayDatabase::class.java,
                    "duetoday_canvas_cache.db"
                )
                    .addMigrations(
                        MIGRATION_1_2,
                        MIGRATION_2_3,
                        MIGRATION_3_4,
                        MIGRATION_4_5,
                        MIGRATION_5_6,
                        MIGRATION_6_7
                    )
                    .fallbackToDestructiveMigrationOnDowngrade(dropAllTables = true)
                    .build()
                    .also { INSTANCE = it }
            }
        }
    }
}
