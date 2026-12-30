import type { GattCharacteristicInfo, GattServiceInfo, WearableDevice } from '../types/battery';

/**
 * Standard Bluetooth SIG UUID registry (16-bit short code -> full 128-bit lowercase).
 */
export const BLE_STANDARD_SERVICES: Record<string, string> = {
  '0000180f-0000-1000-8000-00805f9b34fb': 'Battery Service (BAS)',
  '0000180a-0000-1000-8000-00805f9b34fb': 'Device Information Service',
  '00001800-0000-1000-8000-00805f9b34fb': 'Generic Access Profile',
  '00001801-0000-1000-8000-00805f9b34fb': 'Generic Attribute Profile',
  '0000fe2c-0000-1000-8000-00805f9b34fb': 'Google Fast Pair Service',
  '0000180d-0000-1000-8000-00805f9b34fb': 'Heart Rate Service',
};

export const BLE_STANDARD_CHARACTERISTICS: Record<string, string> = {
  '00002a19-0000-1000-8000-00805f9b34fb': 'Battery Level',
  '00002a1a-0000-1000-8000-00805f9b34fb': 'Battery Power State',
  '00002a1b-0000-1000-8000-00805f9b34fb': 'Battery Level State',
  '00002a29-0000-1000-8000-00805f9b34fb': 'Manufacturer Name',
  '00002a24-0000-1000-8000-00805f9b34fb': 'Model Number',
  '00002a26-0000-1000-8000-00805f9b34fb': 'Firmware Revision',
  '00002a00-0000-1000-8000-00805f9b34fb': 'Device Name',
  '00002902-0000-1000-8000-00805f9b34fb': 'Client Characteristic Config (CCCD)',
};

export function shortUuid(uuid: string): string {
  const lower = uuid.toLowerCase();
  const match = /^0000([0-9a-f]{4})-0000-1000-8000-00805f9b34fb$/.exec(lower);
  if (match) return `0x${match[1].toUpperCase()}`;
  return uuid.toUpperCase();
}

export function dataViewToHex(view: DataView): string {
  const parts: string[] = [];
  for (let i = 0; i < view.byteLength; i += 1) {
    parts.push(`0x${view.getUint8(i).toString(16).padStart(2, '0').toUpperCase()}`);
  }
  return parts.join(' ');
}

export function decodeBatteryCharacteristicValue(view: DataView): {
  level: number | null;
  hex: string;
} {
  const hex = dataViewToHex(view);
  if (view.byteLength < 1) return { level: null, hex };
  const raw = view.getUint8(0);
  if (raw > 100) return { level: null, hex };
  return { level: raw, hex };
}

export interface WebBluetoothApiStatus {
  supported: boolean;
  reason: string | null;
}

export function checkWebBluetoothSupport(): WebBluetoothApiStatus {
  if (typeof navigator === 'undefined') {
    return { supported: false, reason: 'Browser runtime unavailable.' };
  }
  const nav = navigator as Navigator & { bluetooth?: Bluetooth };
  if (!nav.bluetooth) {
    return {
      supported: false,
      reason:
        'Web Bluetooth is unavailable in this browser. Use Chromium (Chrome, Edge, Brave, or Android Chrome) over HTTPS for real BLE GATT scanning.',
    };
  }
  return { supported: true, reason: null };
}

export interface ConnectedBleSession {
  device: WearableDevice;
  initialLevel: number | null;
  initialRawHex: string | null;
  disconnect: () => void;
}

interface BluetoothCharacteristicPropertiesLike {
  read: boolean;
  write: boolean;
  writeWithoutResponse: boolean;
  notify: boolean;
  indicate: boolean;
}

interface BluetoothRemoteGATTCharacteristicLike {
  uuid: string;
  properties: BluetoothCharacteristicPropertiesLike;
  readValue: () => Promise<DataView>;
  startNotifications: () => Promise<BluetoothRemoteGATTCharacteristicLike>;
  addEventListener: (type: string, listener: (event: Event) => void) => void;
  value?: DataView;
}

interface BluetoothRemoteGATTServiceLike {
  uuid: string;
  getCharacteristics: () => Promise<BluetoothRemoteGATTCharacteristicLike[]>;
}

interface BluetoothRemoteGATTServerLike {
  connected: boolean;
  connect: () => Promise<BluetoothRemoteGATTServerLike>;
  disconnect: () => void;
  getPrimaryServices: () => Promise<BluetoothRemoteGATTServiceLike[]>;
}

interface BluetoothDeviceLike {
  id: string;
  name?: string;
  gatt?: BluetoothRemoteGATTServerLike;
  addEventListener: (type: string, listener: () => void) => void;
}

interface Bluetooth {
  requestDevice: (options: {
    acceptAllDevices?: boolean;
    optionalServices?: string[];
    filters?: Array<{ services?: string[] }>;
  }) => Promise<BluetoothDeviceLike>;
}

function propsToList(props: BluetoothCharacteristicPropertiesLike): string[] {
  const list: string[] = [];
  if (props.read) list.push('READ');
  if (props.notify) list.push('NOTIFY');
  if (props.indicate) list.push('INDICATE');
  if (props.write) list.push('WRITE');
  if (props.writeWithoutResponse) list.push('WRITE_NO_RSP');
  return list;
}

/**
 * Real Web Bluetooth GATT Battery Service (0x180F / 0x2A19) connector.
 * Does NOT fabricate readings if the device lacks Battery Service.
 */
export async function connectRealBleDevice(params: {
  onBatteryUpdate: (deviceId: string, level: number, rawHex: string) => void;
  onDisconnect: (deviceId: string) => void;
}): Promise<ConnectedBleSession> {
  const status = checkWebBluetoothSupport();
  if (!status.supported) {
    throw new Error(status.reason ?? 'Web Bluetooth is not supported in this browser.');
  }

  const bluetooth = (navigator as Navigator & { bluetooth: Bluetooth }).bluetooth;
  const btDevice = await bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: [
      'battery_service',
      'device_information',
      '0000fe2c-0000-1000-8000-00805f9b34fb',
    ],
  });

  if (!btDevice.gatt) {
    throw new Error(
      `${btDevice.name ?? 'Selected device'} does not expose a GATT server in Web Bluetooth.`
    );
  }

  const server = await btDevice.gatt.connect();
  const discoveredServices: GattServiceInfo[] = [];
  let brand: string | null = null;
  let model: string | null = null;
  let initialLevel: number | null = null;
  let initialRawHex: string | null = null;
  let hasBatteryService = false;
  let hasFastPair = false;

  const decoder = new TextDecoder('utf-8');

  try {
    const primaryServices = await server.getPrimaryServices();
    for (const svc of primaryServices) {
      const svcUuid = svc.uuid.toLowerCase();
      if (svcUuid === '0000180f-0000-1000-8000-00805f9b34fb') hasBatteryService = true;
      if (svcUuid === '0000fe2c-0000-1000-8000-00805f9b34fb') hasFastPair = true;

      const charsInfo: GattCharacteristicInfo[] = [];
      try {
        const chars = await svc.getCharacteristics();
        for (const ch of chars) {
          const chUuid = ch.uuid.toLowerCase();
          const props = propsToList(ch.properties);
          let lastRawHex: string | null = null;
          let decodedValue: string | null = null;
          let supported = false;

          if (chUuid === '00002a19-0000-1000-8000-00805f9b34fb') {
            supported = true;
            if (ch.properties.read) {
              try {
                const view = await ch.readValue();
                const decoded = decodeBatteryCharacteristicValue(view);
                lastRawHex = decoded.hex;
                if (decoded.level !== null) {
                  initialLevel = decoded.level;
                  initialRawHex = decoded.hex;
                  decodedValue = `${decoded.level}%`;
                }
              } catch {
                decodedValue = 'Read blocked by peripheral';
              }
            }
            if (ch.properties.notify) {
              try {
                await ch.startNotifications();
                ch.addEventListener('characteristicvaluechanged', (ev) => {
                  const target = ev.target as unknown as BluetoothRemoteGATTCharacteristicLike;
                  if (!target?.value) return;
                  const decoded = decodeBatteryCharacteristicValue(target.value);
                  if (decoded.level !== null) {
                    params.onBatteryUpdate(btDevice.id, decoded.level, decoded.hex);
                  }
                });
              } catch {
                // Notification subscription optional if peripheral rejects CCCD write
              }
            }
          } else if (
            chUuid === '00002a29-0000-1000-8000-00805f9b34fb' ||
            chUuid === '00002a24-0000-1000-8000-00805f9b34fb' ||
            chUuid === '00002a26-0000-1000-8000-00805f9b34fb'
          ) {
            supported = true;
            if (ch.properties.read) {
              try {
                const view = await ch.readValue();
                lastRawHex = dataViewToHex(view);
                const text = decoder.decode(view.buffer).replace(/\0/g, '').trim();
                decodedValue = text || null;
                if (chUuid === '00002a29-0000-1000-8000-00805f9b34fb') brand = text || null;
                if (chUuid === '00002a24-0000-1000-8000-00805f9b34fb') model = text || null;
              } catch {
                decodedValue = 'Unavailable';
              }
            }
          }

          charsInfo.push({
            uuid: shortUuid(chUuid),
            name: BLE_STANDARD_CHARACTERISTICS[chUuid] ?? 'Vendor Characteristic',
            properties: props,
            lastRawHex,
            decodedValue,
            supported,
          });
        }
      } catch {
        // Characteristics inaccessible without pairing/bond
      }

      discoveredServices.push({
        uuid: shortUuid(svcUuid),
        name: BLE_STANDARD_SERVICES[svcUuid] ?? 'Custom Vendor Service',
        isStandard: Boolean(BLE_STANDARD_SERVICES[svcUuid]),
        characteristics: charsInfo,
      });
    }
  } catch {
    // Some peripherals deny primary service enumeration over Web Bluetooth
  }

  btDevice.addEventListener('gattserverdisconnected', () => {
    params.onDisconnect(btDevice.id);
  });

  const protocolChain = ['BLE GATT BAS (0x180F / 0x2A19)'];
  if (hasFastPair) protocolChain.push('Google Fast Pair (0xFE2C detected)');
  protocolChain.push('Device Info (0x180A)');

  const device: WearableDevice = {
    id: btDevice.id,
    name: btDevice.name?.trim() || 'Bluetooth Wearable',
    brand,
    model,
    category: 'other',
    addressHint: `BLE-${btDevice.id.slice(0, 6).toUpperCase()}`,
    connectionState: 'connected',
    batterySupport: hasBatteryService && initialLevel !== null ? 'standard_ble' : 'unavailable',
    protocolUsed: hasBatteryService ? 'BLE GATT BAS (0x180F)' : 'None exposed over Web BLE',
    protocolChain,
    unavailableReason:
      hasBatteryService && initialLevel !== null
        ? null
        : 'Device connected via Web Bluetooth, but did not expose a readable Battery Level characteristic (0x2A19). Many TWS earbuds expose battery only over Android Classic HFP or proprietary vendor channels.',
    source: 'web_bluetooth',
    isPaired: true,
    isTws: false,
    supportsChargingState: false,
    supportsCaseBattery: false,
    designCapacityMah: null,
    nominalRuntimeHours: null,
    capabilities: discoveredServices,
    lastUpdatedAt: initialLevel !== null ? Date.now() : null,
  };

  return {
    device,
    initialLevel,
    initialRawHex,
    disconnect: () => {
      try {
        if (btDevice.gatt?.connected) {
          btDevice.gatt.disconnect();
        }
      } catch {
        // Ignore disconnect race
      }
    },
  };
}
