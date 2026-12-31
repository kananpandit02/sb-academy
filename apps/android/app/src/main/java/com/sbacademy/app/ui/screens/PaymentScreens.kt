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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.runtime.saveable.rememberSaveable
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
import androidx.compose.ui.graphics.asImageBitmap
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
    val series = state.seriesList.find { it.id == state.selectedSeriesId }
    if (series == null || state.paymentSettings.upiId.isBlank()) {
        Text("Payment unavailable. Refresh the catalog before paying.", color = p.text, modifier = Modifier.padding(20.dp))
        return
    }
    var utr by rememberSaveable(series.id) { mutableStateOf("") }
    var proof by rememberSaveable(series.id) { mutableStateOf<android.net.Uri?>(null) }
    var proofError by remember { mutableStateOf(false) }
    val resolver = androidx.compose.ui.platform.LocalContext.current.contentResolver
    val ready = utr.length == 12 && proof != null && !proofError && state.busyMessage == null

    val photoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) {
            proofError = runCatching { resolver.getType(uri) }.getOrNull() !in
                listOf("image/jpeg", "image/png", "image/webp")
            proof = uri.takeUnless { proofError }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .imePadding()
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

        // Verified payment destination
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
            Text("1. Pay the exact amount to ${state.paymentSettings.payeeName}", color = p.text, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            val qr by androidx.compose.runtime.produceState<android.graphics.Bitmap?>(null, state.paymentSettings, series.priceInr) {
                value = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Default) {
                    val pay = android.net.Uri.Builder().scheme("upi").authority("pay")
                        .appendQueryParameter("pa", state.paymentSettings.upiId)
                        .appendQueryParameter("pn", state.paymentSettings.payeeName)
                        .appendQueryParameter("am", series.priceInr.toString())
                        .appendQueryParameter("cu", "INR").build()
                    val matrix = com.google.zxing.qrcode.QRCodeWriter().encode(pay.toString(),
                        com.google.zxing.BarcodeFormat.QR_CODE, 512, 512)
                    val pixels = IntArray(512 * 512) { if (matrix[it % 512, it / 512]) -16777216 else -1 }
                    android.graphics.Bitmap.createBitmap(pixels, 512, 512, android.graphics.Bitmap.Config.RGB_565)
                }
            }
            qr?.let { androidx.compose.foundation.Image(it.asImageBitmap(), "UPI payment QR", Modifier.size(192.dp)) }
            Text(state.paymentSettings.instructions, color = p.muted, fontSize = 12.sp)
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(12.dp))
                    .background(p.surface2)
                    .padding(horizontal = 14.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(state.paymentSettings.upiId, modifier = Modifier.weight(1f), color = p.text, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, fontSize = 12.sp)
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
                onValueChange = { raw ->
                    val digits = raw.filterNot { it.isWhitespace() }
                    if (digits.length <= 12 && digits.all { it in '0'..'9' }) utr = digits
                },
                label = { Text("UTR") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                supportingText = { Text("${utr.length}/12 digits", color = p.muted) },
                enabled = state.busyMessage == null,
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
                    .clickable(enabled = state.busyMessage == null) {
                        photoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                    }
                    .padding(14.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    if (proof != null) "Image selected · Tap to replace" else "Attach JPG, PNG or WebP · Up to 5 MB",
                    color = if (proof != null) p.success else p.muted,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium
                )
            }

            if (proofError) Text("Unsupported image. Choose a JPG, PNG or WebP.", color = p.danger)
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .then(if (ready) Modifier.background(p.gradient) else Modifier.background(p.surface2))
                    .clickable(enabled = ready) { vm.submitPaymentProof(series.id, utr, proof) }
                    .padding(vertical = 13.dp),
                contentAlignment = Alignment.Center
            ) {
                Text("Submit for Verification", color = if (ready) Color.White else p.muted, fontWeight = FontWeight.Bold, fontSize = 14.sp)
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
