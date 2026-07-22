package com.fraudshield.ai.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.fraudshield.ai.ui.theme.*

/**
 * Selectable option chip used in questionnaire flows.
 * Supports both selected and unselected states with smooth visual transitions.
 */
@Composable
fun OptionChip(
    text: String,
    isSelected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .then(
                if (isSelected) {
                    Modifier
                        .background(
                            Brush.linearGradient(
                                colors = listOf(
                                    ElectricBlue.copy(alpha = 0.15f),
                                    CyberCyan.copy(alpha = 0.1f)
                                )
                            )
                        )
                        .border(
                            width = 1.5.dp,
                            brush = Brush.linearGradient(
                                colors = listOf(ElectricBlue, CyberCyan)
                            ),
                            shape = RoundedCornerShape(12.dp)
                        )
                } else {
                    Modifier
                        .background(NavyCard)
                        .border(
                            width = 1.dp,
                            color = BorderGlass,
                            shape = RoundedCornerShape(12.dp)
                        )
                }
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 10.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.labelLarge,
            color = if (isSelected) ElectricBlue else TextSecondary,
            fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Normal
        )
    }
}
