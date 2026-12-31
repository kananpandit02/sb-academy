package com.sbacademy.app.ui.components

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.HelpOutline
import androidx.compose.material.icons.outlined.Assessment
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.CreditCard
import androidx.compose.material.icons.outlined.Diamond
import androidx.compose.material.icons.outlined.EmojiEvents
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.PlayCircle
import androidx.compose.material.icons.outlined.Menu
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.Quiz
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.sbacademy.app.R
import com.sbacademy.app.data.model.AccessType
import com.sbacademy.app.data.model.StudentUser
import com.sbacademy.app.ui.AppScreen
import com.sbacademy.app.ui.theme.LocalSbPalette

@Composable
fun SbLogo(size: Dp = 32.dp, modifier: Modifier = Modifier) {
    Image(
        painter = painterResource(id = R.drawable.ic_sb_aurora),
        contentDescription = "SΣB Academy logo",
        modifier = modifier
            .size(size)
            .clip(RoundedCornerShape(size * 0.26f))
    )
}

@Composable
fun UserAvatar(
    user: StudentUser,
    size: Dp = 36.dp,
    onClick: (() -> Unit)? = null
) {
    val p = LocalSbPalette.current
    val baseMod = Modifier
        .size(size)
        .clip(RoundedCornerShape(size * 0.32f))
        .then(if (onClick != null) Modifier.clickable { onClick() } else Modifier)

    if (!user.avatarUrl.isNullOrBlank()) {
        AsyncImage(
            model = user.avatarUrl,
            contentDescription = user.fullName,
            contentScale = ContentScale.Crop,
            modifier = baseMod
        )
    } else {
        Box(
            modifier = baseMod.background(p.gradient),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = user.initials,
                color = Color.White,
                fontWeight = FontWeight.ExtraBold,
                fontSize = (size.value * 0.34f).sp
            )
        }
    }
}

@Composable
fun SbTopBar(
    title: String,
    user: StudentUser,
    unreadCount: Int,
    showAnnouncements: Boolean,
    showBack: Boolean = false,
    onBack: () -> Unit = {},
    onOpenDrawer: () -> Unit = {},
    onOpenAnnouncements: () -> Unit = {},
    onOpenProfile: () -> Unit = {}
) {
    val p = LocalSbPalette.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(58.dp)
            .background(p.navBg.copy(alpha = 0.88f))
            .padding(horizontal = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.weight(1f)
        ) {
            Box(
                modifier = Modifier
                    .size(38.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(p.surface2)
                    .clickable { if (showBack) onBack() else onOpenDrawer() },
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = if (showBack) Icons.AutoMirrored.Filled.ArrowBack else Icons.Outlined.Menu,
                    contentDescription = if (showBack) "Back" else "Open menu",
                    tint = p.text,
                    modifier = Modifier.size(20.dp)
                )
            }
            if (!showBack) SbLogo(size = 28.dp)
            Text(
                text = title,
                color = p.text,
                fontWeight = FontWeight.Bold,
                fontSize = 15.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (showAnnouncements) Box(
                modifier = Modifier
                    .size(38.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(p.surface2)
                    .clickable { onOpenAnnouncements() },
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Outlined.Notifications,
                    contentDescription = "Announcements",
                    tint = p.text,
                    modifier = Modifier.size(20.dp)
                )
                if (unreadCount > 0) {
                    Box(
                        modifier = Modifier
                            .align(Alignment.TopEnd)
                            .padding(top = 6.dp, end = 6.dp)
                            .size(9.dp)
                            .clip(CircleShape)
                            .background(Color(0xFFEC4899))
                            .border(1.5.dp, p.navBg, CircleShape)
                    )
                }
            }
            UserAvatar(user = user, size = 38.dp, onClick = onOpenProfile)
        }
    }
    HorizontalDivider(color = p.border, thickness = 1.dp)
}

private data class NavTabItem(
    val screen: AppScreen,
    val label: String,
    val icon: ImageVector,
    val showDot: Boolean = false
)

@Composable
fun FloatingGlassBottomNav(
    activeTab: AppScreen,
    currentScreen: AppScreen,
    hasPendingPayment: Boolean,
    onSelect: (AppScreen) -> Unit
) {
    val p = LocalSbPalette.current
    val items = listOf(
        NavTabItem(AppScreen.HOME, "Home", Icons.Outlined.Home),
        NavTabItem(AppScreen.MY_TESTS, "Tests", Icons.Outlined.Quiz),
        NavTabItem(AppScreen.PAYMENTS, "Payments", Icons.Outlined.CreditCard, showDot = hasPendingPayment),
        NavTabItem(AppScreen.PROFILE, "Profile", Icons.Outlined.Person)
    )

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 10.dp)
    ) {
        Surface(
            color = p.navBg.copy(alpha = 0.92f),
            shape = RoundedCornerShape(26.dp),
            shadowElevation = 12.dp,
            modifier = Modifier
                .fillMaxWidth()
                .height(64.dp)
                .border(1.dp, p.border, RoundedCornerShape(26.dp))
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceEvenly
            ) {
                items.forEach { item ->
                    val isActive = activeTab == item.screen &&
                        currentScreen in listOf(AppScreen.HOME, AppScreen.MY_TESTS, AppScreen.PAYMENTS, AppScreen.PROFILE)
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp)
                            .clip(RoundedCornerShape(18.dp))
                            .then(if (isActive) Modifier.background(p.gradient) else Modifier)
                            .clickable { onSelect(item.screen) },
                        contentAlignment = Alignment.Center
                    ) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.Center
                        ) {
                            Box {
                                Icon(
                                    imageVector = item.icon,
                                    contentDescription = item.label,
                                    tint = if (isActive) Color.White else p.muted,
                                    modifier = Modifier.size(19.dp)
                                )
                                if (item.showDot && !isActive) {
                                    Box(
                                        modifier = Modifier
                                            .align(Alignment.TopEnd)
                                            .size(7.dp)
                                            .clip(CircleShape)
                                            .background(p.warning)
                                    )
                                }
                            }
                            Text(
                                text = item.label,
                                fontSize = 11.sp,
                                fontWeight = if (isActive) FontWeight.Bold else FontWeight.Medium,
                                color = if (isActive) Color.White else p.muted
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun SbSideDrawerContent(
    hiddenSections: Set<String>,
    user: StudentUser,
    onNavigate: (AppScreen) -> Unit,
    onFilterAccess: (AccessType) -> Unit,
    onShareApp: () -> Unit,
    onContactDeveloper: () -> Unit,
    onCheckForUpdate: () -> Unit,
    onSignOut: () -> Unit
) {
    val p = LocalSbPalette.current
    Column(
        modifier = Modifier
            .width(290.dp)
            .fillMaxHeight()
            .background(p.navBg)
    ) {
        // Aurora Header
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(p.gradient)
                .padding(horizontal = 18.dp, vertical = 22.dp)
        ) {
            SbLogo(size = 46.dp, modifier = Modifier.border(2.dp, Color.White.copy(alpha = 0.3f), RoundedCornerShape(14.dp)))
            Spacer(Modifier.height(10.dp))
            Text("SΣB Academy", color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
            Text("Beyond the Blackboard.", color = Color.White.copy(alpha = 0.85f), fontSize = 12.sp)
            Spacer(Modifier.height(14.dp))
            HorizontalDivider(color = Color.White.copy(alpha = 0.2f))
            Spacer(Modifier.height(12.dp))
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                UserAvatar(user = user, size = 34.dp)
                Column {
                    Text(user.fullName, color = Color.White, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(user.email, color = Color.White.copy(alpha = 0.8f), fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }

        Column(
            modifier = Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            DrawerRow(Icons.Outlined.Home, "Home Catalog") { onNavigate(AppScreen.HOME) }
            if ("free_tests" !in hiddenSections) DrawerRow(Icons.Outlined.CheckCircle, "Free Test Series") { onFilterAccess(AccessType.FREE) }
            if ("paid_series" !in hiddenSections) DrawerRow(Icons.Outlined.Diamond, "Paid Test Series") { onFilterAccess(AccessType.PAID) }
            DrawerRow(Icons.Outlined.Quiz, "My Tests & Progress") { onNavigate(AppScreen.MY_TESTS) }
            DrawerRow(Icons.Outlined.CreditCard, "Payments & UPI Status") { onNavigate(AppScreen.PAYMENTS) }
            DrawerRow(Icons.Outlined.Assessment, "Result & Analytics") { onNavigate(AppScreen.RESULT) }
            if ("leaderboard" !in hiddenSections) DrawerRow(Icons.Outlined.EmojiEvents, "Test Leaderboard") { onNavigate(AppScreen.LEADERBOARD) }
            DrawerRow(Icons.Outlined.PlayCircle, "Video Classes") { onNavigate(AppScreen.VIDEOS) }
            if ("announcements_banner" !in hiddenSections) DrawerRow(Icons.Outlined.Notifications, "Announcements") { onNavigate(AppScreen.ANNOUNCEMENTS) }
            if ("support_faq" !in hiddenSections) DrawerRow(Icons.AutoMirrored.Outlined.HelpOutline, "Help & Support / FAQ") { onNavigate(AppScreen.SUPPORT) }
            DrawerRow(Icons.Outlined.Person, "Contact Developer") { onContactDeveloper() }
            DrawerRow(Icons.Outlined.Settings, "Share App (Direct APK)") { onShareApp() }
            DrawerRow(Icons.Outlined.Settings, "Check for Update") { onCheckForUpdate() }
            DrawerRow(Icons.Outlined.Settings, "Profile & Theme") { onNavigate(AppScreen.PROFILE) }
        }

        HorizontalDivider(color = p.border)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 18.dp, vertical = 14.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                "Sign Out",
                color = p.danger,
                fontWeight = FontWeight.Bold,
                fontSize = 13.sp,
                modifier = Modifier.clickable { onSignOut() }
            )
            Text("SΣB Academy v${com.sbacademy.app.BuildConfig.VERSION_NAME}", color = p.muted, fontSize = 11.sp)
        }
    }
}

@Composable
private fun DrawerRow(icon: ImageVector, label: String, onClick: () -> Unit) {
    val p = LocalSbPalette.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .clickable { onClick() }
            .padding(horizontal = 12.dp, vertical = 11.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Icon(icon, contentDescription = null, tint = p.muted, modifier = Modifier.size(19.dp))
        Text(label, color = p.text, fontSize = 13.sp, fontWeight = FontWeight.Medium)
    }
}
