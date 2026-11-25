// UUIDs must match the ESP32 firmware
export const SERVICE_UUID = '7b1c0001-5f3a-4e2b-9c6d-3a1f0e5d8a10';
export const DATA_UUID = '7b1c0002-5f3a-4e2b-9c6d-3a1f0e5d8a10';
export const CONTROL_UUID = '7b1c0003-5f3a-4e2b-9c6d-3a1f0e5d8a10';

export const bleSupported = () =>
  typeof navigator !== 'undefined' && 'bluetooth' in navigator;

export async function connectDevice({ onSample, onDisconnect }) {
  const device = await navigator.bluetooth.requestDevice({
    filters: [{ namePrefix: 'FloodMonitor' }],
    optionalServices: [SERVICE_UUID],
  });
  device.addEventListener('gattserverdisconnected', onDisconnect);

  const server = await device.gatt.connect();
  const service = await server.getPrimaryService(SERVICE_UUID);
  const dataChar = await service.getCharacteristic(DATA_UUID);
  const controlChar = await service.getCharacteristic(CONTROL_UUID);

  dataChar.addEventListener('characteristicvaluechanged', (e) => {
    // Format: "level,temp,status,distance"
    const text = new TextDecoder().decode(e.target.value);
    const p = text.split(',').map(Number);
    if (p.length < 4 || p.some(Number.isNaN)) return;
    onSample({ level: p[0], temp: p[1], status: p[2], distance: p[3], time: Date.now() });
  });
  await dataChar.startNotifications();

  return {
    name: device.name,
    send: (cmd) => controlChar.writeValue(new TextEncoder().encode(cmd)),
    disconnect: () => device.gatt.connected && device.gatt.disconnect(),
  };
}
