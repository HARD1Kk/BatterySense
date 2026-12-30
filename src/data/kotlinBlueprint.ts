export interface BlueprintSection {
  id: string;
  title: string;
  subtitle: string;
  language: 'kotlin' | 'xml' | 'markdown';
  filename: string;
  code: string;
}

export const PROTOCOL_FEASIBILITY_MATRIX = [
  {
    method: 'BLE Battery Service (0x180F / 0x2A19)',
    targets: 'Smartwatches, fitness bands, BLE headsets',
    twsMultiCell: 'Limited',
    chargingState: 'Optional (0x2A1A)',
    androidReliability: 'High (public API)',
    notes: 'Preferred primary path. Subscribe to CCCD 0x2902 for push notifications instead of polling.',
  },
  {
    method: 'HFP AT+IPHONEACCEV Broadcast',
    targets: 'Classic BT headphones, neckbands, speakers',
    twsMultiCell: 'No (single value)',
    chargingState: 'Dock flag only',
    androidReliability: 'Medium (OEM variance)',
    notes: 'Coarse 0–9 scale (~10% jumps). Parsed via ACTION_VENDOR_SPECIFIC_HEADSET_EVENT.',
  },
  {
    method: 'Hidden BluetoothDevice.getBatteryLevel()',
    targets: 'Paired Classic / BLE audio',
    twsMultiCell: 'No',
    chargingState: 'No',
    androidReliability: 'Blocked / Restricted',
    notes: '@hide non-SDK API on Android 14–16. Rejected as a core dependency.',
  },
  {
    method: 'Google Fast Pair (BLE 0xFE2C)',
    targets: 'Certified TWS earbuds',
    twsMultiCell: 'Yes (L / R / Case)',
    chargingState: 'Yes',
    androidReliability: 'System-restricted',
    notes: 'Play Services owns the encrypted channel; third-party apps cannot read arbitrary Fast Pair devices.',
  },
  {
    method: 'Vendor GATT / RFCOMM Adapters',
    targets: 'Realme, Sony, Samsung, OnePlus, Garmin',
    twsMultiCell: 'Yes (brand-specific)',
    chargingState: 'Yes',
    androidReliability: 'Adapter-dependent',
    notes: 'Isolated behind BatteryProtocolAdapter so new families plug in without changing core code.',
  },
  {
    method: 'CompanionDeviceManager (CDM)',
    targets: 'Smartwatches & companion wearables',
    twsMultiCell: 'N/A (lifecycle API)',
    chargingState: 'N/A',
    androidReliability: 'High (Android 12–16)',
    notes: 'Improves pairing UX and background survival; does NOT abstract battery reads itself.',
  },
];

export const KOTLIN_BLUEPRINT_SECTIONS: BlueprintSection[] = [
  {
    id: 'adapter',
    title: 'BatteryProtocolAdapter Interface',
    subtitle: 'Extensible contract separating brand protocols from core monitoring logic.',
    language: 'kotlin',
    filename: 'BatteryProtocolAdapter.kt',
    code: `package com.batterysense.core.bluetooth

import android.bluetooth.BluetoothDevice
import kotlinx.coroutines.flow.Flow

sealed interface BatteryReadingResult {
    data class Success(
        val overallPct: Int?,
        val leftPct: Int? = null,
        val rightPct: Int? = null,
        val casePct: Int? = null,
        val isCharging: Boolean = false,
        val rawHex: String? = null,
        val protocolName: String,
        val timestampMs: Long = System.currentTimeMillis()
    ) : BatteryReadingResult

    data class Unsupported(val reason: String) : BatteryReadingResult
    data class Error(val message: String, val recoverable: Boolean) : BatteryReadingResult
}

interface BatteryProtocolAdapter {
    val id: String
    val priority: Int // Lower runs first (e.g., 10 = BLE BAS, 20 = Vendor, 30 = HFP)
    val displayName: String

    suspend fun canHandle(device: BluetoothDevice): Boolean
    suspend fun readSnapshot(device: BluetoothDevice): BatteryReadingResult
    fun observe(device: BluetoothDevice): Flow<BatteryReadingResult>
}`,
  },
  {
    id: 'gatt',
    title: 'Standard BLE GATT BAS (0x180F / 0x2A19)',
    subtitle: 'Coroutine-backed GATT reader with CCCD (0x2902) notification subscription.',
    language: 'kotlin',
    filename: 'BleBatteryServiceAdapter.kt',
    code: `package com.batterysense.adapters.ble

import android.annotation.SuppressLint
import android.bluetooth.*
import android.content.Context
import com.batterysense.core.bluetooth.BatteryProtocolAdapter
import com.batterysense.core.bluetooth.BatteryReadingResult
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import java.util.UUID

private val BATTERY_SERVICE_UUID = UUID.fromString("0000180F-0000-1000-8000-00805F9B34FB")
private val BATTERY_LEVEL_CHAR_UUID = UUID.fromString("00002A19-0000-1000-8000-00805F9B34FB")
private val CCCD_UUID = UUID.fromString("00002902-0000-1000-8000-00805F9B34FB")

class BleBatteryServiceAdapter(
    private val context: Context
) : BatteryProtocolAdapter {
    override val id = "ble_bas_180f"
    override val priority = 10
    override val displayName = "BLE Battery Service (0x180F)"

    @SuppressLint("MissingPermission")
    override fun observe(device: BluetoothDevice): Flow<BatteryReadingResult> = callbackFlow {
        val gatt = device.connectGatt(context, false, object : BluetoothGattCallback() {
            override fun onConnectionStateChange(g: BluetoothGatt, status: Int, newState: Int) {
                if (newState == BluetoothProfile.STATE_CONNECTED) {
                    g.discoverServices()
                } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                    trySend(BatteryReadingResult.Error("Disconnected (status=$status)", true))
                }
            }

            override fun onServicesDiscovered(g: BluetoothGatt, status: Int) {
                val service = g.getService(BATTERY_SERVICE_UUID)
                val levelChar = service?.getCharacteristic(BATTERY_LEVEL_CHAR_UUID)
                if (levelChar == null) {
                    trySend(BatteryReadingResult.Unsupported("BAS 0x180F not exposed by peripheral"))
                    return
                }
                g.readCharacteristic(levelChar)
                if (levelChar.properties and BluetoothGattCharacteristic.PROPERTY_NOTIFY != 0) {
                    g.setCharacteristicNotification(levelChar, true)
                    levelChar.getDescriptor(CCCD_UUID)?.let { cccd ->
                        g.writeDescriptor(cccd, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE)
                    }
                }
            }

            override fun onCharacteristicRead(
                g: BluetoothGatt, c: BluetoothGattCharacteristic, value: ByteArray, status: Int
            ) {
                if (status == BluetoothGatt.GATT_SUCCESS && c.uuid == BATTERY_LEVEL_CHAR_UUID) {
                    emitLevel(value)
                }
            }

            override fun onCharacteristicChanged(
                g: BluetoothGatt, c: BluetoothGattCharacteristic, value: ByteArray
            ) {
                if (c.uuid == BATTERY_LEVEL_CHAR_UUID) emitLevel(value)
            }

            private fun emitLevel(value: ByteArray) {
                val level = value.firstOrNull()?.toInt()?.and(0xFF) ?: return
                if (level in 0..100) {
                    trySend(
                        BatteryReadingResult.Success(
                            overallPct = level,
                            rawHex = "0x%02X".format(level),
                            protocolName = displayName
                        )
                    )
                }
            }
        }, BluetoothDevice.TRANSPORT_LE)

        awaitClose { gatt?.close() }
    }

    override suspend fun canHandle(device: BluetoothDevice): Boolean =
        device.type == BluetoothDevice.DEVICE_TYPE_LE || device.type == BluetoothDevice.DEVICE_TYPE_DUAL

    override suspend fun readSnapshot(device: BluetoothDevice): BatteryReadingResult =
        BatteryReadingResult.Error("Use observe() for async GATT lifecycle", true)
}`,
  },
  {
    id: 'room',
    title: 'Room Database Schema & Entities',
    subtitle: 'Local-only SQLite persistence mirroring the web analytics model.',
    language: 'kotlin',
    filename: 'BatterySenseDatabase.kt',
    code: `package com.batterysense.data.local

import androidx.room.*

@Entity(tableName = "wearable_devices")
data class DeviceEntity(
    @PrimaryKey val id: String,
    val name: String,
    val brand: String?,
    val model: String?,
    val category: String,
    val protocolUsed: String,
    val batterySupport: String,
    val unavailableReason: String?,
    val designCapacityMah: Int?,
    val lastUpdatedAt: Long?
)

@Entity(
    tableName = "battery_samples",
    indices = [Index(value = ["deviceId", "timestamp"])],
    foreignKeys = [ForeignKey(
        entity = DeviceEntity::class,
        parentColumns = ["id"],
        childColumns = ["deviceId"],
        onDelete = ForeignKey.CASCADE
    )]
)
data class BatterySampleEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val deviceId: String,
    val timestamp: Long,
    val overallLevel: Int?,
    val leftLevel: Int?,
    val rightLevel: Int?,
    val caseLevel: Int?,
    val isCharging: Boolean,
    val qualityFlag: String, // valid | noisy | gap_boundary | charging
    val rawPayloadHex: String?,
    val sourceProtocol: String
)

@Entity(tableName = "alert_rules")
data class AlertRuleEntity(
    @PrimaryKey val deviceId: String, // "default" or specific device ID
    val enabled: Boolean,
    val lowThresholdPct: Int,
    val criticalThresholdPct: Int,
    val abnormalDrainPctPerHr: Float,
    val notifyFullCharge: Boolean,
    val notifyDisconnect: Boolean,
    val notifyUnavailable: Boolean
)`,
  },
  {
    id: 'manifest',
    title: 'AndroidManifest Permissions & Foreground Service',
    subtitle: 'Compliant Android 12–16 Bluetooth & connectedDevice declarations.',
    language: 'xml',
    filename: 'AndroidManifest.xml',
    code: `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <!-- Android 12+ scoped Bluetooth permissions -->
    <uses-permission
        android:name="android.permission.BLUETOOTH_SCAN"
        android:usesPermissionFlags="neverForLocation" />
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />

    <!-- Android 13+ Smart Alert notifications -->
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

    <!-- Android 14+ Foreground Service for active GATT monitoring -->
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_CONNECTED_DEVICE" />

    <!-- Legacy Android 8–11 compatibility -->
    <uses-permission
        android:name="android.permission.ACCESS_FINE_LOCATION"
        android:maxSdkVersion="30" />

    <uses-feature android:name="android.hardware.bluetooth_le" android:required="false" />

    <application android:label="Battery Sense">
        <service
            android:name=".service.BatteryMonitorService"
            android:exported="false"
            android:foregroundServiceType="connectedDevice" />
    </application>
</manifest>`,
  },
  {
    id: 'architecture',
    title: 'Full Module & Package Structure',
    subtitle: 'Clean Architecture modularization with Hilt DI and WorkManager.',
    language: 'markdown',
    filename: 'ARCHITECTURE.md',
    code: `# Battery Sense — Native Android Architecture (Kotlin + Jetpack Compose)

Recommended Stack (Latest Stable):
- Language: Kotlin 2.x + Coroutines & Flow
- UI: Jetpack Compose + Material 3 (Dynamic Color + Pure OLED Dark)
- DI: Hilt (Dagger)
- Persistence: Room Database (100% local, zero cloud upload)
- Background: ForegroundService (connectedDevice) + WorkManager (daily rollups)
- Discovery: CompanionDeviceManager + BluetoothLeScanner (bounded scan windows)
- Testing: JUnit 5 + Turbine (Flow testing) + Compose UI Tests

Core Modules:
1. app — Entry point, Navigation 3 / Compose NavHost, Material 3 OLED theme
2. core-bluetooth — Discovery, connection pool, CompanionDeviceManager helper
3. core-protocol — BatteryProtocolAdapter contract + adapter priority registry
4. adapter-ble-bas — Standard GATT 0x180F / 0x2A19 / 0x2A1A / CCCD 0x2902
5. adapter-hfp-classic — Public ACTION_VENDOR_SPECIFIC_HEADSET_EVENT parser
6. adapter-vendor — Opt-in extensible parsers for TWS L/R/Case protocols
7. core-monitoring — Discharge segmentation, gap/charge exclusion, ETA math
8. core-health — Consistency variance, anomaly detection, behavioral estimate
9. core-data — Room DB, DAOs, CSV/JSON local exporter, DataStore preferences
10. core-alerts — Notification channels, per-device thresholds, cooldown store
11. feature-{dashboard,devices,analytics,health,settings} — Compose screens + ViewModels

Important Honesty Guarantee:
- Never rely on reflection to invoke hidden BluetoothDevice.getBatteryLevel().
- Never display fake compatibility or chemical mAh capacity without adequate data.
- Clearly distinguish current battery charge % from estimated battery health.`,
  },
];

export function buildFullBlueprintMarkdown(): string {
  const matrixRows = PROTOCOL_FEASIBILITY_MATRIX.map(
    (r) =>
      `| ${r.method} | ${r.targets} | ${r.twsMultiCell} | ${r.chargingState} | ${r.androidReliability} | ${r.notes} |`
  ).join('\n');

  const codeBlocks = KOTLIN_BLUEPRINT_SECTIONS.map(
    (s) => `## ${s.title}\n\n${s.subtitle}\n\n\`\`\`${s.language}\n${s.code}\n\`\`\``
  ).join('\n\n');

  return `# Battery Sense — Native Android Architecture Blueprint

Generated locally by **Battery Sense**.

## Technical Feasibility Matrix

| Protocol / API | Target Devices | TWS L/R/Case | Charging State | Android 14–16 Reliability | Notes |
| --- | --- | --- | --- | --- | --- |
${matrixRows}

${codeBlocks}
`;
}
