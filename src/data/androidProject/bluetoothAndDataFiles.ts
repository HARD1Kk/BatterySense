import type { AndroidProjectFile } from './configFiles';

export const ANDROID_BLUETOOTH_AND_DATA_FILES: AndroidProjectFile[] = [
  {
    path: 'app/src/main/java/com/batterysense/BatterySenseApp.kt',
    content: `package com.batterysense

import android.app.Application
import com.batterysense.service.SmartAlertNotifier
import com.batterysense.worker.AnalyticsRollupWorker

class BatterySenseApp : Application() {
    override fun onCreate() {
        super.onCreate()
        SmartAlertNotifier.ensureChannels(this)
        AnalyticsRollupWorker.schedule(this)
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/batterysense/model/Models.kt',
    content: `package com.batterysense.model

enum class DeviceCategory(val label: String) {
    TWS_EARBUDS("TWS Earbuds"),
    HEADPHONES("Headphones"),
    NECKBAND("Neckband"),
    SMARTWATCH("Smartwatch"),
    FITNESS_BAND("Fitness Band"),
    SPEAKER("Bluetooth Speaker"),
    OTHER("Bluetooth Accessory")
}

enum class BatterySupportLevel(val label: String) {
    FULL_MULTI_CELL("Full multi-cell (L/R/Case)"),
    STANDARD_BLE("Standard BLE GATT (0x180F)"),
    SINGLE_LEVEL_LIMITED("Coarse single-level (HFP)"),
    UNAVAILABLE("Monitoring unavailable")
}

enum class SampleQuality {
    VALID,
    NOISY,
    GAP_BOUNDARY,
    CHARGING
}

data class GattCapabilityInfo(
    val serviceUuid: String,
    val serviceName: String,
    val characteristicUuid: String,
    val properties: String,
    val rawHex: String?,
    val decodedValue: String?
)

data class WearableDevice(
    val id: String,
    val name: String,
    val brand: String?,
    val model: String?,
    val category: DeviceCategory,
    val address: String,
    val isConnected: Boolean,
    val batterySupport: BatterySupportLevel,
    val protocolUsed: String,
    val unavailableReason: String? = null,
    val isSimulated: Boolean = false,
    val isTws: Boolean = false,
    val designCapacityMah: Int? = null,
    val lastUpdatedAt: Long? = null,
    val capabilities: List<GattCapabilityInfo> = emptyList()
)

data class BatterySample(
    val id: Long = 0,
    val deviceId: String,
    val timestamp: Long,
    val overallLevel: Int?,
    val leftLevel: Int? = null,
    val rightLevel: Int? = null,
    val caseLevel: Int? = null,
    val isCharging: Boolean = false,
    val isCaseCharging: Boolean = false,
    val qualityFlag: SampleQuality = SampleQuality.VALID,
    val rawPayloadHex: String? = null,
    val sourceProtocol: String,
    val isSimulated: Boolean = false
)

data class ConsumptionSummary(
    val startLevel: Int?,
    val currentLevel: Int?,
    val totalConsumedPct: Double,
    val monitoringDurationMs: Long,
    val avgDrainPerHour: Double?,
    val estimatedRemainingMs: Long?,
    val excludedChargingEvents: Int,
    val excludedGaps: Int,
    val excludedNoisySamples: Int,
    val hasSufficientData: Boolean,
    val insufficientReason: String?
)

enum class HealthStatus(val label: String) {
    GOOD("Healthy trend (Estimate)"),
    FAIR("Minor wear (Estimate)"),
    DEGRADING("Degrading trend (Estimate)"),
    INSUFFICIENT_DATA("Insufficient data")
}

data class BatteryHealthEstimate(
    val status: HealthStatus,
    val estimatedScore: Int?,
    val dischargeConsistencyPct: Int?,
    val abnormalDrainCount: Int,
    val baselineDrainPerHour: Double?,
    val recentDrainPerHour: Double?,
    val degradationPctEstimate: Double?,
    val estimatedEffectiveCapacityMah: Int?,
    val capacityNote: String,
    val chargingSummary: String
)

data class DeviceAlertRule(
    val deviceId: String = "default",
    val enabled: Boolean = true,
    val lowThresholdPct: Int = 25,
    val criticalThresholdPct: Int = 12,
    val abnormalDrainPctPerHr: Double = 18.0,
    val notifyFullCharge: Boolean = true,
    val notifyDisconnect: Boolean = true,
    val notifyUnavailable: Boolean = true
)

data class AlertEvent(
    val id: String,
    val deviceId: String,
    val deviceName: String,
    val type: String,
    val severity: String,
    val title: String,
    val message: String,
    val timestamp: Long,
    val isSimulated: Boolean
)
`,
  },
  {
    path: 'app/src/main/java/com/batterysense/bluetooth/BatteryProtocolAdapter.kt',
    content: `package com.batterysense.bluetooth

import android.bluetooth.BluetoothDevice
import com.batterysense.model.GattCapabilityInfo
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
        val capabilities: List<GattCapabilityInfo> = emptyList(),
        val timestampMs: Long = System.currentTimeMillis()
    ) : BatteryReadingResult

    data class Unsupported(val reason: String) : BatteryReadingResult
    data class Error(val message: String, val recoverable: Boolean) : BatteryReadingResult
}

/**
 * Extensible device adapter contract.
 * Implement this interface to add brand-specific TWS or wearable protocols
 * without changing the core Battery Sense monitoring engine.
 */
interface BatteryProtocolAdapter {
    val id: String
    val priority: Int
    val displayName: String

    fun canHandle(device: BluetoothDevice): Boolean
    fun observe(device: BluetoothDevice): Flow<BatteryReadingResult>
}

class ProtocolRegistry(private val adapters: List<BatteryProtocolAdapter>) {
    fun resolveAdapter(device: BluetoothDevice): BatteryProtocolAdapter? =
        adapters.sortedBy { it.priority }.firstOrNull { it.canHandle(device) }
}
`,
  },
  {
    path: 'app/src/main/java/com/batterysense/bluetooth/BleBatteryServiceAdapter.kt',
    content: `package com.batterysense.bluetooth

import android.annotation.SuppressLint
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothProfile
import android.content.Context
import android.os.Build
import com.batterysense.model.GattCapabilityInfo
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import java.util.UUID

class BleBatteryServiceAdapter(
    private val context: Context
) : BatteryProtocolAdapter {

    override val id: String = "ble_bas_180f"
    override val priority: Int = 10
    override val displayName: String = "BLE Battery Service (0x180F)"

    override fun canHandle(device: BluetoothDevice): Boolean =
        device.type == BluetoothDevice.DEVICE_TYPE_LE ||
            device.type == BluetoothDevice.DEVICE_TYPE_DUAL

    @SuppressLint("MissingPermission")
    override fun observe(device: BluetoothDevice): Flow<BatteryReadingResult> = callbackFlow {
        val gatt = device.connectGatt(
            context,
            false,
            object : BluetoothGattCallback() {
                override fun onConnectionStateChange(g: BluetoothGatt, status: Int, newState: Int) {
                    if (newState == BluetoothProfile.STATE_CONNECTED) {
                        g.discoverServices()
                    } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                        trySend(BatteryReadingResult.Error("Disconnected (status=$status)", true))
                    }
                }

                override fun onServicesDiscovered(g: BluetoothGatt, status: Int) {
                    val bas = g.getService(BATTERY_SERVICE_UUID)
                    val levelChar = bas?.getCharacteristic(BATTERY_LEVEL_CHAR_UUID)
                    if (levelChar == null) {
                        trySend(
                            BatteryReadingResult.Unsupported(
                                "Peripheral does not expose standard BLE Battery Service (0x180F / 0x2A19)."
                            )
                        )
                        return
                    }

                    g.readCharacteristic(levelChar)

                    val canNotify =
                        (levelChar.properties and BluetoothGattCharacteristic.PROPERTY_NOTIFY) != 0
                    if (canNotify) {
                        g.setCharacteristicNotification(levelChar, true)
                        val cccd = levelChar.getDescriptor(CCCD_UUID)
                        if (cccd != null) {
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                g.writeDescriptor(cccd, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE)
                            } else {
                                @Suppress("DEPRECATION")
                                cccd.value = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
                                @Suppress("DEPRECATION")
                                g.writeDescriptor(cccd)
                            }
                        }
                    }
                }

                override fun onCharacteristicRead(
                    g: BluetoothGatt,
                    characteristic: BluetoothGattCharacteristic,
                    value: ByteArray,
                    status: Int
                ) {
                    if (status == BluetoothGatt.GATT_SUCCESS &&
                        characteristic.uuid == BATTERY_LEVEL_CHAR_UUID
                    ) {
                        emitBattery(value)
                    }
                }

                override fun onCharacteristicChanged(
                    g: BluetoothGatt,
                    characteristic: BluetoothGattCharacteristic,
                    value: ByteArray
                ) {
                    if (characteristic.uuid == BATTERY_LEVEL_CHAR_UUID) {
                        emitBattery(value)
                    }
                }

                private fun emitBattery(bytes: ByteArray) {
                    val raw = bytes.firstOrNull()?.toInt()?.and(0xFF) ?: return
                    if (raw !in 0..100) return
                    val hex = "0x%02X".format(raw)
                    trySend(
                        BatteryReadingResult.Success(
                            overallPct = raw,
                            rawHex = hex,
                            protocolName = displayName,
                            capabilities = listOf(
                                GattCapabilityInfo(
                                    serviceUuid = "0x180F",
                                    serviceName = "Battery Service (BAS)",
                                    characteristicUuid = "0x2A19",
                                    properties = "READ, NOTIFY",
                                    rawHex = hex,
                                    decodedValue = "$raw%"
                                )
                            )
                        )
                    )
                }
            },
            BluetoothDevice.TRANSPORT_LE
        )

        awaitClose {
            gatt?.disconnect()
            gatt?.close()
        }
    }

    companion object {
        val BATTERY_SERVICE_UUID: UUID =
            UUID.fromString("0000180F-0000-1000-8000-00805F9B34FB")
        val BATTERY_LEVEL_CHAR_UUID: UUID =
            UUID.fromString("00002A19-0000-1000-8000-00805F9B34FB")
        val CCCD_UUID: UUID =
            UUID.fromString("00002902-0000-1000-8000-00805F9B34FB")
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/batterysense/bluetooth/HfpBatteryReceiver.kt',
    content: `package com.batterysense.bluetooth

import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothHeadset
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow

/**
 * Public HFP vendor-specific AT event receiver (AT+IPHONEACCEV).
 * Provides coarse 0–9 scale battery fallback (~10% granularity) for Classic audio headsets
 * without using hidden reflection APIs.
 */
class HfpBatteryReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context?, intent: Intent?) {
        if (intent?.action != BluetoothHeadset.ACTION_VENDOR_SPECIFIC_HEADSET_EVENT) return
        val cmd = intent.getStringExtra(BluetoothHeadset.EXTRA_VENDOR_SPECIFIC_HEADSET_EVENT_CMD)
            ?: return
        if (!cmd.equals("+IPHONEACCEV", ignoreCase = true)) return

        val args = intent.getSerializableExtra(
            BluetoothHeadset.EXTRA_VENDOR_SPECIFIC_HEADSET_EVENT_ARGS
        ) as? Array<*> ?: return

        val device = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE)
        } ?: return

        val parsedPct = parseIphoneAccEvBattery(args) ?: return
        _events.tryEmit(
            HfpBatteryEvent(
                address = device.address,
                batteryPct = parsedPct,
                rawCommand = "AT+IPHONEACCEV",
                timestampMs = System.currentTimeMillis()
            )
        )
    }

    private fun parseIphoneAccEvBattery(args: Array<*>): Int? {
        if (args.size < 3) return null
        val count = (args[0] as? Int) ?: return null
        var index = 1
        repeat(count) {
            if (index + 1 >= args.size) return null
            val key = args[index] as? Int
            val value = args[index + 1] as? Int
            if (key == 1 && value != null && value in 0..9) {
                return (value + 1) * 10
            }
            index += 2
        }
        return null
    }

    data class HfpBatteryEvent(
        val address: String,
        val batteryPct: Int,
        val rawCommand: String,
        val timestampMs: Long
    )

    companion object {
        private val _events = MutableSharedFlow<HfpBatteryEvent>(extraBufferCapacity = 16)
        val events: SharedFlow<HfpBatteryEvent> = _events
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/batterysense/data/local/BatterySenseDatabase.kt',
    content: `package com.batterysense.data.local

import android.content.Context
import androidx.room.*
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "wearable_devices")
data class DeviceEntity(
    @PrimaryKey val id: String,
    val name: String,
    val brand: String?,
    val model: String?,
    val category: String,
    val address: String,
    val isConnected: Boolean,
    val batterySupport: String,
    val protocolUsed: String,
    val unavailableReason: String?,
    val isSimulated: Boolean,
    val isTws: Boolean,
    val designCapacityMah: Int?,
    val lastUpdatedAt: Long?
)

@Entity(
    tableName = "battery_samples",
    indices = [Index(value = ["deviceId", "timestamp"])],
    foreignKeys = [
        ForeignKey(
            entity = DeviceEntity::class,
            parentColumns = ["id"],
            childColumns = ["deviceId"],
            onDelete = ForeignKey.CASCADE
        )
    ]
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
    val isCaseCharging: Boolean,
    val qualityFlag: String,
    val rawPayloadHex: String?,
    val sourceProtocol: String,
    val isSimulated: Boolean
)

@Entity(tableName = "alert_rules")
data class AlertRuleEntity(
    @PrimaryKey val deviceId: String,
    val enabled: Boolean,
    val lowThresholdPct: Int,
    val criticalThresholdPct: Int,
    val abnormalDrainPctPerHr: Double,
    val notifyFullCharge: Boolean,
    val notifyDisconnect: Boolean,
    val notifyUnavailable: Boolean
)

@Dao
interface BatterySenseDao {
    @Query("SELECT * FROM wearable_devices ORDER BY isConnected DESC, name ASC")
    fun observeDevices(): Flow<List<DeviceEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertDevice(device: DeviceEntity)

    @Query("SELECT * FROM battery_samples ORDER BY timestamp ASC")
    fun observeAllSamples(): Flow<List<BatterySampleEntity>>

    @Insert
    suspend fun insertSample(sample: BatterySampleEntity)

    @Query("DELETE FROM battery_samples WHERE timestamp < :cutoffMs")
    suspend fun pruneOlderThan(cutoffMs: Long)

    @Query("DELETE FROM battery_samples")
    suspend fun clearSamples()

    @Query("SELECT * FROM alert_rules")
    fun observeRules(): Flow<List<AlertRuleEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertRule(rule: AlertRuleEntity)
}

@Database(
    entities = [DeviceEntity::class, BatterySampleEntity::class, AlertRuleEntity::class],
    version = 1,
    exportSchema = false
)
abstract class BatterySenseDatabase : RoomDatabase() {
    abstract fun dao(): BatterySenseDao

    companion object {
        @Volatile
        private var INSTANCE: BatterySenseDatabase? = null

        fun getInstance(context: Context): BatterySenseDatabase =
            INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    BatterySenseDatabase::class.java,
                    "battery_sense_local.db"
                ).build().also { INSTANCE = it }
            }
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/batterysense/service/BatteryMonitorService.kt',
    content: `package com.batterysense.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.IBinder
import androidx.core.app.NotificationCompat

object SmartAlertNotifier {
    const val CHANNEL_MONITOR = "battery_sense_monitor"
    const val CHANNEL_ALERTS = "battery_sense_alerts"

    fun ensureChannels(context: Context) {
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        manager.createNotificationChannel(
            NotificationChannel(
                CHANNEL_MONITOR,
                "Active Monitoring",
                NotificationManager.IMPORTANCE_LOW
            )
        )
        manager.createNotificationChannel(
            NotificationChannel(
                CHANNEL_ALERTS,
                "Smart Battery Alerts",
                NotificationManager.IMPORTANCE_DEFAULT
            )
        )
    }

    fun buildMonitorNotification(context: Context, text: String): Notification =
        NotificationCompat.Builder(context, CHANNEL_MONITOR)
            .setSmallIcon(android.R.drawable.ic_lock_idle_charging)
            .setContentTitle("Battery Sense")
            .setContentText(text)
            .setOngoing(true)
            .build()

    fun sendAlert(context: Context, id: Int, title: String, body: String) {
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        val notification = NotificationCompat.Builder(context, CHANNEL_ALERTS)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .build()
        manager.notify(id, notification)
    }
}

class BatteryMonitorService : Service() {
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        SmartAlertNotifier.ensureChannels(this)
        startForeground(
            1001,
            SmartAlertNotifier.buildMonitorNotification(
                this,
                "Monitoring connected wearables locally"
            )
        )
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
`,
  },
  {
    path: 'app/src/main/java/com/batterysense/worker/AnalyticsRollupWorker.kt',
    content: `package com.batterysense.worker

import android.content.Context
import androidx.work.*
import com.batterysense.data.local.BatterySenseDatabase
import java.util.concurrent.TimeUnit

class AnalyticsRollupWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val retentionMs = TimeUnit.DAYS.toMillis(90)
        val cutoff = System.currentTimeMillis() - retentionMs
        BatterySenseDatabase.getInstance(applicationContext).dao().pruneOlderThan(cutoff)
        return Result.success()
    }

    companion object {
        private const val WORK_NAME = "battery_sense_daily_rollup"

        fun schedule(context: Context) {
            val request = PeriodicWorkRequestBuilder<AnalyticsRollupWorker>(1, TimeUnit.DAYS)
                .setConstraints(
                    Constraints.Builder()
                        .setRequiresBatteryNotLow(true)
                        .build()
                )
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request
            )
        }
    }
}
`,
  },
];
