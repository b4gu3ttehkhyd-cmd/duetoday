package com.example.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(
    entities = [
        CourseEntity::class,
        AcademicItemEntity::class,
        ClassSessionEntity::class
    ],
    version = 1,
    exportSchema = false
)
abstract class DueTodayDatabase : RoomDatabase() {
    abstract fun canvasDao(): CanvasDao
    abstract fun classScheduleDao(): ClassScheduleDao

    companion object {
        @Volatile
        private var INSTANCE: DueTodayDatabase? = null

        fun getInstance(context: Context): DueTodayDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    DueTodayDatabase::class.java,
                    "duetoday_canvas_cache.db"
                ).build().also { INSTANCE = it }
            }
        }
    }
}
