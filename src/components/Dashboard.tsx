import React, { useState, useEffect, useRef } from 'react';
import Logo from './Logo';
import {
  LogOut,
  Lock,
  LayoutDashboard,
  Phone,
  Bluetooth,
  MapPin,
  AlertTriangle,
  Volume2,
  VolumeX,
  Activity,
  Terminal,
  Plus,
  Trash2,
  ChevronDown,
  Menu,
  X,
} from 'lucide-react';

const BLE_SERVICE_UUID = '12345678-1234-5678-1234-56789abcdef0';
const BLE_CHARACTERISTIC_UUID = 'abcdef01-1234-5678-1234-56789abcdef0';

interface DriveData {
  status: 'AWAKE' | 'DROWSY';
  eyes_closed: boolean;
  crash: boolean;
  buzzer: boolean;
  accel_x: number;
  accel_y: number;
  accel_z: number;
}

interface EmergencyContact {
  id: string;
  name: string;
  role: string;
  phone: string;
  email: string;
  notify: boolean;
  priority: 'high' | 'medium' | 'low';
}

interface DashboardProps {
  operator: string;
  onLogout: () => void;
}

interface ConnectedDevice {
  name: string;
  id: string;
}

export default function Dashboard({ operator, onLogout }: DashboardProps) {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'contacts'>('dashboard');
  const [driveData, setDriveData] = useState<DriveData>({
    status: 'AWAKE',
    eyes_closed: false,
    crash: false,
    buzzer: false,
    accel_x: 0,
    accel_y: 0,
    accel_z: 0,
  });

  const [location, setLocation] = useState<{ latitude: number; longitude: number; accuracy: number } | null>(null);
  const [locationStatus, setLocationStatus] = useState<'idle' | 'requesting' | 'granted' | 'denied'>('idle');
  const [connectedDevice, setConnectedDevice] = useState<ConnectedDevice | null>(null);
  const [connectionStatus, setConnectionStatus] = useState('Disconnected');
  const [emergencyContacts, setEmergencyContacts] = useState<EmergencyContact[]>([]);
  const [terminalOutput, setTerminalOutput] = useState<string[]>(['DriveMate Terminal Ready...']);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const characteristicRef = useRef<BluetoothRemoteGATTCharacteristic | null>(null);

  // Load emergency contacts from localStorage
  useEffect(() => {
    const stored = localStorage.getItem('emergencyContacts');
    if (stored) {
      setEmergencyContacts(JSON.parse(stored));
    }
  }, []);

  // Request geolocation
  const requestLocation = () => {
    setLocationStatus('requesting');
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLocation({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
          });
          setLocationStatus('granted');
        },
        () => {
          setLocationStatus('denied');
        }
      );
    } else {
      setLocationStatus('denied');
    }
  };

  // Connect to BLE device
  const connectBLE = async () => {
    try {
      const device = await (navigator as any).bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: [
          'battery_service',
          BLE_SERVICE_UUID
        ],
      });

      if (device) {
        setConnectedDevice({
          name: device.name || 'Unknown Device',
          id: device.id || 'N/A',
        });
        setConnectionStatus('Connecting...');
        addTerminalOutput(`[BLE] Device selected: ${device.name || 'Unknown'}`);

        try {
          const server = await device.gatt?.connect();
          addTerminalOutput(`[BLE] GATT server connected`);

          try {
            const service = await server?.getPrimaryService(BLE_SERVICE_UUID);
            addTerminalOutput(`[BLE] DriveMate service found`);

            try {
              const characteristic = await service?.getCharacteristic(BLE_CHARACTERISTIC_UUID);
              
              if (characteristic) {
                characteristicRef.current = characteristic;
                await characteristic.startNotifications();
                characteristic.addEventListener('characteristicvaluechanged', handleBLEData);
                setConnectionStatus('Connected (DriveMate Service)');
                addTerminalOutput(`[BLE] Notifications started on characteristic`);
              }
            } catch (charError) {
              setConnectionStatus('Connected (No DriveMate Characteristic)');
              addTerminalOutput(`[BLE] Characteristic not found: ${(charError as Error).message}`);
            }
          } catch (serviceError) {
            setConnectionStatus('Connected (No DriveMate Service)');
            addTerminalOutput(`[BLE] Service not found: ${(serviceError as Error).message}`);
          }
        } catch (gattError) {
          setConnectionStatus('Connection Failed');
          addTerminalOutput(`[BLE] GATT connection failed: ${(gattError as Error).message}`);
        }
      }
    } catch (error) {
      setConnectionStatus('Disconnected');
      if ((error as Error).message !== 'User cancelled the requestDevice() chooser.') {
        addTerminalOutput(`[BLE] Connection failed: ${(error as Error).message}`);
      }
    }
  };

  // Handle BLE data
  const handleBLEData = (event: Event) => {
    const characteristic = event.target as BluetoothRemoteGATTCharacteristic;
    const value = characteristic.value;
    const decoder = new TextDecoder();
    const data = decoder.decode(value);

    try {
      const parsed: DriveData = JSON.parse(data);
      setDriveData(parsed);
      addTerminalOutput(`[BLE] Data received: ${data}`);
    } catch (e) {
      addTerminalOutput(`[BLE] Parse error: ${data}`);
    }
  };

  // Add to terminal output
  const addTerminalOutput = (line: string) => {
    setTerminalOutput((prev) => [...prev, line]);
  };

  // Execute terminal command
  const executeCommand = (command: string) => {
    addTerminalOutput(`> ${command}`);

    switch (command.toLowerCase()) {
      case 'help':
        addTerminalOutput('Available commands: help, temp, sysinfo, cpu, location-status');
        break;
      case 'temp':
        addTerminalOutput('Temperature: 42.5°C');
        break;
      case 'sysinfo':
        addTerminalOutput('DriveMate v1.0 | System OK');
        break;
      case 'cpu':
        addTerminalOutput('CPU Usage: 15.3%');
        break;
      case 'location-status':
        if (location) {
          addTerminalOutput(`Location: ${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}`);
        } else {
          addTerminalOutput('Location: Not available');
        }
        break;
      default:
        addTerminalOutput('Unknown command. Type "help" for commands.');
    }
  };

  // Add emergency contact
  const addContact = () => {
    const newContact: EmergencyContact = {
      id: Date.now().toString(),
      name: 'New Contact',
      role: 'Emergency',
      phone: '+1234567890',
      email: 'contact@example.com',
      notify: true,
      priority: 'high',
    };
    const updated = [...emergencyContacts, newContact];
    setEmergencyContacts(updated);
    localStorage.setItem('emergencyContacts', JSON.stringify(updated));
  };

  // Delete emergency contact
  const deleteContact = (id: string) => {
    const updated = emergencyContacts.filter((c) => c.id !== id);
    setEmergencyContacts(updated);
    localStorage.setItem('emergencyContacts', JSON.stringify(updated));
  };

  // Simulate sleep alert
  const simulateSleepAlert = async () => {
    const locationText = location
      ? `${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}`
      : 'Location not available';

    const payload = {
      contacts: emergencyContacts.filter((c) => c.notify),
      message: 'Driver is sleeping',
      location: locationText,
    };

    try {
      const response = await fetch('http://localhost:3001/api/send-alert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        addTerminalOutput('[ALERT] Sleep alert sent successfully');
      }
    } catch (error) {
      addTerminalOutput(`[ALERT] Failed to send alert: ${(error as Error).message}`);
    }
  };

  const getStatusColor = () => {
    if (driveData.crash) return 'from-red-600 to-red-900';
    if (driveData.status === 'DROWSY') return 'from-yellow-600 to-yellow-900';
    return 'from-green-600 to-green-900';
  };

  const activeContacts = emergencyContacts.filter((c) => c.notify);
  const isBLEConnected = connectionStatus.includes('Connected');

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 text-white">
      {/* Header */}
      <header className="bg-slate-950/80 border-b border-blue-500/20 backdrop-blur-lg sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Logo />
            <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent">
              DriveMate
            </h1>
          </div>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-6">
            <span className="text-gray-300">Operator: {operator}</span>
            <div className="relative">
              <button
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600/20 hover:bg-blue-600/40 transition-colors"
              >
                {operator}
                <ChevronDown size={16} />
              </button>
              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-48 bg-slate-900 border border-blue-500/30 rounded-lg shadow-xl">
                  <button className="w-full text-left px-4 py-2 hover:bg-blue-600/20 flex items-center gap-2 transition-colors">
                    <Lock size={16} />
                    Change Password
                  </button>
                  <button
                    onClick={() => {
                      setUserMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full text-left px-4 py-2 hover:bg-red-600/20 flex items-center gap-2 transition-colors text-red-400"
                  >
                    <LogOut size={16} />
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Mobile Menu Button */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden"
          >
            {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-slate-950/95 border-t border-blue-500/20 px-4 py-4 space-y-3">
            <div className="text-gray-300">Operator: {operator}</div>
            <button className="w-full text-left px-4 py-2 hover:bg-blue-600/20 flex items-center gap-2 transition-colors rounded">
              <Lock size={16} />
              Change Password
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onLogout();
              }}
              className="w-full text-left px-4 py-2 hover:bg-red-600/20 flex items-center gap-2 transition-colors text-red-400 rounded"
            >
              <LogOut size={16} />
              Logout
            </button>
          </div>
        )}
      </header>

      {/* Tabs */}
      <div className="bg-slate-950/50 border-b border-blue-500/20 sticky top-16 z-40">
        <div className="max-w-7xl mx-auto px-4 flex gap-8">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`px-4 py-4 font-semibold border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'dashboard'
                ? 'border-blue-500 text-blue-400'
                : 'border-transparent text-gray-400 hover:text-gray-300'
            }`}
          >
            <LayoutDashboard size={18} />
            Dashboard
          </button>
          <button
            onClick={() => setActiveTab('contacts')}
            className={`px-4 py-4 font-semibold border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === 'contacts'
                ? 'border-blue-500 text-blue-400'
                : 'border-transparent text-gray-400 hover:text-gray-300'
            }`}
          >
            <Phone size={18} />
            Emergency Contacts
          </button>
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-8">
        {activeTab === 'dashboard' ? (
          <div className="space-y-8">
            {/* Top Section */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* GPS Card */}
              <div className="glass p-6 rounded-lg border border-blue-500/20 hover:border-blue-500/50 transition-colors">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-xl font-bold flex items-center gap-2">
                    <MapPin className="text-cyan-400" size={24} />
                    GPS Location
                  </h2>
                  <button
                    onClick={requestLocation}
                    className="px-4 py-2 bg-cyan-600 hover:bg-cyan-700 rounded-lg transition-colors text-sm font-semibold"
                  >
                    Request Location
                  </button>
                </div>
                <div className="space-y-3">
                  <div className="flex justify-between items-center p-3 bg-slate-800/50 rounded">
                    <span className="text-gray-300">Status:</span>
                    <span
                      className={`px-3 py-1 rounded-full text-sm font-semibold ${
                        locationStatus === 'granted'
                          ? 'bg-green-600/20 text-green-400'
                          : locationStatus === 'denied'
                          ? 'bg-red-600/20 text-red-400'
                          : 'bg-yellow-600/20 text-yellow-400'
                      }`}
                    >
                      {locationStatus.toUpperCase()}
                    </span>
                  </div>
                  {location && (
                    <>
                      <div className="flex justify-between items-center p-3 bg-slate-800/50 rounded">
                        <span className="text-gray-300">Latitude:</span>
                        <span className="text-cyan-400 font-mono">{location.latitude.toFixed(6)}</span>
                      </div>
                      <div className="flex justify-between items-center p-3 bg-slate-800/50 rounded">
                        <span className="text-gray-300">Longitude:</span>
                        <span className="text-cyan-400 font-mono">{location.longitude.toFixed(6)}</span>
                      </div>
                      <div className="flex justify-between items-center p-3 bg-slate-800/50 rounded">
                        <span className="text-gray-300">Accuracy:</span>
                        <span className="text-cyan-400 font-mono">{location.accuracy.toFixed(2)}m</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* BLE Card */}
              <div className="glass p-6 rounded-lg border border-blue-500/20 hover:border-blue-500/50 transition-colors">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-xl font-bold flex items-center gap-2">
                    <Bluetooth className="text-cyan-400" size={24} />
                    Bluetooth Connection
                  </h2>
                  <button
                    onClick={connectBLE}
                    disabled={isBLEConnected}
                    className={`px-4 py-2 rounded-lg transition-colors text-sm font-semibold ${
                      isBLEConnected
                        ? 'bg-gray-600 cursor-not-allowed'
                        : 'bg-cyan-600 hover:bg-cyan-700'
                    }`}
                  >
                    {isBLEConnected ? 'Connected' : 'Connect'}
                  </button>
                </div>
                <div className="space-y-3">
                  <div className="flex justify-between items-center p-3 bg-slate-800/50 rounded">
                    <span className="text-gray-300">Status:</span>
                    <span
                      className={`px-3 py-1 rounded-full text-sm font-semibold ${
                        isBLEConnected
                          ? 'bg-green-600/20 text-green-400'
                          : 'bg-red-600/20 text-red-400'
                      }`}
                    >
                      {connectionStatus}
                    </span>
                  </div>
                  {connectedDevice && (
                    <>
                      <div className="flex justify-between items-center p-3 bg-slate-800/50 rounded">
                        <span className="text-gray-300">Device Name:</span>
                        <span className="text-cyan-400 font-mono text-sm">{connectedDevice.name}</span>
                      </div>
                      <div className="flex justify-between items-center p-3 bg-slate-800/50 rounded">
                        <span className="text-gray-300">Device ID:</span>
                        <span className="text-cyan-400 font-mono text-xs">{connectedDevice.id}</span>
                      </div>
                    </>
                  )}
                  <div className="p-3 bg-slate-800/50 rounded text-sm text-gray-400">
                    <p>Accepting all BLE devices</p>
                    <p className="mt-1 text-xs text-gray-500">Service UUID: {BLE_SERVICE_UUID}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Status Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Driver Status */}
              <div className={`glass p-6 rounded-lg border border-blue-500/20 bg-gradient-to-br ${getStatusColor()}/20`}>
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold">Driver Status</h3>
                  <div
                    className={`w-4 h-4 rounded-full ${
                      driveData.status === 'AWAKE' ? 'bg-green-500' : 'bg-red-500'
                    }`}
                  ></div>
                </div>
                <p className="text-3xl font-bold mt-3">
                  {driveData.status === 'AWAKE' ? '🟢' : '🔴'} {driveData.status}
                </p>
              </div>

              {/* Crash Detection */}
              <div
                className={`glass p-6 rounded-lg border border-blue-500/20 ${
                  driveData.crash ? 'bg-red-600/20' : 'bg-green-600/20'
                }`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold">Crash Detection</h3>
                  {driveData.crash && <AlertTriangle className="text-red-500" size={24} />}
                </div>
                <p className="text-3xl font-bold mt-3">
                  {driveData.crash ? '🚨 CRASH DETECTED' : '✅ NORMAL'}
                </p>
              </div>

              {/* Buzzer Status */}
              <div className={`glass p-6 rounded-lg border border-blue-500/20 ${driveData.buzzer ? 'bg-orange-600/20' : 'bg-green-600/20'}`}>
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold">Buzzer Status</h3>
                  {driveData.buzzer ? (
                    <Volume2 className="text-orange-400" size={24} />
                  ) : (
                    <VolumeX className="text-green-400" size={24} />
                  )}
                </div>
                <p className="text-3xl font-bold mt-3">{driveData.buzzer ? '🔊 ON' : '🔇 OFF'}</p>
              </div>

              {/* Eyes Closed */}
              <div className={`glass p-6 rounded-lg border border-blue-500/20 ${driveData.eyes_closed ? 'bg-red-600/20' : 'bg-green-600/20'}`}>
                <h3 className="text-lg font-bold">Eyes Status</h3>
                <p className="text-3xl font-bold mt-3">{driveData.eyes_closed ? '😴 CLOSED' : '👁️ OPEN'}</p>
              </div>
            </div>

            {/* MPU6050 and Regards */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* MPU6050 Card */}
              <div className="glass p-6 rounded-lg border border-blue-500/20 hover:border-blue-500/50 transition-colors">
                <h2 className="text-xl font-bold flex items-center gap-2 mb-4">
                  <Activity className="text-cyan-400" size={24} />
                  MPU6050 Accelerometer
                </h2>
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-4 bg-slate-800/50 rounded">
                    <p className="text-gray-400 text-sm">X-Axis</p>
                    <p className="text-2xl font-bold text-cyan-400 font-mono">
                      {driveData.accel_x.toFixed(2)}
                    </p>
                  </div>
                  <div className="p-4 bg-slate-800/50 rounded">
                    <p className="text-gray-400 text-sm">Y-Axis</p>
                    <p className="text-2xl font-bold text-cyan-400 font-mono">
                      {driveData.accel_y.toFixed(2)}
                    </p>
                  </div>
                  <div className="p-4 bg-slate-800/50 rounded">
                    <p className="text-gray-400 text-sm">Z-Axis</p>
                    <p className="text-2xl font-bold text-cyan-400 font-mono">
                      {driveData.accel_z.toFixed(2)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Regards Card */}
              <div className="glass p-6 rounded-lg border border-blue-500/20 hover:border-blue-500/50 transition-colors flex flex-col justify-center">
                <h2 className="text-xl font-bold mb-6 text-center">Safety Message</h2>
                <div className="space-y-4 text-center">
                  <p className="text-2xl font-bold text-cyan-400">🚗 Drive Safe</p>
                  <p className="text-lg text-gray-300">DriveMate is with you</p>
                  <p className="text-lg text-green-400">Enjoy your journey</p>
                </div>
              </div>
            </div>

            {/* Terminal Card */}
            <div className="glass p-6 rounded-lg border border-blue-500/20 hover:border-blue-500/50 transition-colors">
              <h2 className="text-xl font-bold flex items-center gap-2 mb-4">
                <Terminal className="text-cyan-400" size={24} />
                Terminal
              </h2>
              <div className="bg-slate-950/50 rounded-lg p-4 h-48 overflow-y-auto font-mono text-sm space-y-1 border border-blue-500/10 mb-4">
                {terminalOutput.map((line, idx) => (
                  <div key={idx} className="text-gray-300">
                    <span className="text-cyan-400">{line}</span>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 flex-wrap">
                <button
                  onClick={() => executeCommand('help')}
                  className="px-3 py-2 bg-blue-600 hover:bg-blue-700 rounded text-sm transition-colors"
                >
                  help
                </button>
                <button
                  onClick={() => executeCommand('temp')}
                  className="px-3 py-2 bg-blue-600 hover:bg-blue-700 rounded text-sm transition-colors"
                >
                  temp
                </button>
                <button
                  onClick={() => executeCommand('sysinfo')}
                  className="px-3 py-2 bg-blue-600 hover:bg-blue-700 rounded text-sm transition-colors"
                >
                  sysinfo
                </button>
                <button
                  onClick={() => executeCommand('cpu')}
                  className="px-3 py-2 bg-blue-600 hover:bg-blue-700 rounded text-sm transition-colors"
                >
                  cpu
                </button>
                <button
                  onClick={() => executeCommand('location-status')}
                  className="px-3 py-2 bg-blue-600 hover:bg-blue-700 rounded text-sm transition-colors"
                >
                  location-status
                </button>
              </div>
            </div>

            {/* Sleep Alert Button */}
            <div className="flex justify-center">
              <button
                onClick={simulateSleepAlert}
                className="px-8 py-4 bg-gradient-to-r from-red-600 to-red-700 hover:from-red-700 hover:to-red-800 rounded-lg font-bold text-lg transition-all transform hover:scale-105 flex items-center gap-2"
              >
                <AlertTriangle size={24} />
                Simulate Sleep Alert
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h2 className="text-2xl font-bold">Emergency Contacts</h2>
              <button
                onClick={addContact}
                className="px-6 py-3 bg-cyan-600 hover:bg-cyan-700 rounded-lg font-semibold flex items-center gap-2 transition-colors"
              >
                <Plus size={20} />
                Add Contact
              </button>
            </div>

            {emergencyContacts.length === 0 ? (
              <div className="glass p-12 rounded-lg border border-blue-500/20 text-center">
                <p className="text-gray-400 text-lg mb-4">No emergency contacts added yet</p>
                <button
                  onClick={addContact}
                  className="px-6 py-3 bg-cyan-600 hover:bg-cyan-700 rounded-lg font-semibold transition-colors"
                >
                  Add Your First Contact
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {emergencyContacts.map((contact) => (
                  <div
                    key={contact.id}
                    className="glass p-4 rounded-lg border border-blue-500/20 hover:border-blue-500/50 transition-colors"
                  >
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <h3 className="text-lg font-bold">{contact.name}</h3>
                        <p className="text-sm text-gray-400">{contact.role}</p>
                      </div>
                      <span
                        className={`px-2 py-1 rounded text-xs font-semibold ${
                          contact.priority === 'high'
                            ? 'bg-red-600/20 text-red-400'
                            : contact.priority === 'medium'
                            ? 'bg-yellow-600/20 text-yellow-400'
                            : 'bg-blue-600/20 text-blue-400'
                        }`}
                      >
                        {contact.priority.toUpperCase()}
                      </span>
                    </div>
                    <div className="space-y-2 text-sm mb-4">
                      <p className="text-gray-300">
                        <span className="text-gray-500">Phone:</span> {contact.phone}
                      </p>
                      <p className="text-gray-300">
                        <span className="text-gray-500">Email:</span> {contact.email}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <label className="flex items-center gap-2 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={contact.notify}
                          onChange={() => {
                            const updated = emergencyContacts.map((c) =>
                              c.id === contact.id ? { ...c, notify: !c.notify } : c
                            );
                            setEmergencyContacts(updated);
                            localStorage.setItem('emergencyContacts', JSON.stringify(updated));
                          }}
                          className="w-4 h-4"
                        />
                        <span className="text-xs text-gray-400">Notify</span>
                      </label>
                      <button
                        onClick={() => deleteContact(contact.id)}
                        className="px-3 py-1 bg-red-600/20 hover:bg-red-600/40 text-red-400 rounded text-sm flex items-center gap-1 transition-colors"
                      >
                        <Trash2 size={14} />
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeContacts.length > 0 && (
              <div className="glass p-6 rounded-lg border border-blue-500/20 bg-blue-600/10">
                <h3 className="text-lg font-bold mb-3">Active Contacts for Alerts</h3>
                <div className="space-y-2">
                  {activeContacts.map((contact) => (
                    <div key={contact.id} className="flex items-center gap-2 text-sm">
                      <div className="w-2 h-2 rounded-full bg-green-500"></div>
                      <span>{contact.name} - {contact.phone}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      <style>{`
        .glass {
          background: rgba(15, 23, 42, 0.4);
          backdrop-filter: blur(10px);
        }
      `}</style>
    </div>
  );
}