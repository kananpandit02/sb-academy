package com.sbacademy.app.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sbacademy.app.data.model.PaymentStatus
import com.sbacademy.app.ui.AppViewModel
import com.sbacademy.app.ui.SbUiState
import com.sbacademy.app.ui.theme.LocalSbPalette

@Composable
fun PaymentQrScreen(state: SbUiState, vm: AppViewModel) {
    val p = LocalSbPalette.current
    val clipboard = LocalClipboardManager.current
    val series = state.seriesList.find { it.id == state.selectedSeriesId } ?: state.seriesList.first()
    var utr by remember { mutableStateOf("") }
    var screenshotLabel by remember { mutableStateOf("") }

    val photoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) {
            screenshotLabel = uri.lastPathSegment?.substringAfterLast("/") ?: "payment_proof.jpg"
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Order Summary
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(16.dp))
                .background(p.surface)
                .border(1.dp, p.border, RoundedCornerShape(16.dp))
                .padding(14.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text("Unlocking Series", color = p.muted, fontSize = 11.sp)
                Text(series.title, color = p.text, fontWeight = FontWeight.Bold, fontSize = 14.sp)
            }
            Text("₹${series.priceInr}", color = p.pillText, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
        }

        // Dynamic UPI QR Card
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(20.dp))
                .background(p.surface)
                .border(1.dp, p.border, RoundedCornerShape(20.dp))
                .padding(18.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text("1. Scan QR & Pay Exact Amount", color = p.text, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(18.dp))
                    .background(Color.White)
                    .padding(12.dp)
            ) {
                PlaceholderQrCanvas(modifier = Modifier.size(148.dp))
            }
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(12.dp))
                    .background(p.surface2)
                    .padding(horizontal = 14.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(state.paymentSettings.upiId, color = p.text, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                Text(
                    "Copy",
                    color = p.pillText,
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 12.sp,
                    modifier = Modifier.clickable {
                        clipboard.setText(AnnotatedString(state.paymentSettings.upiId))
                        vm.showToast("UPI ID copied: ${state.paymentSettings.upiId}")
                    }
                )
            }
        }

        // Form Card
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(20.dp))
                .background(p.surface)
                .border(1.dp, p.border, RoundedCornerShape(20.dp))
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text("2. UTR / Reference Number (12 digits)", color = p.text, fontWeight = FontWeight.Bold, fontSize = 12.sp)
            OutlinedTextField(
                value = utr,
                onValueChange = { if (it.length <= 12) utr = it },
                placeholder = { Text("e.g. 436512908411", color = p.muted, fontSize = 13.sp) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedTextColor = p.text,
                    unfocusedTextColor = p.text,
                    focusedBorderColor = p.gradMid,
                    unfocusedBorderColor = p.border
                )
            )

            Text("3. Upload Payment Screenshot", color = p.text, fontWeight = FontWeight.Bold, fontSize = 12.sp)
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(p.surface2)
                    .border(1.dp, p.border, RoundedCornerShape(12.dp))
                    .clickable {
                        photoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                    }
                    .padding(14.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    if (screenshotLabel.isNotBlank()) "📎 $screenshotLabel" else "📎 Tap to attach screenshot (JPG/PNG)",
                    color = if (screenshotLabel.isNotBlank()) p.success else p.muted,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium
                )
            }

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(p.gradient)
                    .clickable { vm.submitPaymentProof(series.id, utr, screenshotLabel) }
                    .padding(vertical = 13.dp),
                contentAlignment = Alignment.Center
            ) {
                Text("Submit for Verification", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 14.sp)
            }

            Text(
                "Admin verifies manually. Duplicate UTRs are automatically blocked in database.",
                color = p.muted,
                fontSize = 11.sp,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth()
            )
        }
        Spacer(Modifier.height(10.dp))
    }
}

@Composable
private fun PlaceholderQrCanvas(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val dark = Color(0xFF081120)
        val purple = Color(0xFF5334C8)
        val pink = Color(0xFFEC4899)
        val u = size.width / 12f
        fun rect(x: Float, y: Float, w: Float, h: Float, c: Color) =
            drawRect(c, Offset(x * u, y * u), Size(w * u, h * u))

        // Corner finders
        listOf(0.5f to 0.5f, 8.2f to 0.5f, 0.5f to 8.2f).forEach { (x, y) ->
            rect(x, y, 3.3f, 3.3f, dark)
            rect(x + 0.55f, y + 0.55f, 2.2f, 2.2f, Color.White)
            rect(x + 1.0f, y + 1.0f, 1.3f, 1.3f, purple)
        }
        // Data modules
        rect(4.6f, 0.8f, 0.9f, 0.9f, dark)
        rect(6.2f, 0.8f, 0.9f, 1.4f, dark)
        rect(4.6f, 2.6f, 1.6f, 0.9f, purple)
        rect(0.8f, 4.8f, 1.5f, 0.9f, dark)
        rect(2.9f, 4.8f, 0.9f, 1.5f, dark)
        rect(4.8f, 4.8f, 2.4f, 2.4f, purple)
        rect(5.4f, 5.4f, 1.2f, 1.2f, Color.White)
        rect(8.2f, 4.8f, 0.9f, 1.4f, dark)
        rect(9.8f, 5.1f, 1.6f, 0.9f, dark)
        rect(0.8f, 6.4f, 1.8f, 0.9f, dark)
        rect(8.2f, 6.8f, 1.4f, 0.9f, pink)
        rect(10.0f, 6.8f, 1.4f, 1.4f, dark)
        rect(4.8f, 8.6f, 1.5f, 0.9f, dark)
        rect(6.8f, 8.6f, 0.9f, 1.8f, dark)
        rect(8.6f, 9.0f, 2.6f, 0.9f, dark)
        rect(4.8f, 10.2f, 1.7f, 1.1f, dark)
        rect(8.6f, 10.4f, 1.4f, 0.9f, purple)
    }
}

@Composable
fun PaymentsStatusScreen(state: SbUiState, vm: AppViewModel) {
    val p = LocalSbPalette.current
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(horizontal = 14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item { Spacer(Modifier.height(2.dp)) }
        item {
            Text(
                "Track your UPI payment proofs. Approved series unlock automatically.",
                color = p.muted,
                fontSize = 12.sp
            )
        }
        items(state.payments, key = { it.id }) { pay ->
            val (bg, fg) = when (pay.status) {
                PaymentStatus.PENDING -> p.warning.copy(alpha = 0.16f) to p.warning
                PaymentStatus.APPROVED -> p.success.copy(alpha = 0.16f) to p.success
                PaymentStatus.REJECTED -> p.danger.copy(alpha = 0.16f) to p.danger
            }
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(18.dp))
                    .background(p.surface)
                    .border(1.dp, p.border, RoundedCornerShape(18.dp))
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.Top
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(pay.seriesTitle, color = p.text, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        Text("UTR: ${pay.utrNumber} • ${pay.dateLabel}", color = p.muted, fontSize = 11.sp, fontFamily = FontFamily.Monospace)
                    }
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .background(bg)
                            .padding(horizontal = 9.dp, vertical = 3.dp)
                    ) {
                        Text(pay.status.name, color = fg, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    }
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(pay.adminNote, color = p.muted, fontSize = 11.sp, modifier = Modifier.weight(1f))
                    Text("₹${pay.amountInr}", color = p.text, fontWeight = FontWeight.ExtraBold, fontSize = 13.sp)
                }
                if (pay.status == PaymentStatus.REJECTED) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(p.gradient)
                            .clickable { vm.openPaymentScreen(pay.seriesId) }
                            .padding(vertical = 9.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text("Re-submit Proof", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                }
            }
        }
        item { Spacer(Modifier.height(10.dp)) }
    }
}
