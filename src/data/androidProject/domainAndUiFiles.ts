import type { AndroidProjectFile } from './configFiles';

export const ANDROID_DOMAIN_AND_UI_FILES: AndroidProjectFile[] = [
  {
    path: 'app/src/main/java/com/batterysense/domain/ConsumptionEngine.kt',
    content: `package com.batterysense.domain

import com.batterysense.model.BatterySample
import com.batterysense.model.ConsumptionSummary
import com.batterysense.model.SampleQuality

data class DischargeRun(
    val startTime: Long,
    val endTime: Long,
    val startLevel: Int,
    val endLevel: Int,
    val durationMs: Long,
    val consumedPct: Int,
    val drainPerHour: Double
)

object ConsumptionEngine {
    private const val MAX_GAP_MS = 95L * 60L * 1000L
    private const val MIN_RUN_MS = 10L * 60L * 1000L

    fun extractDischargeRuns(samples: List<BatterySample>): Triple<List<DischargeRun>, IntArray, Unit> {
        val sorted = samples.filter { it.overallLevel != null }.sortedBy { it.timestamp }
        val runs = mutableListOf<DischargeRun>()
        var excludedCharging = 0
        var excludedGaps = 0
        var excludedNoisy = 0

        var startTs = 0L
        var endTs = 0L
        var startLvl = 0
        var endLvl = 0
        var count = 0
        var prev: BatterySample? = null

        fun flush() {
            if (count >= 2) {
                val dt = endTs - startTs
                val drop = startLvl - endLvl
                if (dt >= MIN_RUN_MS && drop > 0) {
                    val hrs = dt.toDouble() / 3_600_000.0
                    val rate = drop.toDouble() / hrs
                    if (rate <= 120.0) {
                        runs += DischargeRun(startTs, endTs, startLvl, endLvl, dt, drop, rate)
                    }
                }
            }
            count = 0
        }

        for (s in sorted) {
            val lvl = s.overallLevel ?: continue
            if (s.qualityFlag == SampleQuality.NOISY) {
                excludedNoisy++
                continue
            }
            if (s.isCharging || s.qualityFlag == SampleQuality.CHARGING) {
                excludedCharging++
                flush()
                prev = s
                continue
            }
            if (s.qualityFlag == SampleQuality.GAP_BOUNDARY) {
                excludedGaps++
                flush()
                startTs = s.timestamp; endTs = s.timestamp
                startLvl = lvl; endLvl = lvl; count = 1
                prev = s
                continue
            }
            val p = prev
            if (p != null) {
                val pLvl = p.overallLevel ?: lvl
                if (s.timestamp - p.timestamp > MAX_GAP_MS) {
                    excludedGaps++
                    flush()
                } else if (lvl > pLvl + 2) {
                    excludedCharging++
                    flush()
                } else if (lvl > pLvl) {
                    excludedNoisy++
                    prev = s
                    continue
                }
            }
            if (count == 0) {
                startTs = s.timestamp; startLvl = lvl
            }
            endTs = s.timestamp; endLvl = lvl; count++
            prev = s
        }
        flush()
        return Triple(runs, intArrayOf(excludedCharging, excludedGaps, excludedNoisy), Unit)
    }

    fun summarize(samples: List<BatterySample>): ConsumptionSummary {
        val valid = samples.filter { it.overallLevel != null }.sortedBy { it.timestamp }
        if (valid.isEmpty()) {
            return ConsumptionSummary(null, null, 0.0, 0L, null, null, 0, 0, 0, false, "No readings recorded yet.")
        }
        val (runs, counts) = extractDischargeRuns(valid)
        val latest = valid.last()
        val totalDrop = runs.sumOf { it.consumedPct }
        val totalMs = runs.sumOf { it.durationMs }
        val sufficient = valid.size >= 2 && runs.isNotEmpty() && totalMs >= MIN_RUN_MS && totalDrop >= 1
        val avgRate = if (sufficient) totalDrop.toDouble() / (totalMs.toDouble() / 3_600_000.0) else null
        val etaMs = if (avgRate != null && avgRate > 0.05 && !latest.isCharging && latest.overallLevel != null) {
            ((latest.overallLevel / avgRate) * 3_600_000.0).toLong()
        } else null
        val recent = runs.lastOrNull()
        return ConsumptionSummary(
            startLevel = recent?.startLevel ?: valid.first().overallLevel,
            currentLevel = latest.overallLevel,
            totalConsumedPct = (recent?.consumedPct ?: 0).toDouble(),
            monitoringDurationMs = recent?.durationMs ?: 0L,
            avgDrainPerHour = avgRate,
            estimatedRemainingMs = etaMs,
            excludedChargingEvents = counts[0],
            excludedGaps = counts[1],
            excludedNoisySamples = counts[2],
            hasSufficientData = sufficient,
            insufficientReason = if (sufficient) null else "Need at least 2 valid discharge readings spanning 10+ minutes."
        )
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/batterysense/domain/HealthEstimator.kt',
    content: `package com.batterysense.domain

import com.batterysense.model.BatteryHealthEstimate
import com.batterysense.model.BatterySample
import com.batterysense.model.BatterySupportLevel
import com.batterysense.model.HealthStatus
import com.batterysense.model.WearableDevice
import kotlin.math.sqrt

object HealthEstimator {
    fun analyze(
        device: WearableDevice,
        samples: List<BatterySample>,
        abnormalThresholdPctPerHr: Double
    ): BatteryHealthEstimate {
        if (device.batterySupport == BatterySupportLevel.UNAVAILABLE) {
            return BatteryHealthEstimate(
                status = HealthStatus.INSUFFICIENT_DATA,
                estimatedScore = null,
                dischargeConsistencyPct = null,
                abnormalDrainCount = 0,
                baselineDrainPerHour = null,
                recentDrainPerHour = null,
                degradationPctEstimate = null,
                estimatedEffectiveCapacityMah = null,
                capacityNote = "Battery reporting is unavailable for this device.",
                chargingSummary = "No charging data accessible."
            )
        }
        val (runs) = ConsumptionEngine.extractDischargeRuns(samples)
        if (runs.size < 3) {
            return BatteryHealthEstimate(
                status = HealthStatus.INSUFFICIENT_DATA,
                estimatedScore = null,
                dischargeConsistencyPct = null,
                abnormalDrainCount = 0,
                baselineDrainPerHour = null,
                recentDrainPerHour = null,
                degradationPctEstimate = null,
                estimatedEffectiveCapacityMah = null,
                capacityNote = "Collect at least 3 clean discharge runs (\${runs.size}/3 recorded).",
                chargingSummary = "Still learning charging habits."
            )
        }
        val rates = runs.map { it.drainPerHour }
        val avg = rates.average()
        val std = sqrt(rates.map { (it - avg) * (it - avg) }.average())
        val cv = if (avg > 0) std / avg else 0.0
        val consistency = ((1.0 - cv * 0.85) * 100.0).toInt().coerceIn(0, 100)

        val chunk = (runs.size / 3).coerceAtLeast(1)
        val baseline = runs.take(chunk).map { it.drainPerHour }.average()
        val recent = runs.takeLast(chunk).map { it.drainPerHour }.average()
        val degradation = if (baseline > 0.1 && recent > baseline) {
            (((recent - baseline) / recent) * 100.0).coerceAtMost(45.0)
        } else 0.0

        val anomalyLimit = minOf(abnormalThresholdPctPerHr, baseline * 1.65)
        val anomalies = runs.count { it.drainPerHour > anomalyLimit && it.drainPerHour > maxOf(3.0, baseline * 1.35) }
        val score = (100.0 - degradation * 1.4 - (100 - consistency) * 0.25 - minOf(15.0, anomalies * 3.5))
            .toInt()
            .coerceIn(45, 100)

        val status = when {
            score < 72 || degradation >= 16.0 -> HealthStatus.DEGRADING
            score < 86 || degradation >= 7.0 -> HealthStatus.FAIR
            else -> HealthStatus.GOOD
        }

        val totalHours = runs.sumOf { it.durationMs }.toDouble() / 3_600_000.0
        val estCapacity = if (device.designCapacityMah != null && runs.size >= 6 && totalHours >= 8.0) {
            (device.designCapacityMah * (1.0 - degradation / 100.0).coerceIn(0.55, 1.0)).toInt()
        } else null

        return BatteryHealthEstimate(
            status = status,
            estimatedScore = score,
            dischargeConsistencyPct = consistency,
            abnormalDrainCount = anomalies,
            baselineDrainPerHour = baseline,
            recentDrainPerHour = recent,
            degradationPctEstimate = degradation,
            estimatedEffectiveCapacityMah = estCapacity,
            capacityNote = if (estCapacity != null) "Behavioral estimate relative to \${device.designCapacityMah} mAh nominal spec." else "Needs 6+ sessions and 8+ hours for capacity estimate.",
            chargingSummary = "Derived strictly from observed discharge patterns."
        )
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/batterysense/ui/theme/Theme.kt',
    content: `package com.batterysense.ui.theme

import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val OledBlack = Color(0xFF000000)
val OledSurface = Color(0xFF090A0D)
val OledSurfaceRaised = Color(0xFF111318)
val OledBorder = Color(0xFF1E222A)
val BatteryGood = Color(0xFF22C55E)
val BatteryModerate = Color(0xFFF59E0B)
val BatteryLow = Color(0xFFEF4444)

fun batteryColorFor(pct: Int?): Color = when {
    pct == null -> Color(0xFF6F7B8E)
    pct >= 70 -> BatteryGood
    pct >= 30 -> BatteryModerate
    else -> BatteryLow
}

fun batteryLabelFor(pct: Int?): String = when {
    pct == null -> "Unavailable"
    pct >= 70 -> "Good"
    pct >= 30 -> "Moderate"
    pct <= 15 -> "Critical"
    else -> "Low"
}

private fun oledColorScheme(accent: Color) = darkColorScheme(
    primary = accent,
    onPrimary = Color(0xFF001014),
    background = OledBlack,
    onBackground = Color(0xFFF4F6FA),
    surface = OledSurface,
    onSurface = Color(0xFFF4F6FA),
    surfaceVariant = OledSurfaceRaised,
    onSurfaceVariant = Color(0xFF9AA6B8),
    outline = OledBorder
)

private val LightColors = lightColorScheme(
    primary = Color(0xFF0284C7),
    onPrimary = Color.White,
    background = Color(0xFFF4F6F9),
    surface = Color.White,
    surfaceVariant = Color(0xFFEEF1F6),
    onSurface = Color(0xFF0B1018)
)

@Composable
fun BatterySenseTheme(
    darkTheme: Boolean = true,
    accentColor: Color = Color(0xFF22D3EE),
    content: @Composable () -> Unit
) {
    val colors = if (darkTheme) oledColorScheme(accentColor) else LightColors
    MaterialTheme(colorScheme = colors, content = content)
}
`,
  },
  {
    path: 'app/src/main/java/com/batterysense/ui/BatterySenseViewModel.kt',
    content: `package com.batterysense.ui

import android.app.Application
import androidx.compose.ui.graphics.Color
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.batterysense.data.local.BatterySampleEntity
import com.batterysense.data.local.BatterySenseDatabase
import com.batterysense.data.local.DeviceEntity
import com.batterysense.domain.ConsumptionEngine
import com.batterysense.domain.HealthEstimator
import com.batterysense.model.*
import com.batterysense.service.SmartAlertNotifier
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch

data class UiState(
    val devices: List<WearableDevice> = emptyList(),
    val samples: List<BatterySample> = emptyList(),
    val summaries: Map<String, ConsumptionSummary> = emptyMap(),
    val health: Map<String, BatteryHealthEstimate> = emptyMap(),
    val rule: DeviceAlertRule = DeviceAlertRule(),
    val simulationMode: Boolean = true,
    val darkTheme: Boolean = true,
    val accentHex: Long = 0xFF22D3EE
)

class BatterySenseViewModel(app: Application) : AndroidViewModel(app) {
    private val db = BatterySenseDatabase.getInstance(app).dao()

    private val _state = MutableStateFlow(UiState())
    val state: StateFlow<UiState> = _state.asStateFlow()

    init {
        seedSimulationIfNeeded()
    }

    private fun seedSimulationIfNeeded() {
        val now = System.currentTimeMillis()
        val hour = 3_600_000L
        val simDevices = listOf(
            WearableDevice(
                id = "sim-realme-buds-air",
                name = "Realme Buds Air 6 Pro",
                brand = "Realme",
                model = "RMA2401",
                category = DeviceCategory.TWS_EARBUDS,
                address = "SIM-A4:C1:38:2B",
                isConnected = true,
                batterySupport = BatterySupportLevel.FULL_MULTI_CELL,
                protocolUsed = "TWS Multi-Cell (Simulated)",
                isSimulated = true,
                isTws = true,
                designCapacityMah = 60,
                lastUpdatedAt = now
            ),
            WearableDevice(
                id = "sim-pixel-watch-3",
                name = "Pixel Watch 3",
                brand = "Google",
                model = "PW3",
                category = DeviceCategory.SMARTWATCH,
                address = "SIM-48:D6:D5:8A",
                isConnected = true,
                batterySupport = BatterySupportLevel.STANDARD_BLE,
                protocolUsed = "BLE GATT BAS (0x180F)",
                isSimulated = true,
                designCapacityMah = 420,
                lastUpdatedAt = now
            ),
            WearableDevice(
                id = "sim-legacy-car-kit",
                name = "BT Audio Receiver (Legacy)",
                brand = null,
                model = "CSR-A2DP",
                category = DeviceCategory.OTHER,
                address = "SIM-00:1A:7D:DA",
                isConnected = true,
                batterySupport = BatterySupportLevel.UNAVAILABLE,
                protocolUsed = "None",
                unavailableReason = "Does not expose BLE Battery Service (0x180F) or HFP AT battery reports.",
                isSimulated = true
            )
        )

        val samples = mutableListOf<BatterySample>()
        for (i in 0..8) {
            val pct = (100 - i * 3.125).toInt()
            samples += BatterySample(
                deviceId = "sim-realme-buds-air",
                timestamp = now - (8 - i) * (hour / 4),
                overallLevel = pct,
                leftLevel = pct,
                rightLevel = (pct + 3).coerceAtMost(100),
                caseLevel = 86,
                sourceProtocol = "Fast Pair (Simulated)",
                isSimulated = true
            )
        }
        for (i in 0..8) {
            val pct = (64 - i * 4.5).toInt()
            samples += BatterySample(
                deviceId = "sim-pixel-watch-3",
                timestamp = now - (8 - i) * (hour / 2),
                overallLevel = pct,
                sourceProtocol = "BLE BAS 0x180F",
                isSimulated = true
            )
        }
        recompute(simDevices, samples)
    }

    private fun recompute(devices: List<WearableDevice>, samples: List<BatterySample>) {
        val grouped = samples.groupBy { it.deviceId }
        val summaries = devices.associate { it.id to ConsumptionEngine.summarize(grouped[it.id].orEmpty()) }
        val health = devices.associate {
            it.id to HealthEstimator.analyze(it, grouped[it.id].orEmpty(), _state.value.rule.abnormalDrainPctPerHr)
        }
        _state.update {
            it.copy(devices = devices, samples = samples, summaries = summaries, health = health)
        }
    }

    fun simulateDrainStep(deviceId: String) {
        val cur = _state.value
        val latest = cur.samples.filter { it.deviceId == deviceId }.maxByOrNull { it.timestamp } ?: return
        val nextPct = ((latest.overallLevel ?: 50) - 5).coerceAtLeast(3)
        val newSample = latest.copy(
            id = 0,
            timestamp = latest.timestamp + 25L * 60L * 1000L,
            overallLevel = nextPct,
            leftLevel = latest.leftLevel?.let { (it - 5).coerceAtLeast(3) },
            rightLevel = latest.rightLevel?.let { (it - 4).coerceAtLeast(3) },
            isCharging = false
        )
        recompute(cur.devices, cur.samples + newSample)
        if (nextPct <= cur.rule.lowThresholdPct) {
            val devName = cur.devices.firstOrNull { it.id == deviceId }?.name ?: "Wearable"
            SmartAlertNotifier.sendAlert(
                getApplication(),
                deviceId.hashCode(),
                "$devName low ($nextPct%)",
                "Reached threshold of \${cur.rule.lowThresholdPct}%."
            )
        }
    }

    fun toggleTheme() {
        _state.update { it.copy(darkTheme = !it.darkTheme) }
    }

    fun setAccent(hex: Long) {
        _state.update { it.copy(accentHex = hex) }
    }

    fun updateLowThreshold(pct: Int) {
        _state.update { it.copy(rule = it.rule.copy(lowThresholdPct = pct)) }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/batterysense/MainActivity.kt',
    content: `package com.batterysense

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import com.batterysense.ui.BatterySenseViewModel
import com.batterysense.ui.screens.*
import com.batterysense.ui.theme.BatterySenseTheme

class MainActivity : ComponentActivity() {
    private val vm: BatterySenseViewModel by viewModels()

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        requestBluetoothPermissions()

        setContent {
            val uiState by vm.state.collectAsState()
            var selectedTab by remember { mutableIntStateOf(0) }

            BatterySenseTheme(
                darkTheme = uiState.darkTheme,
                accentColor = Color(uiState.accentHex)
            ) {
                Scaffold(
                    bottomBar = {
                        NavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
                            val tabs = listOf(
                                "Home" to Icons.Default.Dashboard,
                                "Devices" to Icons.Default.Bluetooth,
                                "Analytics" to Icons.Default.BarChart,
                                "Health" to Icons.Default.Favorite,
                                "Settings" to Icons.Default.Settings
                            )
                            tabs.forEachIndexed { idx, (label, icon) ->
                                NavigationBarItem(
                                    selected = selectedTab == idx,
                                    onClick = { selectedTab = idx },
                                    icon = { Icon(icon, contentDescription = label) },
                                    label = { Text(label) }
                                )
                            }
                        }
                    }
                ) { padding ->
                    Box(modifier = Modifier.fillMaxSize().padding(padding)) {
                        when (selectedTab) {
                            0 -> DashboardScreen(uiState, onDrainSim = vm::simulateDrainStep)
                            1 -> DevicesScreen(uiState)
                            2 -> AnalyticsScreen(uiState)
                            3 -> HealthScreen(uiState)
                            else -> SettingsScreen(
                                uiState,
                                onToggleTheme = vm::toggleTheme,
                                onSetAccent = vm::setAccent,
                                onLowThresholdChange = vm::updateLowThreshold
                            )
                        }
                    }
                }
            }
        }
    }

    private fun requestBluetoothPermissions() {
        val perms = buildList {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                add(Manifest.permission.BLUETOOTH_SCAN)
                add(Manifest.permission.BLUETOOTH_CONNECT)
            } else {
                add(Manifest.permission.ACCESS_FINE_LOCATION)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                add(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
        permissionLauncher.launch(perms.toTypedArray())
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/batterysense/ui/screens/Screens.kt',
    content: `package com.batterysense.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.batterysense.model.BatterySupportLevel
import com.batterysense.ui.UiState
import com.batterysense.ui.theme.batteryColorFor
import com.batterysense.ui.theme.batteryLabelFor

@Composable
fun DashboardScreen(state: UiState, onDrainSim: (String) -> Unit) {
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("Battery Sense", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
            Text(
                if (state.simulationMode) "Simulation Mode · Local only" else "Live Bluetooth",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        items(state.devices, key = { it.id }) { dev ->
            val latest = state.samples.filter { it.deviceId == dev.id }.maxByOrNull { it.timestamp }
            val summary = state.summaries[dev.id]
            val pct = if (dev.batterySupport == BatterySupportLevel.UNAVAILABLE) null else latest?.overallLevel
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Column {
                            Text(dev.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            Text(dev.protocolUsed, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Text(
                            pct?.let { "$it%" } ?: "N/A",
                            style = MaterialTheme.typography.headlineSmall,
                            color = batteryColorFor(pct)
                        )
                    }
                    if (dev.batterySupport == BatterySupportLevel.UNAVAILABLE) {
                        Text(
                            dev.unavailableReason ?: "Battery reporting unavailable.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    } else {
                        Text(
                            batteryLabelFor(pct) + (summary?.avgDrainPerHour?.let { " · \${String.format("%.1f", it)}%/hr" } ?: " · Insufficient data"),
                            style = MaterialTheme.typography.bodySmall
                        )
                        if (dev.isTws && latest != null) {
                            Text(
                                "Left: \${latest.leftLevel ?: "—"}% · Right: \${latest.rightLevel ?: "—"}% · Case: \${latest.caseLevel ?: "—"}%",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                        if (dev.isSimulated) {
                            OutlinedButton(onClick = { onDrainSim(dev.id) }) {
                                Text("Simulate -5% drain")
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun DevicesScreen(state: UiState) {
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("Devices & Capabilities", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        }
        items(state.devices, key = { it.id }) { dev ->
            Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(dev.name, style = MaterialTheme.typography.titleMedium)
                    Text(dev.batterySupport.label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                    Text("Address: \${dev.address}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}

@Composable
fun AnalyticsScreen(state: UiState) {
    val pts = state.samples.filter { it.deviceId == state.devices.firstOrNull()?.id && it.overallLevel != null }
    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Historical Analytics", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        Card(Modifier.fillMaxWidth().height(220.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
            val lineColor = MaterialTheme.colorScheme.primary
            Canvas(Modifier.fillMaxSize().padding(16.dp)) {
                if (pts.size >= 2) {
                    val stepX = size.width / (pts.size - 1).coerceAtLeast(1)
                    for (i in 0 until pts.size - 1) {
                        val y1 = size.height * (1f - (pts[i].overallLevel ?: 0) / 100f)
                        val y2 = size.height * (1f - (pts[i + 1].overallLevel ?: 0) / 100f)
                        drawLine(color = lineColor, start = Offset(i * stepX, y1), end = Offset((i + 1) * stepX, y2), strokeWidth = 6f)
                    }
                }
            }
        }
        Text("Stored locally in Room SQLite (\${state.samples.size} total readings).", style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
fun HealthScreen(state: UiState) {
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("Battery Health (Estimates)", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            Text(
                "Current battery percentage is never chemical battery health. Metrics below are behavioral estimates.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        items(state.devices, key = { it.id }) { dev ->
            val h = state.health[dev.id]
            Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(dev.name, style = MaterialTheme.typography.titleMedium)
                    Text(h?.status?.label ?: "Insufficient data", color = MaterialTheme.colorScheme.primary)
                    Text(h?.capacityNote ?: "", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}

@Composable
fun SettingsScreen(
    state: UiState,
    onToggleTheme: () -> Unit,
    onSetAccent: (Long) -> Unit,
    onLowThresholdChange: (Int) -> Unit
) {
    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text("Settings", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        Button(onClick = onToggleTheme) {
            Text(if (state.darkTheme) "Switch to Light Theme" else "Switch to Pure OLED Dark")
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(0xFF22D3EEL to "Cyan", 0xFF34D399L to "Emerald", 0xFF60A5FAL to "Cobalt").forEach { (hex, label) ->
                OutlinedButton(onClick = { onSetAccent(hex) }) {
                    Text(label, color = Color(hex))
                }
            }
        }
        Text("Low battery alert threshold: \${state.rule.lowThresholdPct}%")
        Slider(
            value = state.rule.lowThresholdPct.toFloat(),
            onValueChange = { onLowThresholdChange(it.toInt()) },
            valueRange = 15f..50f
        )
    }
}
`,
  },
  {
    path: 'app/src/test/java/com/batterysense/ConsumptionEngineTest.kt',
    content: `package com.batterysense

import com.batterysense.domain.ConsumptionEngine
import com.batterysense.model.BatterySample
import com.batterysense.model.SampleQuality
import org.junit.Assert.*
import org.junit.Test

class ConsumptionEngineTest {
    private val hour = 3_600_000L

    @Test
    fun calculatesPromptExampleAccurately() {
        val samples = listOf(
            BatterySample(deviceId = "d1", timestamp = 0L, overallLevel = 100, sourceProtocol = "BAS"),
            BatterySample(deviceId = "d1", timestamp = hour, overallLevel = 88, sourceProtocol = "BAS"),
            BatterySample(deviceId = "d1", timestamp = 2 * hour, overallLevel = 75, sourceProtocol = "BAS")
        )
        val summary = ConsumptionEngine.summarize(samples)
        assertTrue(summary.hasSufficientData)
        assertEquals(12.5, summary.avgDrainPerHour ?: 0.0, 0.01)
        assertEquals(6 * hour, summary.estimatedRemainingMs)
    }

    @Test
    fun excludesChargingAndNoisySamples() {
        val samples = listOf(
            BatterySample(deviceId = "d1", timestamp = 0L, overallLevel = 80, sourceProtocol = "BAS"),
            BatterySample(deviceId = "d1", timestamp = hour / 2, overallLevel = 15, qualityFlag = SampleQuality.NOISY, sourceProtocol = "BAS"),
            BatterySample(deviceId = "d1", timestamp = hour, overallLevel = 70, sourceProtocol = "BAS"),
            BatterySample(deviceId = "d1", timestamp = hour + 600_000L, overallLevel = 90, isCharging = true, qualityFlag = SampleQuality.CHARGING, sourceProtocol = "BAS")
        )
        val summary = ConsumptionEngine.summarize(samples)
        assertEquals(1, summary.excludedNoisySamples)
        assertEquals(1, summary.excludedChargingEvents)
        assertEquals(10.0, summary.avgDrainPerHour ?: 0.0, 0.01)
    }
}
`,
  },
];
