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
    val updatedAtMillis: Long = 0L,
    val selectedModel: AiModelChoice = AiModelChoice.AUTO,
    val lastUsedModel: AiModelChoice? = null
)

data class CircleModelRecommendation(
    val recommendedChoice: AiModelChoice,
    val message: String,
    val actionLabel: String?,
    val isUpgradeTip: Boolean
)

private val CIRCLE_DEEP_REGEX = Regex(
    """\b(prove|proof|derive|derivation|theorem|lemma|calculus|integral|derivative|differential|limit|matrix|eigen|vector|physics|kinematics|thermodynamics|quantum|organic\s+chemistry|stoichiometry|algorithm|debug|stack\s*trace|complexity|recursion|python|java|kotlin|c\+\+|javascript|typescript|sql|ap\s|ib\s|sat\s|dse\s)\b""",
    RegexOption.IGNORE_CASE
)

private val CIRCLE_SIMPLE_REGEX = Regex(
    """\b(translate|grammar|spell|spelling|summarize|summary|paraphrase|rewrite|reword|meaning|define|synonym|antonym)\b""",
    RegexOption.IGNORE_CASE
)

fun recommendCircleToSearchModel(
    selectedModel: AiModelChoice,
    accessStatus: AiAccessStatus,
    questionText: String = ""
): CircleModelRecommendation {
    if (accessStatus.isUsingCircleTrial) {
        val left = accessStatus.circleTrialRemaining
        return CircleModelRecommendation(
            recommendedChoice = AiModelChoice.FLASH_38,
            message = "Free Trial (3.8 Flash) · $left/${accessStatus.circleTrialLimit} Circle to Search messages left",
            actionLabel = null,
            isUpgradeTip = false
        )
    }
    val effectiveSelected = selectedModel.effectiveFor(accessStatus)
    val q = questionText.trim()
    val isDeep = q.isNotEmpty() && CIRCLE_DEEP_REGEX.containsMatchIn(q)
    val isSimpleText = q.isNotEmpty() && !isDeep && CIRCLE_SIMPLE_REGEX.containsMatchIn(q)

    val neonUnlocked = AiModelChoice.NEON.isAllowedFor(accessStatus)
    val hydrogenUnlocked = AiModelChoice.HYDROGEN.isAllowedFor(accessStatus)
    val flashUnlocked = AiModelChoice.FLASH_38.isAllowedFor(accessStatus)

    if (isDeep) {
        if (effectiveSelected == AiModelChoice.NEON) {
            return CircleModelRecommendation(
                recommendedChoice = AiModelChoice.NEON,
                message = "Best match · 4 Neon handles tough proofs, calculus & code",
                actionLabel = null,
                isUpgradeTip = false
            )
        }
        if (effectiveSelected == AiModelChoice.AUTO && neonUnlocked) {
            return CircleModelRecommendation(
                recommendedChoice = AiModelChoice.NEON,
                message = "Auto will route this to 4 Neon for deep reasoning",
                actionLabel = null,
                isUpgradeTip = false
            )
        }
        return if (neonUnlocked) {
            CircleModelRecommendation(
                recommendedChoice = AiModelChoice.NEON,
                message = "Better for proofs, calculus & code: 4 Neon",
                actionLabel = "Use 4 Neon",
                isUpgradeTip = true
            )
        } else if (hydrogenUnlocked && effectiveSelected != AiModelChoice.HYDROGEN) {
            CircleModelRecommendation(
                recommendedChoice = AiModelChoice.HYDROGEN,
                message = "Better than Flash for hard STEM: 4 Hydrogen",
                actionLabel = "Use 4 Hydrogen",
                isUpgradeTip = true
            )
        } else {
            CircleModelRecommendation(
                recommendedChoice = AiModelChoice.NEON,
                message = "Tip: 4 Neon (HK$20 pack) is strongest for tough proofs & code",
                actionLabel = null,
                isUpgradeTip = true
            )
        }
    }

    if (isSimpleText && effectiveSelected == AiModelChoice.NEON && (hydrogenUnlocked || flashUnlocked)) {
        val target = if (flashUnlocked) AiModelChoice.FLASH_38 else AiModelChoice.HYDROGEN
        return CircleModelRecommendation(
            recommendedChoice = target,
            message = "Save Neon quota · ${target.shortLabel} is faster for quick text/vocab",
            actionLabel = "Use ${target.shortLabel}",
            isUpgradeTip = true
        )
    }

    return when (effectiveSelected) {
        AiModelChoice.FLASH_38 -> {
            when {
                hydrogenUnlocked -> CircleModelRecommendation(
                    recommendedChoice = AiModelChoice.HYDROGEN,
                    message = "Recommended for screen math & worksheets: 4 Hydrogen",
                    actionLabel = "Use 4 Hydrogen",
                    isUpgradeTip = true
                )
                neonUnlocked -> CircleModelRecommendation(
                    recommendedChoice = AiModelChoice.NEON,
                    message = "Better accuracy on tough screenshots: 4 Neon",
                    actionLabel = "Use 4 Neon",
                    isUpgradeTip = true
                )
                else -> CircleModelRecommendation(
                    recommendedChoice = AiModelChoice.HYDROGEN,
                    message = "Tip: 4 Hydrogen (HK$15 pack) gives higher math & diagram accuracy",
                    actionLabel = null,
                    isUpgradeTip = true
                )
            }
        }

        AiModelChoice.AUTO -> {
            val routeHint = when {
                hydrogenUnlocked && neonUnlocked ->
                    "Auto · Uses 4 Hydrogen for math/screens & 4 Neon for hard proofs"
                hydrogenUnlocked ->
                    "Auto · Uses 4 Hydrogen for math/worksheets & 3.8 Flash for quick Q&A"
                neonUnlocked ->
                    "Auto · Uses 4 Neon for math/screens & 3.8 Flash for quick Q&A"
                else ->
                    "Auto · Using your active pack (add 4 Hydrogen for sharper screen math)"
            }
            CircleModelRecommendation(
                recommendedChoice = AiModelChoice.AUTO,
                message = routeHint,
                actionLabel = null,
                isUpgradeTip = false
            )
        }

        AiModelChoice.HYDROGEN -> {
            if (neonUnlocked) {
                CircleModelRecommendation(
                    recommendedChoice = AiModelChoice.HYDROGEN,
                    message = "Great pick for math & diagrams · Need max power? Try 4 Neon",
                    actionLabel = "4 Neon",
                    isUpgradeTip = false
                )
            } else {
                CircleModelRecommendation(
                    recommendedChoice = AiModelChoice.HYDROGEN,
                    message = "Best all-round pick for Circle to Search math & worksheets",
                    actionLabel = null,
                    isUpgradeTip = false
                )
            }
        }

        AiModelChoice.NEON -> {
            if (hydrogenUnlocked) {
                CircleModelRecommendation(
                    recommendedChoice = AiModelChoice.NEON,
                    message = "Max accuracy active · Switch to Auto to save Neon requests",
                    actionLabel = "Use Auto",
                    isUpgradeTip = false
                )
            } else {
                CircleModelRecommendation(
                    recommendedChoice = AiModelChoice.NEON,
                    message = "Max reasoning active · Top accuracy for hard problems",
                    actionLabel = null,
                    isUpgradeTip = false
                )
            }
        }
    }
}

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

    fun setSelectedModel(choice: AiModelChoice) {
        latestSelectedModel = choice
        _state.update { it.copy(selectedModel = choice) }
    }

    fun resetStopped() {
        _state.update {
            it.copy(
                isRunning = false,
                isAnalyzing = false,
                hasCustomRegion = false,
                statusText = "",
                latestAnswer = "",
                lastUsedModel = null,
                errorMessage = null
            )
        }
    }

    fun clearForSignOut() {
        latestWorkspaceContext = ""
        latestAiAccessStatus = AiAccessStatus()
        latestAiSubscription = null
        latestSelectedModel = AiModelChoice.AUTO
        _state.value = ScreenAssistUiState()
    }
}
