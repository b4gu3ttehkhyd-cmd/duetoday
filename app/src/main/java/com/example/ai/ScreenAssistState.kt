package com.example.ai

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

data class ScreenAssistUiState(
    val isRunning: Boolean = false,
    val isAnalyzing: Boolean = false,
    val hasCustomRegion: Boolean = false,
    val statusText: String = "",
    val latestAnswer: String = "",
    val errorMessage: String? = null,
    val updatedAtMillis: Long = 0L
)

object ScreenAssistStateHolder {
    private val _state = MutableStateFlow(ScreenAssistUiState())
    val state: StateFlow<ScreenAssistUiState> = _state.asStateFlow()

    @Volatile
    var latestWorkspaceContext: String = ""

    fun update(transform: (ScreenAssistUiState) -> ScreenAssistUiState) {
        _state.update(transform)
    }

    fun resetStopped() {
        _state.update {
            it.copy(
                isRunning = false,
                isAnalyzing = false,
                hasCustomRegion = false,
                statusText = "",
                errorMessage = null
            )
        }
    }
}
