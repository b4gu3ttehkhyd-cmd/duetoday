package com.example.ui.components

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.ContentTransform
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.onLongClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.example.ui.theme.DueTodayMotion
import com.example.ui.theme.rememberReducedMotionEnabled
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

/**
 * Shared button feedback primitives aligned with DueToday's existing motion system:
 * - Fast non-linear easing (200-300ms entrances, faster 120-160ms exits)
 * - Reverse close/cancel
 * - Full reduced-motion support
 * - Accessible keyboard and TalkBack semantics
 */
enum class AsyncButtonPhase {
    IDLE,
    BUSY,
    SUCCESS;

    /** Prevents double-submit while an async action is running or displaying its brief confirmation. */
    val isInteractive: Boolean
        get() = this == IDLE
}

/**
 * Pure state-transition resolver for [rememberAsyncButtonPhase]:
 * busy -> BUSY; finished without error -> SUCCESS; error -> IDLE (usable recovery).
 */
fun resolveNextAsyncButtonPhase(
    wasBusy: Boolean,
    isBusy: Boolean,
    hasError: Boolean
): AsyncButtonPhase = when {
    isBusy -> AsyncButtonPhase.BUSY
    wasBusy && !hasError -> AsyncButtonPhase.SUCCESS
    else -> AsyncButtonPhase.IDLE
}

/**
 * Tracks an async flag (`isBusy`) and automatically plays a brief checkmark (`SUCCESS`) phase
 * when `isBusy` finishes without `hasError`, before returning cleanly to `IDLE`.
 * If `hasError` is true when `isBusy` finishes, returns immediately to `IDLE` so the user can retry.
 */
@Composable
fun rememberAsyncButtonPhase(
    isBusy: Boolean,
    hasError: Boolean = false,
    successDurationMs: Long = 1150L
): AsyncButtonPhase {
    var phase by remember { mutableStateOf(if (isBusy) AsyncButtonPhase.BUSY else AsyncButtonPhase.IDLE) }
    var wasBusy by remember { mutableStateOf(isBusy) }

    LaunchedEffect(isBusy, hasError) {
        val next = resolveNextAsyncButtonPhase(wasBusy = wasBusy, isBusy = isBusy, hasError = hasError)
        wasBusy = isBusy
        phase = next
        if (next == AsyncButtonPhase.SUCCESS) {
            delay(successDurationMs)
            phase = AsyncButtonPhase.IDLE
        }
    }

    return phase
}

/**
 * Spinner-to-check content slot for async buttons.
 * Smoothly transitions between idle -> spinner -> brief themed check -> idle.
 */
@Composable
fun AsyncButtonContent(
    phase: AsyncButtonPhase,
    idleLabel: String,
    busyLabel: String,
    successLabel: String = "Done",
    idleIcon: ImageVector? = null,
    idleIconDescription: String? = null,
    spinnerColor: Color = LocalContentColor.current,
    successColor: Color = MaterialTheme.colorScheme.tertiary,
    iconSize: Dp = 17.dp,
    modifier: Modifier = Modifier
) {
    val reducedMotion = rememberReducedMotionEnabled()

    AnimatedContent(
        targetState = phase,
        transitionSpec = {
            if (reducedMotion) {
                ContentTransform(
                    targetContentEnter = fadeIn(tween(1)),
                    initialContentExit = fadeOut(tween(1)),
                    sizeTransform = SizeTransform(clip = false)
                )
            } else {
                ContentTransform(
                    targetContentEnter = fadeIn(tween(210, easing = DueTodayMotion.EaseElegant)) +
                        scaleIn(initialScale = 0.92f, animationSpec = tween(220, easing = DueTodayMotion.EaseElegant)),
                    initialContentExit = fadeOut(tween(130, easing = DueTodayMotion.EaseInOutStandard)) +
                        scaleOut(targetScale = 0.94f, animationSpec = tween(135, easing = DueTodayMotion.EaseInOutStandard)),
                    sizeTransform = SizeTransform(clip = false)
                )
            }
        },
        label = "async_button_phase",
        modifier = modifier
            .animateContentSize(
                animationSpec = if (reducedMotion) snap() else tween(200, easing = DueTodayMotion.EaseElegant)
            )
            .semantics {
                stateDescription = when (phase) {
                    AsyncButtonPhase.BUSY -> busyLabel
                    AsyncButtonPhase.SUCCESS -> successLabel
                    AsyncButtonPhase.IDLE -> idleLabel
                }
            }
    ) { state ->
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center
        ) {
            when (state) {
                AsyncButtonPhase.BUSY -> {
                    CircularProgressIndicator(
                        modifier = Modifier.size(iconSize),
                        strokeWidth = 2.dp,
                        color = spinnerColor
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = busyLabel,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                AsyncButtonPhase.SUCCESS -> {
                    Icon(
                        imageVector = Icons.Outlined.Check,
                        contentDescription = null,
                        tint = successColor,
                        modifier = Modifier.size(iconSize)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = successLabel,
                        color = successColor,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                AsyncButtonPhase.IDLE -> {
                    if (idleIcon != null) {
                        Icon(
                            imageVector = idleIcon,
                            contentDescription = idleIconDescription,
                            modifier = Modifier.size(iconSize)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                    }
                    Text(
                        text = idleLabel,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}

/**
 * Small, damped horizontal error shake (~300ms total, non-linear ease-out).
 * Strictly skips horizontal motion when system reduced motion is enabled.
 */
fun Modifier.errorShake(triggerKey: Int): Modifier = composed {
    val reducedMotion = rememberReducedMotionEnabled()
    val density = LocalDensity.current
    val offsetX = remember { Animatable(0f) }

    LaunchedEffect(triggerKey, reducedMotion) {
        if (triggerKey <= 0) return@LaunchedEffect
        if (reducedMotion) {
            offsetX.snapTo(0f)
            return@LaunchedEffect
        }
        val ampPx = with(density) { 6.dp.toPx() }
        val steps = listOf(-ampPx, ampPx * 0.8f, -ampPx * 0.55f, ampPx * 0.3f, 0f)
        val durations = listOf(55, 60, 60, 55, 65)
        steps.forEachIndexed { idx, target ->
            offsetX.animateTo(
                targetValue = target,
                animationSpec = tween(
                    durationMillis = durations[idx],
                    easing = DueTodayMotion.EaseElegant
                )
            )
        }
    }

    this.graphicsLayer {
        translationX = offsetX.value
    }
}

/**
 * Copy button content that briefly switches to "Copied" with a themed success color and check icon.
 */
@Composable
fun CopyFeedbackContent(
    copied: Boolean,
    idleLabel: String = "Copy",
    copiedLabel: String = "Copied",
    iconSize: Dp = 16.dp,
    successColor: Color = MaterialTheme.colorScheme.tertiary
) {
    val reducedMotion = rememberReducedMotionEnabled()
    val defaultTint = LocalContentColor.current
    val tint by animateColorAsState(
        targetValue = if (copied) successColor else defaultTint,
        animationSpec = tween(
            durationMillis = if (reducedMotion) 1 else 200,
            easing = DueTodayMotion.EaseElegant
        ),
        label = "copy_feedback_tint"
    )

    AnimatedContent(
        targetState = copied,
        transitionSpec = {
            if (reducedMotion) {
                ContentTransform(
                    targetContentEnter = fadeIn(tween(1)),
                    initialContentExit = fadeOut(tween(1)),
                    sizeTransform = SizeTransform(clip = false)
                )
            } else {
                ContentTransform(
                    targetContentEnter = fadeIn(tween(200, easing = DueTodayMotion.EaseElegant)) +
                        scaleIn(initialScale = 0.92f, animationSpec = tween(210, easing = DueTodayMotion.EaseElegant)),
                    initialContentExit = fadeOut(tween(125, easing = DueTodayMotion.EaseInOutStandard)) +
                        scaleOut(targetScale = 0.94f, animationSpec = tween(130, easing = DueTodayMotion.EaseInOutStandard)),
                    sizeTransform = SizeTransform(clip = false)
                )
            }
        },
        label = "copy_feedback_state"
    ) { isCopied ->
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center
        ) {
            Icon(
                imageVector = if (isCopied) Icons.Outlined.Check else Icons.Outlined.ContentCopy,
                contentDescription = null,
                tint = tint,
                modifier = Modifier.size(iconSize)
            )
            Spacer(modifier = Modifier.width(6.dp))
            Text(
                text = if (isCopied) copiedLabel else idleLabel,
                color = tint,
                maxLines = 1,
                softWrap = false
            )
        }
    }
}

/**
 * Accessible nearby helper note explaining why a button or control is currently disabled.
 */
@Composable
fun DisabledReasonHelper(
    visible: Boolean,
    reason: String,
    modifier: Modifier = Modifier
) {
    val reducedMotion = rememberReducedMotionEnabled()
    AnimatedVisibility(
        visible = visible && reason.isNotBlank(),
        enter = if (reducedMotion) {
            fadeIn(tween(1))
        } else {
            expandVertically(tween(210, easing = DueTodayMotion.EaseElegant)) +
                fadeIn(tween(200, easing = DueTodayMotion.EaseElegant))
        },
        exit = if (reducedMotion) {
            fadeOut(tween(1))
        } else {
            shrinkVertically(tween(140, easing = DueTodayMotion.EaseInOutStandard)) +
                fadeOut(tween(130, easing = DueTodayMotion.EaseInOutStandard))
        },
        modifier = modifier
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            modifier = Modifier
                .semantics { liveRegion = LiveRegionMode.Polite }
        ) {
            Icon(
                imageVector = Icons.Outlined.Info,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.size(14.dp)
            )
            Text(
                text = reason,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

/**
 * Press-and-hold destructive confirmation button with visible danger progress fill,
 * reverse-cancel on early release, keyboard Space/Enter hold support, and TalkBack
 * accessibility (clear instructions + long-click accessibility action).
 */
@Composable
fun HoldToConfirmDestructiveButton(
    label: String,
    holdingLabel: String = "Keep holding…",
    holdDurationMs: Long = 1100L,
    enabled: Boolean = true,
    busy: Boolean = false,
    icon: ImageVector? = null,
    disabledReason: String? = null,
    shape: Shape = RoundedCornerShape(14.dp),
    minHeight: Dp = 48.dp,
    contentPadding: PaddingValues = PaddingValues(horizontal = 16.dp, vertical = 10.dp),
    onConfirm: () -> Unit,
    modifier: Modifier = Modifier
) {
    val scope = rememberCoroutineScope()
    val haptic = LocalHapticFeedback.current
    val reducedMotion = rememberReducedMotionEnabled()
    val currentOnConfirm by rememberUpdatedState(onConfirm)
    val currentEnabled by rememberUpdatedState(enabled && !busy)

    val progressAnim = remember { Animatable(0f) }
    var isHolding by remember { mutableStateOf(false) }
    var holdJob by remember { mutableStateOf<Job?>(null) }
    var confirmedThisHold by remember { mutableStateOf(false) }
    var statusNote by remember { mutableStateOf<String?>(null) }
    var isFocused by remember { mutableStateOf(false) }

    fun cancelHold(announceCancel: Boolean = true) {
        val wasHolding = isHolding
        holdJob?.cancel()
        holdJob = null
        isHolding = false
        if (wasHolding && !confirmedThisHold && announceCancel) {
            statusNote = "Cancelled — release early to keep your data safe."
        }
        scope.launch {
            if (reducedMotion) {
                progressAnim.snapTo(0f)
            } else {
                progressAnim.animateTo(
                    targetValue = 0f,
                    animationSpec = tween(durationMillis = 140, easing = DueTodayMotion.EaseInOutStandard)
                )
            }
        }
    }

    fun startHold() {
        if (!currentEnabled || isHolding) return
        confirmedThisHold = false
        isHolding = true
        statusNote = null
        holdJob?.cancel()
        holdJob = scope.launch {
            try {
                if (reducedMotion) {
                    val steps = 8
                    val stepDelay = (holdDurationMs / steps).coerceAtLeast(50L)
                    for (i in 1..steps) {
                        delay(stepDelay)
                        progressAnim.snapTo(i.toFloat() / steps.toFloat())
                    }
                } else {
                    progressAnim.animateTo(
                        targetValue = 1f,
                        animationSpec = tween(
                            durationMillis = holdDurationMs.toInt(),
                            easing = DueTodayMotion.EaseInOutStandard
                        )
                    )
                }
                confirmedThisHold = true
                isHolding = false
                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                currentOnConfirm()
                progressAnim.snapTo(0f)
            } catch (_: CancellationException) {
                // Reversed cleanly by cancelHold()
            }
        }
    }

    val progress = progressAnim.value.coerceIn(0f, 1f)
    val progressPct = (progress * 100f).roundToInt()
    val errorColor = MaterialTheme.colorScheme.error
    val errorContainer = MaterialTheme.colorScheme.errorContainer
    val onErrorColor = MaterialTheme.colorScheme.onError
    val contentTint by animateColorAsState(
        targetValue = if (progress > 0.55f) onErrorColor else errorColor,
        animationSpec = tween(durationMillis = if (reducedMotion) 1 else 160),
        label = "hold_content_tint"
    )

    val a11yState = when {
        busy -> "Working"
        !enabled -> disabledReason ?: "Disabled"
        isHolding -> "Holding $progressPct percent. Release early to cancel."
        statusNote != null -> statusNote.orEmpty()
        else -> "Press and hold to confirm. Release early to cancel."
    }

    Surface(
        shape = shape,
        color = errorContainer.copy(alpha = if (currentEnabled) 0.42f else 0.22f),
        border = BorderStroke(
            width = if (isFocused) 2.dp else 1.dp,
            color = if (currentEnabled) errorColor.copy(alpha = if (isHolding || isFocused) 0.95f else 0.6f)
            else errorColor.copy(alpha = 0.28f)
        ),
        modifier = modifier
            .defaultMinSize(minHeight = minHeight)
            .clip(shape)
            .alpha(if (currentEnabled) 1f else 0.56f)
            .onFocusChanged { focusState ->
                isFocused = focusState.isFocused
                if (!focusState.isFocused && isHolding) {
                    cancelHold(announceCancel = true)
                }
            }
            .focusable(enabled = currentEnabled)
            .onKeyEvent { keyEvent ->
                if (!currentEnabled) return@onKeyEvent false
                val isActivateKey = keyEvent.key == Key.Spacebar || keyEvent.key == Key.Enter || keyEvent.key == Key.NumPadEnter
                if (isActivateKey) {
                    when (keyEvent.type) {
                        KeyEventType.KeyDown -> {
                            if (!isHolding) startHold()
                            true
                        }
                        KeyEventType.KeyUp -> {
                            if (isHolding) cancelHold(announceCancel = true)
                            true
                        }
                        else -> false
                    }
                } else if (keyEvent.key == Key.Escape && keyEvent.type == KeyEventType.KeyDown && isHolding) {
                    cancelHold(announceCancel = true)
                    true
                } else {
                    false
                }
            }
            .pointerInput(currentEnabled) {
                if (!currentEnabled) return@pointerInput
                detectTapGestures(
                    onPress = {
                        startHold()
                        val released = tryAwaitRelease()
                        if (!confirmedThisHold) {
                            cancelHold(announceCancel = released || isHolding)
                        }
                    }
                )
            }
            .semantics(mergeDescendants = true) {
                role = Role.Button
                contentDescription = if (isHolding) "$holdingLabel $progressPct%" else label
                stateDescription = a11yState
                if (!currentEnabled) {
                    disabled()
                } else {
                    onLongClick(label = "Confirm $label") {
                        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                        currentOnConfirm()
                        true
                    }
                }
            }
    ) {
        Box(
            modifier = Modifier
                .defaultMinSize(minHeight = minHeight),
            contentAlignment = Alignment.Center
        ) {
            // Live progress fill bar from left to right
            if (progress > 0f) {
                Box(
                    modifier = Modifier
                        .matchParentSize()
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxHeight()
                            .fillMaxWidth(fraction = progress)
                            .background(errorColor.copy(alpha = 0.88f))
                    )
                }
            }

            Row(
                modifier = Modifier.padding(contentPadding),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center
            ) {
                if (busy) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(16.dp),
                        strokeWidth = 2.dp,
                        color = errorColor
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = "Working…",
                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold),
                        color = errorColor,
                        maxLines = 1,
                        softWrap = false
                    )
                } else {
                    if (icon != null) {
                        Icon(
                            imageVector = icon,
                            contentDescription = null,
                            tint = contentTint,
                            modifier = Modifier.size(17.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                    }
                    Text(
                        text = if (isHolding) "$holdingLabel ($progressPct%)" else label,
                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold),
                        color = contentTint,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}
