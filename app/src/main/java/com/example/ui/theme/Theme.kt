package com.example.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

@Immutable
data class OneClickStatusColors(
    val activeGreen: Color,
    val activeContainer: Color,
    val pendingYellow: Color,
    val pendingContainer: Color,
    val alertRed: Color,
    val alertContainer: Color
)

private val OneClickColors = OneClickStatusColors(
    activeGreen = OneClickGreen,
    activeContainer = OneClickGreenContainer,
    pendingYellow = OneClickYellow,
    pendingContainer = OneClickYellowContainer,
    alertRed = OneClickRed,
    alertContainer = OneClickRedContainer
)

val LocalOneClickColors = staticCompositionLocalOf { OneClickColors }

private val OneClickWebsiteColorScheme = lightColorScheme(
    primary = OneClickOrange,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFFFEDE5),
    onPrimaryContainer = OneClickOrangeDark,
    secondary = OneClickDeepNavy,
    onSecondary = Color.White,
    secondaryContainer = OneClickSurfaceSubtle,
    onSecondaryContainer = OneClickDeepNavy,
    tertiary = OneClickOrangeBright,
    onTertiary = Color.White,
    background = OneClickLightBg,
    onBackground = OneClickTextPrimary,
    surface = OneClickWhite,
    onSurface = OneClickTextPrimary,
    surfaceVariant = OneClickSurfaceSubtle,
    onSurfaceVariant = OneClickTextMuted,
    outline = OneClickBorderLight,
    outlineVariant = OneClickBorderLight,
    error = OneClickRed,
    onError = Color.White,
    errorContainer = OneClickRedContainer,
    onErrorContainer = OneClickRed
)

val OneClickShapes = Shapes(
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(22.dp),
    extraLarge = RoundedCornerShape(28.dp)
)

@Composable
fun OneClickTheme(
    content: @Composable () -> Unit
) {
    CompositionLocalProvider(LocalOneClickColors provides OneClickColors) {
        MaterialTheme(
            colorScheme = OneClickWebsiteColorScheme,
            typography = Typography,
            shapes = OneClickShapes,
            content = content
        )
    }
}
