import asyncio
import json
from bless import (
    BlessServer,
    BlessGATTService,
    BlessGATTCharacteristic,
    GATTCharacteristicProperties,
    GATTAttributePermissions,
)

# Configuration
DEVICE_NAME = "DriveMate"
SERVICE_UUID = "12345678-1234-5678-1234-56789abcdef0"
CHARACTERISTIC_UUID = "abcdef01-1234-5678-1234-56789abcdef0"


def get_sensor_data():
    """Generate sensor data JSON."""
    return {
        "status": "AWAKE",
        "eyes_closed": False,
        "crash": False,
        "buzzer": False,
        "accel_x": 0.12,
        "accel_y": 0.05,
        "accel_z": 9.81
    }


async def send_notifications(characteristic):
    """Send JSON notification every second."""
    while True:
        try:
            sensor_data = get_sensor_data()
            notification_json = json.dumps(sensor_data)
            notification_bytes = notification_json.encode('utf-8')
            
            await characteristic.notify(notification_bytes)
            print(f"Notification sent: {sensor_data}")
            
            await asyncio.sleep(1)
        except Exception as e:
            print(f"Error sending notification: {e}")
            await asyncio.sleep(1)


async def run_ble_server():
    """Run the BLE GATT server."""
    # Initialize sensor data
    sensor_data = get_sensor_data()
    initial_value = json.dumps(sensor_data).encode('utf-8')
    
    # Create server
    server = BlessServer(name=DEVICE_NAME)
    
    # Create service
    service = BlessGATTService(
        uuid=SERVICE_UUID,
        primary=True
    )
    
    # Create characteristic with READ and NOTIFY properties
    characteristic = BlessGATTCharacteristic(
        uuid=CHARACTERISTIC_UUID,
        properties={
            GATTCharacteristicProperties.read,
            GATTCharacteristicProperties.notify
        },
        permissions={
            GATTAttributePermissions.readable
        },
        value=initial_value
    )
    
    # Add characteristic to service
    service.add_characteristic(characteristic)
    
    # Add service to server
    server.add_gatt_service(service)
    
    # Start server with automatic advertising
    async with server:
        print("DriveMate BLE Server Started")
        
        # Create and run notification task
        notification_task = asyncio.create_task(send_notifications(characteristic))
        
        try:
            # Keep server running indefinitely
            while True:
                await asyncio.sleep(1)
        except KeyboardInterrupt:
            print("\nShutting down BLE server...")
        finally:
            notification_task.cancel()
            try:
                await notification_task
            except asyncio.CancelledError:
                pass


async def main():
    """Main entry point."""
    await run_ble_server()


if __name__ == "__main__":
    asyncio.run(main())
