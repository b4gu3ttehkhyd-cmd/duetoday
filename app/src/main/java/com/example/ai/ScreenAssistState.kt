package com.example.ai

import com.example.data.cloud.AiAccessStatus
import com.example.data.cloud.AiModelChoice
import com.example.data.cloud.CloudAiSubscription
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

    @Volatile
    var latestAiAccessStatus: AiAccessStatus = AiAccessStatus()

    @Volatile
    var latestAiSubscription: CloudAiSubscription? = null

    @Volatile
    var latestSelectedModel: AiModelChoice = AiModelChoice.AUTO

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
